/* ============================================================
   voice-input.js — Web Speech Recognition wrapper
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const supported = !!SR;

  // Auto-submit after this many ms of silence
  const SILENCE_MS = 1800;

  let recognition = null;
  let listening = false;
  let silenceTimer = null;
  let finalTranscript = '';
  let lastInterim = '';

  function clearSilence() {
    if (silenceTimer) { clearTimeout(silenceTimer); silenceTimer = null; }
  }

  /**
   * Start listening.
   * @param {{
   *   onInterim?: (text: string) => void,
   *   onFinal?:   (text: string) => void,
   *   onError?:   (err: Error) => void,
   *   onStart?:   () => void,
   *   onEnd?:     () => void,
   * }} cb
   */
  function start(cb = {}) {
    if (!supported) {
      cb.onError?.(new Error('speech recognition not supported in this browser'));
      return false;
    }
    if (listening) return false;

    // Cancel any TTS first so we don't pick up our own voice
    MX.voice?.cancel();

    recognition = new SR();
    // Default language by mode: Matrix = en-US, Zion = fr-FR.
    // Browser will fall back gracefully if unavailable.
    const isZion = MX.mode?.current === 'zion';
    recognition.lang = isZion ? 'fr-FR' : 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    finalTranscript = '';
    lastInterim = '';

    recognition.onstart = () => {
      listening = true;
      cb.onStart?.();
    };

    recognition.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        const text = result[0].transcript;
        if (result.isFinal) {
          finalTranscript += text + ' ';
        } else {
          interim += text;
        }
      }
      const display = (finalTranscript + interim).trim();
      lastInterim = display;
      cb.onInterim?.(display);

      // Reset silence timer (auto-submit after pause)
      clearSilence();
      if (display) {
        silenceTimer = setTimeout(() => {
          // Auto-submit on sustained silence
          submitAndEnd(cb);
        }, SILENCE_MS);
      }
    };

    recognition.onerror = (e) => {
      const err = new Error(e.error || 'unknown recognition error');
      // 'no-speech' and 'aborted' are not real errors from the user's POV
      if (e.error !== 'no-speech' && e.error !== 'aborted') {
        cb.onError?.(err);
      }
    };

    recognition.onend = () => {
      listening = false;
      clearSilence();
      cb.onEnd?.();
    };

    try {
      recognition.start();
      return true;
    } catch (err) {
      cb.onError?.(err);
      return false;
    }
  }

  function submitAndEnd(cb) {
    const text = (lastInterim || finalTranscript).trim();
    try { recognition?.stop(); } catch (_) {}
    if (text) cb.onFinal?.(text);
  }

  function stop() {
    if (!recognition) return;
    clearSilence();
    try { recognition.stop(); } catch (_) {}
  }

  function abort() {
    if (!recognition) return;
    clearSilence();
    try { recognition.abort(); } catch (_) {}
  }

  MX.voiceInput = {
    start, stop, abort,
    isSupported:  () => supported,
    isListening:  () => listening,
  };
})();
