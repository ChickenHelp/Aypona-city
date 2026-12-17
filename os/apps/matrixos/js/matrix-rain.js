/* ============================================================
   matrix-rain.js — Canvas falling-glyph background
   ============================================================ */
(function () {
  'use strict';

  const canvas = document.getElementById('matrix-rain');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: true });

  // Glyph set: katakana + binary + latin
  const GLYPHS =
    'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン' +
    '0123456789' +
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ' +
    '$+-*/=%"\'#&_(),.;:?!|°<>'.split('').join('');

  const FONT_SIZE = 16;
  let cols = 0;
  let drops = [];
  let dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width  = window.innerWidth  * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width  = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.floor(window.innerWidth / FONT_SIZE);
    drops = new Array(cols).fill(0).map(() => ({
      y:    Math.random() * window.innerHeight / FONT_SIZE,
      speed: 0.35 + Math.random() * 0.85,
      bright: Math.random() < 0.12, // some columns extra bright
    }));
  }

  function draw() {
    // fade trail
    ctx.fillStyle = 'rgba(0, 5, 3, 0.08)';
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

    ctx.font = `${FONT_SIZE}px "Share Tech Mono", monospace`;
    ctx.textBaseline = 'top';

    for (let i = 0; i < cols; i++) {
      const drop = drops[i];
      const glyph = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      const x = i * FONT_SIZE;
      const y = drop.y * FONT_SIZE;

      // leading glyph (brighter)
      if (drop.bright) {
        ctx.fillStyle = '#aaffb8';
      } else {
        ctx.fillStyle = '#88ff9a';
      }
      ctx.fillText(glyph, x, y);

      // trailing softer glyph
      ctx.fillStyle = 'rgba(0, 255, 65, 0.65)';
      ctx.fillText(glyph, x, y - FONT_SIZE);

      drop.y += drop.speed;
      if (drop.y * FONT_SIZE > window.innerHeight && Math.random() > 0.975) {
        drop.y = 0;
        drop.speed = 0.35 + Math.random() * 0.85;
        drop.bright = Math.random() < 0.12;
      }
    }

    requestAnimationFrame(draw);
  }

  resize();
  window.addEventListener('resize', resize);
  draw();
})();
