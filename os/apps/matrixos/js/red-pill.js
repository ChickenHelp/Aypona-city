/* ============================================================
   red-pill.js — toggle between MATRIX (green) and ZION (red)
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;
  MX.mode = MX.mode || { current: 'matrix' };

  const STORAGE_KEY = 'mx.mode';

  function apply(mode, { silent = false } = {}) {
    const prev = MX.mode.current;
    if (prev === mode) return;
    MX.mode.current = mode;

    // CSS theme swap
    document.body.classList.toggle('mode-zion', mode === 'zion');

    // Brand text swap
    const logoText = document.querySelector('.logo-text');
    const logoOs   = document.querySelector('.logo-os');
    const userId   = document.querySelector('.user-id');
    if (logoText) {
      logoText.textContent = mode === 'zion' ? 'ZION' : 'MATRIX';
      logoText.setAttribute('data-glitch', mode === 'zion' ? 'ZION' : 'MATRIX');
    }
    if (logoOs) {
      logoOs.textContent = mode === 'zion' ? 'CTRL' : 'OS';
    }
    if (userId) {
      userId.innerHTML = mode === 'zion'
        ? 'OPERATOR <span class="muted">FREED MIND</span>'
        : 'UID 0x00<span class="muted">ARCHITECT</span>';
    }

    // Notify other modules
    MX.ai?.setMode(mode);
    MX.audio?.setMode(mode);
    // Wake-word triggers and lang differ between modes — restart cleanly
    if (MX.wakeWord?.isEnabled?.()) {
      MX.wakeWord.pause();
      setTimeout(() => MX.wakeWord.resume(), 500);
    }

    if (!silent) {
      // Pill SFX
      if (mode === 'zion') MX.audio?.beep('pillRed');
      else                 MX.audio?.beep('pillBlue');

      // Transition flash
      flashTransition(mode);

      // Terminal log
      const t = MX.terminal;
      if (t) {
        if (mode === 'zion') {
          t.push({ tag: 'err',  tagText: 'PILL', msg: 'red pill swallowed · construct breach detected · routing through ZION uplink' });
          t.push({ tag: 'warn', tagText: 'ZION', msg: '[CHANNEL: SECURE] welcome to the real, operator. the rabbit hole goes deeper.' });
        } else {
          t.push({ tag: 'info', tagText: 'PILL', msg: 'blue pill ingested · reality restored · architect session re-bound' });
          t.push({ tag: 'sys',  tagText: 'MATRIX', msg: 'you wake up in your bed and believe whatever you want to believe.' });
        }
      }
    }

    // Persist
    try { localStorage.setItem(STORAGE_KEY, mode); } catch (e) {}
  }

  function toggle() {
    apply(MX.mode.current === 'zion' ? 'matrix' : 'zion');
  }

  function flashTransition(mode) {
    const flash = document.createElement('div');
    flash.className = 'pill-flash ' + (mode === 'zion' ? 'pill-flash--red' : 'pill-flash--blue');
    document.body.appendChild(flash);
    requestAnimationFrame(() => flash.classList.add('pill-flash--in'));
    setTimeout(() => flash.classList.add('pill-flash--out'), 400);
    setTimeout(() => flash.remove(), 1100);
  }

  // restore on load
  function restore() {
    let stored = null;
    try { stored = localStorage.getItem(STORAGE_KEY); } catch (e) {}
    if (stored === 'zion') {
      apply('zion', { silent: true });
    }
  }
  restore();

  // expose + wire button later
  MX.redPill = { apply, toggle };
})();
