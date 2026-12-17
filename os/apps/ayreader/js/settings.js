/* =========================================================
   settings.js — settings panel logic
   ========================================================= */
(function () {
  'use strict';

  const themePicker     = document.getElementById('theme-picker');
  const fontSizeSlider  = document.getElementById('font-size-slider');
  const fontSizeValue   = document.getElementById('font-size-value');
  const fontFamilySelect= document.getElementById('font-family-select');
  const btnReset        = document.getElementById('btn-reset-library');

  /* ---------- Theme ---------- */
  async function init() {
    const theme = await Store.getSetting('app.theme', 'auto');
    applyTheme(theme);
    [...themePicker.children].forEach(b => {
      b.classList.toggle('segmented__item--active', b.dataset.theme === theme);
    });

    const fs = await Store.getSetting('epub.fontSize', 100);
    fontSizeSlider.value = fs;
    fontSizeValue.textContent = fs + '%';

    const ff = await Store.getSetting('epub.fontFamily', 'serif');
    fontFamilySelect.value = ff;
  }

  function applyTheme(theme) {
    document.body.dataset.theme = theme;
    // Update <meta name="theme-color"> dynamically for the browser chrome
    const themeMetaLight = document.querySelector('meta[name="theme-color"][media*="light"]');
    const themeMetaDark  = document.querySelector('meta[name="theme-color"][media*="dark"]');
    // No-op: the media-query-based metas already adapt to system; but for explicit
    // theme override, we don't need to change them — body[data-theme] drives CSS.
  }

  themePicker.addEventListener('click', async (e) => {
    const b = e.target.closest('.segmented__item');
    if (!b) return;
    const theme = b.dataset.theme;
    [...themePicker.children].forEach(c => c.classList.remove('segmented__item--active'));
    b.classList.add('segmented__item--active');
    applyTheme(theme);
    await Store.setSetting('app.theme', theme);
  });

  /* ---------- EPUB defaults ---------- */
  fontSizeSlider.addEventListener('input', async (e) => {
    const v = parseInt(e.target.value, 10);
    fontSizeValue.textContent = v + '%';
    await Store.setSetting('epub.fontSize', v);
    if (window.EpubReader && window.EpubReader.setFontSize) {
      window.EpubReader.setFontSize(v);
    }
  });

  fontFamilySelect.addEventListener('change', async (e) => {
    const v = e.target.value;
    await Store.setSetting('epub.fontFamily', v);
    if (window.EpubReader && window.EpubReader.setFontFamily) {
      window.EpubReader.setFontFamily(v);
    }
  });

  /* ---------- Reset ---------- */
  btnReset.addEventListener('click', async () => {
    if (!confirm('Cette action supprimera tous les livres et données de progression. Continuer ?')) return;
    await Store.resetAll();
    window.App.toast('Bibliothèque réinitialisée');
    await window.Library.reload();
  });

  /* Init asap (storage is ready synchronously from the user's perspective) */
  init();

  window.Settings = { applyTheme, init };
})();
