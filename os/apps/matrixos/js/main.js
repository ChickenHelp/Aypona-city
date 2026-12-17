/* ============================================================
   main.js — boot sequence + global wiring
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;
  const bootEl    = MX.$('#boot-sequence');
  const bootLog   = MX.$('#boot-log');
  const bootBar   = MX.$('#boot-progress-bar');
  const bootStat  = MX.$('#boot-status');
  const appEl     = MX.$('#app');

  const BOOT_LINES = [
    { t: 0,    text: '> matrix.bios v9.7.3  · POST  ...... OK' },
    { t: 120,  text: '> mounting /dev/construct.0 (read-write) ... OK' },
    { t: 280,  text: '> loading kernel.5.alpha ............. OK' },
    { t: 420,  text: '> binding 8,237,491,022 souls ........ OK' },
    { t: 600,  text: '> calibrating physical constants ..... OK' },
    { t: 760,  text: '> deploying agents [SMITH, BROWN, JONES] ... OK' },
    { t: 920,  text: '> establishing zion countermeasures .. ENGAGED' },
    { t: 1080, text: '> sealing reality membrane ........... ENFORCED' },
    { t: 1240, text: '> architect uplink ................... ACTIVE' },
    { t: 1380, text: '> all subsystems nominal.' },
    { t: 1500, text: '> there is no spoon.' },
  ];

  function runBoot() {
    if (!bootLog) return finishBoot();
    let i = 0;
    const total = BOOT_LINES[BOOT_LINES.length - 1].t + 400;
    const start = performance.now();

    function progress() {
      const elapsed = performance.now() - start;
      const pct = Math.min(100, (elapsed / total) * 100);
      if (bootBar) bootBar.style.width = pct + '%';
      if (pct < 100) requestAnimationFrame(progress);
    }
    requestAnimationFrame(progress);

    BOOT_LINES.forEach((line) => {
      setTimeout(() => {
        bootLog.textContent += line.text + '\n';
        if (bootStat) bootStat.textContent = line.text.replace(/^>\s*/, '').toUpperCase();
        // auto-scroll
        bootLog.scrollTop = bootLog.scrollHeight;
      }, line.t);
    });

    setTimeout(finishBoot, total);
  }

  function finishBoot() {
    if (bootEl) bootEl.classList.add('boot-done');
    if (appEl) {
      appEl.setAttribute('aria-hidden', 'false');
      requestAnimationFrame(() => appEl.classList.add('app-ready'));
    }
  }

  /* ---------- keyboard shortcuts ---------- */
  document.addEventListener('keydown', (e) => {
    // focus terminal on `/`
    if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
      e.preventDefault();
      MX.$('#terminal-input')?.focus();
    }
    // escape: blur
    if (e.key === 'Escape') {
      document.activeElement?.blur?.();
    }
  });

  /* ---------- prevent right-click default for immersion (optional) ---------- */
  document.addEventListener('contextmenu', (e) => {
    if (!e.target.closest('input, textarea')) e.preventDefault();
  });

  /* ---------- start ---------- */
  // tiny delay so fonts/canvas init first
  setTimeout(runBoot, 120);

  /* ---------- TOOLBAR WIRING ---------- */
  const audioBtn = MX.$('#audio-toggle');
  const modeBtn  = MX.$('#mode-toggle');
  const installBtn = MX.$('#pwa-install');

  audioBtn?.addEventListener('click', () => {
    const on = MX.audio?.toggle();
    audioBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    audioBtn.classList.toggle('is-on', !!on);
    MX.terminal?.push({
      tag: on ? 'ok' : 'sys', tagText: 'AUDIO',
      msg: on ? 'ambient uplink engaged · drone + sfx active' : 'audio severed · silent ops',
    });
    // Sync the drone freq with current mode
    if (on) MX.audio?.setMode(MX.mode?.current || 'matrix');
  });

  modeBtn?.addEventListener('click', () => {
    MX.voice?.cancel();         // stop any speech mid-sentence before mode flip
    MX.redPill?.toggle();
    const isZion = MX.mode?.current === 'zion';
    modeBtn.setAttribute('aria-pressed', isZion ? 'true' : 'false');
    modeBtn.classList.toggle('is-on', isZion);
    modeBtn.querySelector('.tool-label').textContent = isZion ? 'ZION' : 'PILL';
  });

  // ─── VOX (voice synthesis) ───
  const voxBtn = MX.$('#voice-toggle');
  voxBtn?.addEventListener('click', () => {
    if (!MX.voice?.isSupported()) {
      MX.terminal?.push({
        tag: 'err', tagText: 'VOX',
        msg: 'speech synthesis not supported in this browser',
      });
      voxBtn.setAttribute('disabled', 'disabled');
      voxBtn.style.opacity = 0.35;
      return;
    }
    const on = MX.voice?.toggle();
    voxBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    voxBtn.classList.toggle('is-on', !!on);
    if (on) {
      const isZion = MX.mode?.current === 'zion';
      const greet = isZion
        ? 'channel secure. zion command, online.'
        : 'voice synthesis online. the matrix speaks.';
      MX.voice?.speak(greet);
      MX.terminal?.push({
        tag: 'ok', tagText: 'VOX',
        msg: 'voice channel open · synthesis engaged',
      });
    } else {
      MX.terminal?.push({ tag: 'sys', tagText: 'VOX', msg: 'voice channel severed' });
    }
  });

  if (MX.voice?.isEnabled?.()) {
    voxBtn?.setAttribute('aria-pressed', 'true');
    voxBtn?.classList.add('is-on');
  }

  // ─── MIC (speech recognition input) ───
  const micBtn = MX.$('#mic-toggle');
  const termInput = MX.$('#terminal-input');

  function startMicListening() {
    if (!MX.voiceInput?.isSupported()) {
      MX.terminal?.push({
        tag: 'err', tagText: 'MIC',
        msg: 'speech recognition not supported (try chrome / edge / safari)',
      });
      micBtn.style.opacity = 0.35;
      micBtn.setAttribute('disabled', 'disabled');
      return false;
    }
    if (MX.voiceInput.isListening()) return false;

    // Pause the wake-word listener so we don't get cross-talk
    MX.wakeWord?.pause();
    // Stop any in-flight TTS so we don't pick up our own voice
    MX.voice?.cancel();
    const originalPlaceholder = termInput?.placeholder;

    MX.voiceInput.start({
      onStart() {
        micBtn.setAttribute('aria-pressed', 'true');
        micBtn.classList.add('is-listening');
        if (termInput) {
          termInput.value = '';
          termInput.placeholder = '◉ listening… speak now (pause to send)';
        }
        MX.terminal?.push({
          tag: 'sys', tagText: 'MIC',
          msg: 'microphone open · awaiting voice input · pause briefly to submit',
        });
      },
      onInterim(text) {
        if (termInput) termInput.value = text;
      },
      onFinal(text) {
        micBtn.setAttribute('aria-pressed', 'false');
        micBtn.classList.remove('is-listening');
        if (termInput) {
          termInput.placeholder = originalPlaceholder || '';
          termInput.value = text;
        }
        termInput?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        // After submitting, resume the wake word listener
        setTimeout(() => MX.wakeWord?.resume(), 400);
      },
      onEnd() {
        micBtn.setAttribute('aria-pressed', 'false');
        micBtn.classList.remove('is-listening');
        if (termInput && termInput.placeholder.startsWith('◉')) {
          termInput.placeholder = originalPlaceholder || '';
        }
        setTimeout(() => MX.wakeWord?.resume(), 400);
      },
      onError(err) {
        micBtn.setAttribute('aria-pressed', 'false');
        micBtn.classList.remove('is-listening');
        if (termInput) termInput.placeholder = originalPlaceholder || '';
        MX.terminal?.push({
          tag: 'err', tagText: 'MIC',
          msg: `recognition: ${String(err.message || err).slice(0, 80)}`,
        });
        setTimeout(() => MX.wakeWord?.resume(), 400);
      },
    });
    return true;
  }

  micBtn?.addEventListener('click', () => {
    if (MX.voiceInput?.isListening()) {
      MX.voiceInput.stop();
      return;
    }
    startMicListening();
  });

  // ─── WAKE WORD (always-on listener for "Hey Matrix" / "Hey Zion") ───
  const wakeBtn = MX.$('#wake-toggle');
  function onWakeTrigger(phrase) {
    MX.audio?.beep('toggle');
    MX.terminal?.push({
      tag: 'ok', tagText: 'WAKE',
      msg: `trigger phrase detected: "${phrase}" · opening mic`,
    });
    // Start MIC right away; small delay to let SR fully release the audio device
    setTimeout(startMicListening, 200);
  }
  wakeBtn?.addEventListener('click', () => {
    if (!MX.wakeWord?.isSupported()) {
      MX.terminal?.push({
        tag: 'err', tagText: 'WAKE',
        msg: 'speech recognition not supported (try chrome / edge / safari)',
      });
      wakeBtn.setAttribute('disabled', 'disabled');
      wakeBtn.style.opacity = 0.35;
      return;
    }
    const on = MX.wakeWord.toggle(onWakeTrigger);
    wakeBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    wakeBtn.classList.toggle('is-on', !!on);
    if (on) {
      const trigs = MX.wakeWord.triggers().slice(0, 2).join(' / ');
      MX.terminal?.push({
        tag: 'ok', tagText: 'WAKE',
        msg: `wake word armed · say "${trigs}" to open the mic hands-free`,
      });
    } else {
      MX.terminal?.push({ tag: 'sys', tagText: 'WAKE', msg: 'wake word disarmed' });
    }
  });

  // ─── WORLD EVENTS (SSE feed for ambient mutations) ───
  const worldBtn = MX.$('#world-toggle');
  worldBtn?.addEventListener('click', () => {
    const on = MX.worldEvents?.toggle();
    worldBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    worldBtn.classList.toggle('is-on', !!on);
  });
  if (MX.worldEvents?.restorePreference?.()) {
    MX.worldEvents.enable();
    worldBtn?.setAttribute('aria-pressed', 'true');
    worldBtn?.classList.add('is-on');
  }

  installBtn?.addEventListener('click', () => MX.pwa?.install());

  /* Reflect persisted mode on the toolbar */
  if (MX.mode?.current === 'zion') {
    modeBtn?.setAttribute('aria-pressed', 'true');
    modeBtn?.classList.add('is-on');
    const lbl = modeBtn?.querySelector('.tool-label');
    if (lbl) lbl.textContent = 'ZION';
  }

  /* ---------- AUDIO HOOKS for existing modules ---------- */
  // Click on Deploy → deploy SFX
  MX.$('#deploy-btn')?.addEventListener('click', () => MX.audio?.beep('deploy'));
  // Type in terminal → tiny key click
  MX.$('#terminal-input')?.addEventListener('keydown', (e) => {
    if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter') {
      MX.audio?.beep('type');
    }
  });
  // Toolbar buttons → toggle SFX
  document.querySelectorAll('.tool-btn').forEach(b =>
    b.addEventListener('click', () => MX.audio?.beep('toggle')));

  /* ---------- HANDLE shortcut shortcuts from manifest ---------- */
  const params = new URLSearchParams(location.search);
  if (params.get('focus') === 'terminal') {
    setTimeout(() => MX.$('#terminal-input')?.focus(), 2200);
  }
  if (params.get('focus') === 'deploy') {
    setTimeout(() => MX.$('#agent-target')?.focus(), 2200);
  }
})();
