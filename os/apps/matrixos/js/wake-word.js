/* ============================================================
   wake-word.js — always-on listener for activation phrases
   Pauses while MIC or TTS is active so we don't pick up our own voice.
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const supported = !!SR;
  const STORAGE_KEY = 'mx.wake';

  // Phrases that activate the MIC. Match is substring-based, case-insensitive.
  const TRIGGERS = [
    'hey matrix',
    'matrix',
    'hé matrix',
    'eh matrix',
    'ok matrix',
  ];
  // Trigger phrases for Zion mode
  const TRIGGERS_ZION = [
    'hey zion',
    'zion command',
    'zion',
    'hé zion',
  ];

  let recognition = null;
  let enabled = false;
  let armed = false;        // listening right now
  let restartTimer = null;
  let onTriggerCb = null;
  let lastTriggerTs = 0;

  function getTriggers() {
    return MX.mode?.current === 'zion' ? TRIGGERS_ZION : TRIGGERS;
  }

  function matchesTrigger(text) {
    const lower = text.toLowerCase();
    for (const t of getTriggers()) {
      if (lower.includes(t)) return t;
    }
    return null;
  }

  function startListener() {
    if (!supported || !enabled || armed) return;
    // Don't run wake word while user is speaking through MIC,
    // or while TTS is currently playing (Web Speech can self-loop)
    if (MX.voiceInput?.isListening?.()) return;

    recognition = new SR();
    const isZion = MX.mode?.current === 'zion';
    recognition.lang = isZion ? 'fr-FR' : 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => { armed = true; };

    recognition.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript;
        const hit = matchesTrigger(text);
        if (!hit) continue;
        // Debounce: ignore if we just triggered (<1.5s)
        const now = Date.now();
        if (now - lastTriggerTs < 1500) continue;
        lastTriggerTs = now;
        // Stop wake listener and fire callback
        try { recognition.stop(); } catch (_) {}
        onTriggerCb?.(hit);
        return;
      }
    };

    recognition.onerror = (e) => {
      // 'no-speech' / 'aborted' are noise. 'not-allowed' = permission denied.
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        enabled = false;
        MX.terminal?.push({
          tag: 'err', tagText: 'WAKE',
          msg: 'microphone permission denied · wake word disabled',
        });
      }
    };

    recognition.onend = () => {
      armed = false;
      // Auto-restart unless we were toggled off
      if (enabled && !MX.voiceInput?.isListening?.()) {
        clearTimeout(restartTimer);
        // Small backoff to avoid CPU thrash on consecutive aborts
        restartTimer = setTimeout(startListener, 400);
      }
    };

    try {
      recognition.start();
    } catch (err) {
      // Some browsers throw if start() is called twice in quick succession
      armed = false;
      clearTimeout(restartTimer);
      restartTimer = setTimeout(startListener, 600);
    }
  }

  function stopListener() {
    clearTimeout(restartTimer);
    if (recognition) {
      try { recognition.abort(); } catch (_) {}
    }
    armed = false;
  }

  /* ──────────────── public API ──────────────── */
  function enable(onTrigger) {
    if (!supported) return false;
    onTriggerCb = onTrigger;
    enabled = true;
    try { localStorage.setItem(STORAGE_KEY, '1'); } catch (_) {}
    startListener();
    return true;
  }

  function disable() {
    enabled = false;
    try { localStorage.setItem(STORAGE_KEY, '0'); } catch (_) {}
    stopListener();
  }

  function toggle(onTrigger) {
    if (enabled) { disable(); return false; }
    return enable(onTrigger);
  }

  // Called by MIC module right before it starts → we pause to avoid feedback
  function pause() { stopListener(); }
  // Called by MIC module after it stops → we resume listening
  function resume() {
    if (enabled) {
      clearTimeout(restartTimer);
      restartTimer = setTimeout(startListener, 300);
    }
  }

  // Restore preference (doesn't auto-start; needs user gesture)
  function restorePreference() {
    try { return localStorage.getItem(STORAGE_KEY) === '1'; }
    catch (_) { return false; }
  }

  MX.wakeWord = {
    enable, disable, toggle, pause, resume,
    isSupported: () => supported,
    isEnabled:   () => enabled,
    restorePreference,
    triggers:    () => getTriggers().slice(),
  };
})();
