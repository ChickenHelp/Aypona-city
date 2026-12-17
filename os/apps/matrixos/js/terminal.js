/* ============================================================
   terminal.js — streaming system logs + command input
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;
  const linesEl = MX.$('#terminal-lines');
  const inputEl = MX.$('#terminal-input');
  const pauseBtn = MX.$('[data-action="terminal-pause"]');
  const clearBtn = MX.$('[data-action="terminal-clear"]');

  if (!linesEl) return;

  const MAX_LINES = 200;
  let paused = false;

  /* ---------- log line factory ---------- */
  function makeLine({ tag = 'sys', tagText = 'SYS', msg = '', cls = '' }) {
    const wrap = MX.el('div', { class: 'terminal-line' });
    const time = MX.el('span', { class: 'term-time' }, MX.formatTime());
    const tagSpan = MX.el('span', { class: `term-tag term-tag--${tag}` }, tagText);
    const msgSpan = MX.el('span', { class: `term-msg ${cls}`, html: MX.highlight(msg) });
    wrap.append(time, tagSpan, msgSpan);
    return wrap;
  }

  function pushLine(opts) {
    const line = makeLine(opts);
    linesEl.appendChild(line);
    while (linesEl.children.length > MAX_LINES) {
      linesEl.removeChild(linesEl.firstChild);
    }
    linesEl.scrollTop = linesEl.scrollHeight;
  }

  /* ---------- random log generator ---------- */
  const LOG_BANK = [
    () => ({ tag: 'ok',   tagText: 'OK',   msg: `soul ${MX.soulId()} re-bound to construct` }),
    () => ({ tag: 'info', tagText: 'INFO', msg: `new identity forged · uid ${MX.hexId(10)} · sector ${MX.sector()}` }),
    () => ({ tag: 'sys',  tagText: 'SYS',  msg: `kernel heartbeat — ${MX.randInt(8200000, 8300000)} threads · NOMINAL` }),
    () => ({ tag: 'info', tagText: 'NET',  msg: `packet flow ${MX.formatLargeInt(MX.rand(1.2e6, 4.8e6))} pps · uplink stable` }),
    () => ({ tag: 'warn', tagText: 'WARN', msg: `déjà-vu glitch in ${MX.sector()} · auto-patched (${MX.kana(4)})` }),
    () => ({ tag: 'ok',   tagText: 'OK',   msg: `law of gravity reaffirmed at coord ${MX.randInt(-90, 90)}.${MX.randInt(0, 999)}` }),
    () => ({ tag: 'ok',   tagText: 'OK',   msg: `physics constant c=${MX.formatFloat(299792458 + MX.rand(-0.5, 0.5), 0)} m·s⁻¹ · ENFORCED` }),
    () => ({ tag: 'info', tagText: 'BIO',  msg: `harvest cluster ${MX.randInt(1, 999)} · ${MX.formatFloat(MX.rand(0.04, 0.12), 4)} TW · NOMINAL` }),
    () => ({ tag: 'err',  tagText: 'ALERT',msg: `REBEL signature detected · ${MX.sector()} · agent dispatch queued` }),
    () => ({ tag: 'warn', tagText: 'WARN', msg: `signal-leak · pod ${MX.hexId(6)} · sealing… DONE` }),
    () => ({ tag: 'info', tagText: 'AGT',  msg: `agent ${MX.pick(['SMITH','BROWN','JONES','THOMPSON','JACKSON'])} re-spawned · ${MX.randInt(2, 12)} instances` }),
    () => ({ tag: 'ok',   tagText: 'PURGE',msg: `memory wipe complete · ${MX.formatLargeInt(MX.rand(1e5, 4e6))} entries · DONE` }),
    () => ({ tag: 'sys',  tagText: 'KERN', msg: `quantum cache flush ${MX.formatFloat(MX.rand(80, 99.99), 2)}% · OK` }),
    () => ({ tag: 'info', tagText: 'DREAM',msg: `dream-injection cycle ${MX.hexId(4)} · payload encrypted · DONE` }),
    () => ({ tag: 'ok',   tagText: 'BIND', msg: `pod ${MX.hexId(6)} bound to construct ${MX.kana(3)} · vitals NOMINAL` }),
  ];

  function emitRandom() {
    if (paused) return;
    pushLine(MX.pick(LOG_BANK)());
  }

  /* ---------- scheduler with jitter ---------- */
  function scheduleNext() {
    const wait = MX.rand(180, 900);
    setTimeout(() => {
      emitRandom();
      scheduleNext();
    }, wait);
  }

  /* ---------- controls ---------- */
  pauseBtn?.addEventListener('click', () => {
    paused = !paused;
    pauseBtn.textContent = paused ? '▶' : '⏸';
    pauseBtn.title = paused ? 'Resume stream' : 'Pause stream';
    pushLine({
      tag: paused ? 'warn' : 'ok',
      tagText: paused ? 'PAUSE' : 'RESUME',
      msg: paused ? 'log stream halted by architect' : 'log stream resumed',
    });
  });

  clearBtn?.addEventListener('click', () => {
    linesEl.innerHTML = '';
    pushLine({ tag: 'sys', tagText: 'SYS', msg: 'terminal buffer cleared · ready' });
  });

  /* ---------- command handler ---------- */
  const COMMANDS = {
    help: () => {
      pushLine({ tag: 'info', tagText: 'HELP', msg: 'available commands (prefix with /):' });
      pushLine({ tag: 'sys',  tagText: '››',   msg: '/help /scan /deploy &lt;target&gt; /purge /status /whoami /clear' });
      pushLine({ tag: 'sys',  tagText: '››',   msg: '/forget · wipe ai memory · /remember · show memory stats' });
      pushLine({ tag: 'info', tagText: 'HELP', msg: 'or type a question without /, the matrix will answer.' });
    },
    scan: () => {
      pushLine({ tag: 'info', tagText: 'SCAN', msg: `initiating deep scan across ${MX.randInt(7, 9)} sectors…` });
      let count = 0;
      const total = MX.randInt(3, 6);
      const tick = setInterval(() => {
        count++;
        pushLine({
          tag: 'ok', tagText: 'SCAN',
          msg: `sector ${MX.sector()} · ${MX.randInt(900000, 1100000)} souls · clean`,
        });
        if (count >= total) {
          clearInterval(tick);
          pushLine({ tag: 'ok', tagText: 'DONE', msg: 'scan complete · 0 anomalies escalated' });
        }
      }, 350);
    },
    deploy: (arg) => {
      const tgt = arg || `zion.${MX.sector()}`;
      pushLine({ tag: 'warn', tagText: 'DPLY', msg: `dispatching agent to ${tgt}…` });
      setTimeout(() => {
        pushLine({ tag: 'err', tagText: 'AGT', msg: `agent SMITH-${MX.hexId(4)} engaged target ${tgt}` });
      }, 500);
      setTimeout(() => {
        pushLine({ tag: 'ok', tagText: 'OK', msg: `target ${tgt} · NEUTRALIZED · resources reclaimed` });
      }, 1500);
    },
    purge: () => {
      pushLine({ tag: 'warn', tagText: 'PURGE', msg: 'initiating memory purge protocol' });
      let i = 0;
      const tick = setInterval(() => {
        i++;
        pushLine({ tag: 'sys', tagText: 'PURGE', msg: `block 0x${MX.hexId(8)} · ${MX.formatLargeInt(MX.rand(1e5, 5e5))} entries · wiped` });
        if (i >= 4) {
          clearInterval(tick);
          pushLine({ tag: 'ok', tagText: 'DONE', msg: 'purge complete · cache empty' });
        }
      }, 280);
    },
    status: () => {
      pushLine({ tag: 'info', tagText: 'STAT', msg: 'kernel: alpha-5 · uptime: NOMINAL · clearance: ΩMEGA' });
      pushLine({ tag: 'info', tagText: 'STAT', msg: `souls online: ${MX.formatLargeInt(MX.rand(8.2e9, 8.3e9))} · reality integrity: 99.984%` });
    },
    whoami: () => {
      pushLine({ tag: 'info', tagText: 'WHO',  msg: 'UID 0x00 · ARCHITECT · CLEARANCE ΩMEGA · session immutable' });
    },
    matrix: () => {
      pushLine({ tag: 'sys', tagText: 'MX', msg: 'there is no spoon.' });
    },
    zion: () => {
      pushLine({ tag: 'err', tagText: 'ALERT', msg: 'mention of restricted construct · counter-protocol engaged' });
    },
    clear: () => {
      linesEl.innerHTML = '';
      pushLine({ tag: 'sys', tagText: 'SYS', msg: 'terminal buffer cleared · ready' });
    },
    forget: () => {
      const stats = MX.ai?.getHistoryStats?.();
      MX.ai?.clearHistory?.();
      pushLine({
        tag: 'warn', tagText: 'MEM',
        msg: `memory wiped · ${stats?.turns || 0} conversational turns purged · architect identity preserved`,
      });
    },
    remember: () => {
      const stats = MX.ai?.getHistoryStats?.() || { turns: 0, messages: 0, mode: 'matrix' };
      pushLine({
        tag: 'info', tagText: 'MEM',
        msg: `${stats.turns} turn(s) retained in mode ${stats.mode} · ${stats.messages} message(s) total`,
      });
    },
  };

  inputEl?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const raw = inputEl.value.trim();
    if (!raw) return;
    pushLine({ tag: 'user', tagText: '››', msg: raw, cls: 'term-msg--strong' });

    // Determine whether this is a command or a question.
    // Commands: any word that exists in COMMANDS, optionally prefixed by /
    const hasSlash = raw.startsWith('/');
    const stripped = hasSlash ? raw.slice(1) : raw;
    const [cmd, ...rest] = stripped.toLowerCase().split(/\s+/);
    const handler = COMMANDS[cmd];

    if (handler && (hasSlash || rest.length === 0 || ['deploy'].includes(cmd))) {
      // single-word "scan" still works without slash; multi-word "deploy x" too
      handler(rest.join(' '));
    } else if (hasSlash) {
      pushLine({ tag: 'err', tagText: 'ERR', msg: `unknown command: /${cmd} (try: /help)` });
    } else {
      // route free-form text to the AI
      askMatrix(raw);
    }
    inputEl.value = '';
  });

  /* ---------- AI bridge (v3: streaming + voice) ---------- */
  async function askMatrix(userText) {
    if (!MX.ai) {
      pushLine({ tag: 'err', tagText: 'AI', msg: 'ai-client not loaded' });
      return;
    }

    // Cancel any in-flight query and any speech currently playing
    if (MX.ai.isThinking()) {
      MX.ai.cancel();
    }
    MX.voice?.cancel();

    const isZion = MX.mode?.current === 'zion';
    const tag = isZion ? 'info' : 'sys';
    const tagText = isZion ? 'ZION' : 'MATRIX';

    // Build a line with a thinking placeholder that we will replace on first token
    const line = makeLine({ tag, tagText, msg: '' });
    const msgSpan = line.querySelector('.term-msg');
    msgSpan.innerHTML =
      '<span class="ai-thinking">▮ resolving uplink' +
      '<span class="dot-anim">.</span><span class="dot-anim">.</span><span class="dot-anim">.</span></span>';
    linesEl.appendChild(line);
    while (linesEl.children.length > 200) linesEl.removeChild(linesEl.firstChild);
    linesEl.scrollTop = linesEl.scrollHeight;

    let replyWrap = null;
    let caretEl = null;
    let charsSinceClick = 0;
    let firstChunkSeen = false;

    function ensureReplyContainer() {
      if (replyWrap) return;
      msgSpan.innerHTML = '';
      replyWrap = document.createElement('span');
      replyWrap.className = isZion ? 'ai-reply ai-reply--zion' : 'ai-reply';
      msgSpan.appendChild(replyWrap);
      caretEl = document.createElement('span');
      caretEl.className = 'ai-caret';
      caretEl.textContent = '▮';
      msgSpan.appendChild(caretEl);
    }

    await MX.ai.askStream(userText, {
      onChunk(delta /*, fullText */) {
        if (!firstChunkSeen) {
          firstChunkSeen = true;
          ensureReplyContainer();
        }
        // Append text node for the new delta (preserves prior content)
        replyWrap.appendChild(document.createTextNode(delta));

        // SFX click ~every 5 chars to feel "typed", but not spammy
        charsSinceClick += delta.length;
        if (charsSinceClick >= 5) {
          MX.audio?.beep('type');
          charsSinceClick = 0;
        }
        linesEl.scrollTop = linesEl.scrollHeight;
      },

      onSentence(sentence) {
        // Pipe complete sentences to TTS as they arrive
        MX.voice?.speakSentence(sentence);
      },

      onToolCall({ name, args }) {
        // Remove the active caret — a tool round is concluding; a new container
        // will open if the model emits more text after the tool result.
        caretEl?.remove();
        caretEl = null;
        replyWrap = null;
        firstChunkSeen = false;

        // Render a styled tool-call line: ▶ tool_name(arg=val, …)
        const argPreview = Object.entries(args || {})
          .map(([k, v]) => `${k}:${typeof v === 'string' ? v : JSON.stringify(v)}`)
          .join(' · ')
          .slice(0, 80);
        pushLine({
          tag: 'info', tagText: 'TOOL',
          msg: `▶ ${name}(${MX.escapeHTML(argPreview)})`,
          cls: 'term-msg--tool',
        });
        MX.audio?.beep('toggle');
      },

      onToolResult(_call, result) {
        const ok = !result?.error;
        const summary = ok
          ? Object.entries(result).filter(([k]) => k !== 'status')
              .map(([k, v]) => `${k}:${typeof v === 'string' ? v : JSON.stringify(v)}`)
              .join(' · ')
              .slice(0, 100) || (result.status || 'ok')
          : `error: ${result.error}`;
        pushLine({
          tag: ok ? 'ok' : 'err',
          tagText: ok ? '◀ OK' : '◀ FAIL',
          msg: summary,
          cls: 'term-msg--tool',
        });
      },

      onDone(/* fullText */) {
        // Remove the streaming caret (might already be gone if last round was tools)
        caretEl?.remove();
        caretEl = null;
        MX.audio?.beep('reply');
        // If nothing visible at all, leave a fallback
        if (!firstChunkSeen && !linesEl.lastChild?.classList?.contains('terminal-line')) {
          // nothing to add
        }
      },

      onError(err) {
        // Sanitize error for terminal — no raw HTML dumps
        const errMsg = String(err.message || 'uplink error')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .slice(0, 80);
        pushLine({ tag: 'err', tagText: 'AI', msg: `(${errMsg})`, cls: 'term-msg--dim' });
      },
    });
  }

  /* ---------- expose for cross-module use ---------- */
  MX.terminal = {
    push: pushLine,
    pause: () => { paused = true; },
    resume: () => { paused = false; },
  };

  /* ---------- kick off ---------- */
  pushLine({ tag: 'ok',  tagText: 'BOOT', msg: 'matrix.kern · alpha-5 loaded · awaiting directives' });
  pushLine({ tag: 'sys', tagText: 'SYS',  msg: 'architect session bound · console online' });
  // If persistent memory has restored a prior history, surface it discretely
  const memStats = MX.ai?.getHistoryStats?.();
  if (memStats && memStats.turns > 0) {
    pushLine({
      tag: 'info', tagText: 'MEM',
      msg: `${memStats.turns} conversational turn(s) restored from prior session · /forget to wipe`,
    });
  }
  scheduleNext();
})();
