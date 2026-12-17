/* ============================================================
   utils.js — shared helpers (exported on window.MX)
   ============================================================ */
(function () {
  'use strict';

  const MX = (window.MX = window.MX || {});

  /* --- random helpers --- */
  MX.rand    = (min, max) => Math.random() * (max - min) + min;
  MX.randInt = (min, max) => Math.floor(MX.rand(min, max + 1));
  MX.pick    = (arr) => arr[MX.randInt(0, arr.length - 1)];
  MX.chance  = (p) => Math.random() < p;

  /* --- formatters --- */
  MX.pad = (n, len = 2) => String(n).padStart(len, '0');

  MX.formatTime = (date = new Date()) => {
    const h = MX.pad(date.getUTCHours());
    const m = MX.pad(date.getUTCMinutes());
    const s = MX.pad(date.getUTCSeconds());
    return `${h}:${m}:${s}`;
  };

  MX.formatDate = (date = new Date()) => {
    const y = date.getUTCFullYear();
    const m = MX.pad(date.getUTCMonth() + 1);
    const d = MX.pad(date.getUTCDate());
    return `${y}.${m}.${d}`;
  };

  MX.formatLargeInt = (n) =>
    Math.round(n).toLocaleString('en-US').replace(/,/g, ',');

  MX.formatFloat = (n, digits = 3) => n.toFixed(digits);

  /* --- random identifiers (Matrix-flavored) --- */
  const HEX = '0123456789ABCDEF';
  MX.hexId = (len = 8) => {
    let s = '';
    for (let i = 0; i < len; i++) s += HEX[MX.randInt(0, 15)];
    return s;
  };

  const KATAKANA =
    'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿ';
  MX.kana = (len = 6) => {
    let s = '';
    for (let i = 0; i < len; i++)
      s += KATAKANA[MX.randInt(0, KATAKANA.length - 1)];
    return s;
  };

  MX.ipv4 = () =>
    `${MX.randInt(1, 254)}.${MX.randInt(0, 255)}.${MX.randInt(0, 255)}.${MX.randInt(1, 254)}`;

  MX.sector = () =>
    `SEC-${MX.randInt(1, 9)}.${MX.pad(MX.randInt(0, 99))}`;

  MX.soulId = () => `SOUL-${MX.hexId(8)}-${MX.hexId(4)}`;

  /* --- DOM helpers --- */
  MX.$  = (sel, root = document) => root.querySelector(sel);
  MX.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  MX.el = (tag, attrs = {}, ...children) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class')    n.className = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function')
        n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
    for (const c of children) {
      if (c == null) continue;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return n;
  };

  /* --- flash effect on element (numeric updates) --- */
  MX.flash = (el) => {
    if (!el) return;
    el.classList.remove('flash');
    // eslint-disable-next-line no-unused-expressions
    el.offsetWidth; // reflow
    el.classList.add('flash');
  };

  /* --- highlight tokens inside a string (returns innerHTML safe-ish) --- */
  MX.escapeHTML = (str) =>
    String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  MX.highlight = (str) => {
    let s = MX.escapeHTML(str);
    // numbers
    s = s.replace(/\b(\d+(?:[.,]\d+)*)\b/g, '<span class="hl-num">$1</span>');
    // SOUL-XXXX / IDs / IPs
    s = s.replace(/(SOUL-[A-F0-9]+(?:-[A-F0-9]+)?|SEC-[0-9.]+|0x[A-F0-9]+)/g,
      '<span class="hl-id">$1</span>');
    // OK / DONE / ENFORCED
    s = s.replace(/\b(OK|DONE|ENFORCED|ASSIMILATED|NEUTRALIZED|STABLE|NOMINAL)\b/g,
      '<span class="hl-ok">$1</span>');
    // FAIL / BREACH / etc
    s = s.replace(/\b(FAIL|BREACH|REBEL|ANOMALY|REJECTED|CRITICAL|ZION)\b/g,
      '<span class="hl-bad">$1</span>');
    return s;
  };

  /* --- sleep --- */
  MX.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
})();
