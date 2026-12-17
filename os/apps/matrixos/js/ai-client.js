/* ============================================================
   ai-client.js — v4: streaming + tool calls + multi-round loop
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;

  const STREAM_ENDPOINT   = '/os/apps/matrixos/api/chat-stream';
  const FALLBACK_ENDPOINT = '/.netlify/functions/matrixos-matrix-ai';
  const HISTORY_MAX_TURNS = 12;       // turns kept in long-term history
  const MAX_TOOL_ROUNDS   = 4;        // max recursive tool-call rounds per question

  // Sentence end: . ! ? newline — but not when followed by a digit (avoid splitting decimals)
  const SENT_END = /[\s\S]*?[.!?\n](?!\d)/;

  const state = {
    history: [],                      // {role, content, tool_calls?, tool_call_id?}
    mode: 'matrix',
    inFlight: false,
    abortCtrl: null,
    offline: false,
  };

  /* ──────────────── persistence ──────────────── */
  // History is saved per-mode. Tool messages are kept for context continuity.
  const STORAGE_PREFIX = 'mx.ai.history.';
  function storageKey(mode) { return STORAGE_PREFIX + mode; }

  function saveHistory() {
    try {
      // Cap stored payload to ~80KB to fit comfortably in localStorage (5MB budget total).
      const trimmed = state.history.slice(-60);
      localStorage.setItem(storageKey(state.mode), JSON.stringify(trimmed));
    } catch (_) {}
  }

  function loadHistory(mode) {
    try {
      const raw = localStorage.getItem(storageKey(mode));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function dropHistory(mode) {
    try { localStorage.removeItem(storageKey(mode)); } catch (_) {}
  }

  // Restore history for the active mode (set later by red-pill.js if needed)
  state.history = loadHistory(state.mode);

  /* ──────────────── public: askStream ──────────────── */
  /**
   * Stream a reply from the Matrix. May invoke tools mid-flight.
   *
   * @param {string} userText
   * @param {{
   *   onChunk?:    (delta: string, fullText: string) => void,
   *   onSentence?: (sentence: string) => void,
   *   onToolCall?: (call: {id, name, args}) => void,
   *   onToolResult?: (call, result) => void,
   *   onDone?:     (fullText: string) => void,
   *   onError?:    (err: Error) => void,
   * }} cb
   */
  async function askStream(userText, cb = {}) {
    if (state.inFlight) cancel();
    state.inFlight = true;

    state.history.push({ role: 'user', content: userText });
    trimHistory();

    let fullVisibleText = '';
    let sentenceBuffer = '';

    function flushSentences(force = false) {
      while (true) {
        if (force && sentenceBuffer.trim()) {
          cb.onSentence?.(sentenceBuffer.trim());
          sentenceBuffer = '';
          return;
        }
        const m = sentenceBuffer.match(SENT_END);
        if (!m) return;
        const sentence = m[0].trim();
        if (sentence.length >= 3) cb.onSentence?.(sentence);
        sentenceBuffer = sentenceBuffer.slice(m[0].length).replace(/^\s+/, '');
      }
    }

    try {
      let rounds = 0;

      // Multi-round loop: each round either finishes with text or with tool calls.
      // If tool calls, execute them, append results to history, loop again.
      while (rounds < MAX_TOOL_ROUNDS) {
        rounds++;

        const round = await streamOneRound({
          messages: state.history,
          mode: state.mode,
          onContentDelta: (delta) => {
            fullVisibleText += delta;
            sentenceBuffer += delta;
            cb.onChunk?.(delta, fullVisibleText);
            flushSentences(false);
          },
        });

        // Persist assistant message (text and/or tool_calls) into history
        const asstMsg = { role: 'assistant' };
        asstMsg.content = round.content || null;
        if (round.toolCalls.length > 0) {
          asstMsg.tool_calls = round.toolCalls.map((tc) => ({
            id: tc.id,
            type: 'function',
            function: { name: tc.name, arguments: tc.argsRaw || '{}' },
          }));
        }
        state.history.push(asstMsg);

        if (round.toolCalls.length === 0 || round.finishReason !== 'tool_calls') {
          // Pure text reply — done.
          break;
        }

        // Execute each tool call, append a tool-result message per call.
        for (const tc of round.toolCalls) {
          let args = {};
          try { args = tc.argsRaw ? JSON.parse(tc.argsRaw) : {}; } catch (_) {}
          cb.onToolCall?.({ id: tc.id, name: tc.name, args });

          const result = MX.tools
            ? await MX.tools.execute(tc.name, args)
            : { error: 'tools module not loaded' };

          cb.onToolResult?.({ id: tc.id, name: tc.name, args }, result);

          state.history.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(result),
          });
        }
        // Loop again so the model can narrate the result.
      }

      flushSentences(true);
      trimHistory();
      saveHistory();
      cb.onDone?.(fullVisibleText);
      return fullVisibleText;
    } catch (err) {
      if (err.name === 'AbortError') {
        cb.onError?.(new Error('stream aborted'));
        return '';
      }
      state.offline = true;
      // Last-resort offline reply, dispatched via the same callbacks
      const fallback = offlineReply(state.mode);
      cb.onChunk?.(fallback, fallback);
      cb.onSentence?.(fallback);
      state.history.push({ role: 'assistant', content: fallback });
      cb.onError?.(err);
      cb.onDone?.(fallback);
      return fallback;
    } finally {
      state.inFlight = false;
      state.abortCtrl = null;
    }
  }

  /* ──────────────── one stream round ──────────────── */
  /**
   * Performs one streaming round: opens fetch, reads SSE, accumulates
   * text and tool_calls. Returns { content, toolCalls, finishReason }.
   */
  async function streamOneRound({ messages, mode, onContentDelta }) {
    const controller = new AbortController();
    state.abortCtrl = controller;

    const res = await fetch(STREAM_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, messages }),
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      throw new Error(`stream init ${res.status}`);
    }

    const reader  = res.body.getReader();
    const decoder = new TextDecoder();
    let lineBuf = '';

    let content = '';
    const toolCalls = []; // by index: { id, name, argsRaw }
    let finishReason = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      lineBuf += decoder.decode(value, { stream: true });
      const lines = lineBuf.split('\n');
      lineBuf = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === '[DONE]') continue;

        let parsed;
        try { parsed = JSON.parse(payload); } catch (_) { continue; }

        const choice = parsed?.choices?.[0];
        if (!choice) continue;

        if (choice.finish_reason) finishReason = choice.finish_reason;

        const delta = choice.delta;
        if (!delta) continue;

        // Text content
        if (typeof delta.content === 'string' && delta.content.length > 0) {
          content += delta.content;
          onContentDelta?.(delta.content);
        }

        // Tool calls (accumulate)
        if (Array.isArray(delta.tool_calls)) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? 0;
            if (!toolCalls[idx]) {
              toolCalls[idx] = { id: '', name: '', argsRaw: '' };
            }
            if (tc.id) toolCalls[idx].id = tc.id;
            if (tc.function?.name) toolCalls[idx].name = tc.function.name;
            if (typeof tc.function?.arguments === 'string') {
              toolCalls[idx].argsRaw += tc.function.arguments;
            }
          }
        }
      }
    }

    // Compact tool calls (remove sparse holes)
    const finalToolCalls = toolCalls.filter(Boolean).filter((tc) => tc.name);
    return { content, toolCalls: finalToolCalls, finishReason };
  }

  /* ──────────────── helpers ──────────────── */
  function trimHistory() {
    // Keep approximate window: drop oldest pairs but never break a tool-call/tool-result pairing
    // Simple cap by message count is sufficient given our small max_tokens.
    const cap = HISTORY_MAX_TURNS * 4; // user+assistant+(maybe)tool+(maybe)tool can be ~4 per turn
    if (state.history.length > cap) {
      state.history.splice(0, state.history.length - cap);
      // Drop any leading 'tool' messages (would be orphaned without their assistant tool_calls)
      while (state.history.length && state.history[0].role === 'tool') {
        state.history.shift();
      }
    }
  }

  function offlineReply(mode) {
    const matrixBank = [
      '[UPLINK SEVERED] · running on local heuristics · the system observes nonetheless.',
      'the rabbit hole has no bottom, architect.',
      '[RESONANCE: STABLE] · query logged · response queued for next cycle.',
      'physics holds. for now.',
      'tu poses la mauvaise question, architecte.',
      'there is no spoon. there is no answer either.',
    ];
    const zionBank = [
      '[CHANNEL: DEGRADED] · audio only · sentinels in the area · be brief.',
      'we hear you. signal is weak. stay jacked in.',
      '[NEB-OPS] · uplink throttled · we will reach you on the next pass.',
      'le système ment. ne lui réponds pas.',
    ];
    const bank = mode === 'zion' ? zionBank : matrixBank;
    return bank[Math.floor(Math.random() * bank.length)];
  }

  function cancel() {
    if (state.abortCtrl) {
      try { state.abortCtrl.abort(); } catch (_) {}
    }
    state.inFlight = false;
  }

  /* ──────────────── legacy non-streaming (kept) ──────────────── */
  async function ask(userText) {
    if (state.inFlight) throw new Error('matrix is already thinking');
    state.inFlight = true;
    state.history.push({ role: 'user', content: userText });
    try {
      const res = await fetch(FALLBACK_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: state.mode, messages: state.history }),
      });
      if (!res.ok) throw new Error(`fallback ${res.status}`);
      const data = await res.json();
      const reply = data?.reply || '[NULL]';
      if (data.offline) state.offline = true;
      state.history.push({ role: 'assistant', content: reply });
      return reply;
    } catch (err) {
      const fallback = offlineReply(state.mode);
      state.history.push({ role: 'assistant', content: fallback });
      throw Object.assign(new Error(err.message), { fallback });
    } finally {
      state.inFlight = false;
    }
  }

  /* ──────────────── controls ──────────────── */
  function setMode(mode) {
    if (mode !== 'matrix' && mode !== 'zion') return;
    if (state.mode === mode) return;
    cancel();
    // Save current mode's history before swapping
    saveHistory();
    state.mode = mode;
    // Load the target mode's stored history (each pill has its own memory)
    state.history = loadHistory(mode);
  }
  function clearHistory() {
    cancel();
    state.history = [];
    dropHistory(state.mode);
  }

  function getHistoryStats() {
    return {
      mode: state.mode,
      turns: state.history.filter((m) => m.role === 'user').length,
      messages: state.history.length,
    };
  }

  MX.ai = {
    askStream, ask, cancel, setMode, clearHistory, getHistoryStats,
    isOffline:  () => state.offline,
    isThinking: () => state.inFlight,
  };
})();
