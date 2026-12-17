/* ====================================================================
   FLIPPER VAULT — app.js
   Vanilla JS SPA — localStorage persistence — iOS-style interactions
   ==================================================================== */

(() => {
  'use strict';

  /* ==========================================================
     CATEGORIES — Flipper Zero signal types
     ========================================================== */
  const CATEGORIES = [
    {
      id: 'subghz',
      name: 'Sub-GHz',
      color: '#FF9500',
      desc: 'Télécommandes RF, portails, garages',
      icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h2"/><path d="M20 12h2"/><path d="M5.6 5.6l1.4 1.4"/><path d="M17 17l1.4 1.4"/><path d="M5.6 18.4L7 17"/><path d="M17 7l1.4-1.4"/><circle cx="12" cy="12" r="3"/></svg>`,
    },
    {
      id: 'nfc',
      name: 'NFC',
      color: '#007AFF',
      desc: 'Tags, cartes, bagdes NFC',
      icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 6c5 4 5 8 0 12"/><path d="M9 4c7 6 7 10 0 16"/><path d="M13 2c8 8 8 12 0 20"/></svg>`,
    },
    {
      id: 'rfid',
      name: 'RFID 125 kHz',
      color: '#34C759',
      desc: 'EM4100, HID Prox, etc.',
      icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8 10v4"/><path d="M11 9v6"/><path d="M14 10v4"/><path d="M17 9v6"/></svg>`,
    },
    {
      id: 'infrared',
      name: 'Infrarouge',
      color: '#FF3B30',
      desc: 'Télécommandes IR (TV, climatiseur)',
      icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.5"/><path d="M8 8.5a5 5 0 0 0 0 7"/><path d="M16 8.5a5 5 0 0 1 0 7"/><path d="M5 6a9 9 0 0 0 0 12"/><path d="M19 6a9 9 0 0 1 0 12"/></svg>`,
    },
    {
      id: 'badusb',
      name: 'BadUSB',
      color: '#AF52DE',
      desc: 'Scripts DuckyScript, payloads',
      icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="8" width="20" height="9" rx="2"/><path d="M6 11h.01M10 11h.01M14 11h.01M18 11h.01"/><path d="M7 14h10"/></svg>`,
    },
    {
      id: 'ibutton',
      name: 'iButton',
      color: '#FFCC00',
      desc: 'Dallas 1-Wire, clés interphones',
      icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/></svg>`,
    },
    {
      id: 'gpio',
      name: 'GPIO / U2F',
      color: '#5856D6',
      desc: 'Pinout, modules, U2F',
      icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 9h.01M15 9h.01M9 15h.01M15 15h.01M9 12h.01M15 12h.01M12 9h.01M12 15h.01"/></svg>`,
    },
    {
      id: 'other',
      name: 'Autre',
      color: '#8E8E93',
      desc: 'Divers, notes, ressources',
      icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>`,
    },
  ];

  const getCat = (id) => CATEGORIES.find(c => c.id === id) || CATEGORIES[CATEGORIES.length - 1];

  /* ==========================================================
     STATE + STORAGE
     ========================================================== */
  const STORAGE_KEY = 'flipper-vault::files::v1';

  const state = {
    files: [],
    currentView: 'dashboard',
    currentFilter: 'all',
    searchQuery: '',
    editingId: null,
  };

  function loadFiles() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.error('Storage load failed', e);
      return [];
    }
  }

  function saveFiles() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.files));
    } catch (e) {
      console.error('Storage save failed', e);
      toast('Erreur de sauvegarde');
    }
  }

  function uid() {
    return 'f_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  /* ==========================================================
     DOM REFS
     ========================================================== */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const els = {
    topbar:           $('#topbar'),
    topbarTitle:      $('#topbarTitleCompact'),
    topbarAction:     $('#topbarAction'),
    main:             $('#main'),
    largeTitle:       $('#largeTitle'),
    searchbarWrap:    $('#searchbarWrap'),
    searchInput:      $('#searchInput'),
    searchClear:      $('#searchClear'),

    viewDashboard:    $('[data-view="dashboard"]'),
    viewFiles:        $('[data-view="files"]'),

    heroCount:        $('#heroCount'),
    heroSub:          $('#heroSub'),
    categoryGrid:     $('#categoryGrid'),
    recentList:       $('#recentList'),
    chipRow:          $('#chipRow'),
    fileList:         $('#fileList'),
    emptyState:       $('#emptyState'),
    emptyAddBtn:      $('#emptyAddBtn'),

    tabs:             $$('.tab'),
    tabbar:           $('#tabbar'),

    sheetBackdrop:    $('#sheetBackdrop'),
    addSheet:         $('#addSheet'),
    addSheetTitle:    $('#addSheetTitle'),
    addCancel:        $('#addCancel'),
    addSubmit:        $('#addSubmit'),
    addForm:          $('#addForm'),
    formId:           $('#formId'),
    formTitle:        $('#formTitle'),
    formCategory:     $('#formCategory'),
    formFrequency:    $('#formFrequency'),
    formDescription:  $('#formDescription'),
    formContent:      $('#formContent'),
    formActions:      $('#formActions'),

    detailSheet:      $('#detailSheet'),
    detailBody:       $('#detailBody'),
    detailClose:      $('#detailClose'),
    detailEdit:       $('#detailEdit'),

    exportBtn:        $('#exportBtn'),
    importBtn:        $('#importBtn'),
    importFile:       $('#importFile'),
    wipeBtn:          $('#wipeBtn'),

    toast:            $('#toast'),
  };

  /* ==========================================================
     UTILITIES
     ========================================================== */
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(ts) {
    const d = new Date(ts);
    const now = new Date();
    const diff = (now - d) / 1000;
    if (diff < 60) return "à l'instant";
    if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`;
    if (diff < 86400) return `il y a ${Math.floor(diff / 3600)} h`;
    if (diff < 86400 * 7) return `il y a ${Math.floor(diff / 86400)} j`;
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  }

  let toastTimer = null;
  function toast(msg, opts = {}) {
    const t = els.toast;
    t.textContent = msg;
    if (opts.icon) t.innerHTML = `${opts.icon}<span>${escapeHtml(msg)}</span>`;
    t.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('visible'), opts.duration || 1800);
  }

  /* ==========================================================
     RENDERING — DASHBOARD
     ========================================================== */
  function renderDashboard() {
    const total = state.files.length;
    els.heroCount.textContent = total;
    els.heroSub.textContent = total <= 1 ? 'fichier sauvegardé' : 'fichiers sauvegardés';

    // Category tiles
    els.categoryGrid.innerHTML = CATEGORIES.map(cat => {
      const count = state.files.filter(f => f.category === cat.id).length;
      return `
        <button class="cat-tile" data-cat="${cat.id}">
          <div class="cat-tile-top">
            <span class="cat-iconbox" style="background:${cat.color}">${cat.icon}</span>
            <span class="cat-tile-count">${count}</span>
          </div>
          <div class="cat-tile-name">${cat.name}</div>
        </button>
      `;
    }).join('');

    $$('.cat-tile', els.categoryGrid).forEach(tile => {
      tile.addEventListener('click', () => {
        state.currentFilter = tile.dataset.cat;
        switchView('files');
      });
    });

    // Recent files
    const recent = [...state.files]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 4);
    if (recent.length === 0) {
      els.recentList.innerHTML = `
        <div class="grouped-list">
          <div class="row" style="color: var(--label-tertiary); justify-content: center; padding: 22px;">
            Aucun fichier pour le moment
          </div>
        </div>`;
    } else {
      els.recentList.innerHTML = recent.map(renderFileCard).join('');
      attachFileCardListeners(els.recentList);
    }
  }

  /* ==========================================================
     RENDERING — FILES VIEW
     ========================================================== */
  function renderFiles() {
    // Chip row
    const total = state.files.length;
    const chips = [
      { id: 'all', name: 'Tout', color: null, count: total },
      ...CATEGORIES.map(c => ({
        id: c.id, name: c.name, color: c.color,
        count: state.files.filter(f => f.category === c.id).length,
      })),
    ];

    els.chipRow.innerHTML = chips.map(c => `
      <button class="chip ${state.currentFilter === c.id ? 'active' : ''}" data-cat="${c.id}">
        ${c.color ? `<span class="chip-dot" style="background:${c.color}"></span>` : ''}
        <span>${c.name}</span>
        ${c.count > 0 ? `<span class="chip-count">${c.count}</span>` : ''}
      </button>
    `).join('');

    $$('.chip', els.chipRow).forEach(chip => {
      chip.addEventListener('click', () => {
        state.currentFilter = chip.dataset.cat;
        renderFiles();
      });
    });

    // Filter + search
    const q = state.searchQuery.toLowerCase().trim();
    const filtered = state.files
      .filter(f => state.currentFilter === 'all' || f.category === state.currentFilter)
      .filter(f => !q || f.title.toLowerCase().includes(q) || (f.description || '').toLowerCase().includes(q) || (f.frequency || '').toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt - a.updatedAt);

    if (filtered.length === 0) {
      els.fileList.hidden = true;
      els.emptyState.hidden = false;
      const isFiltered = state.currentFilter !== 'all' || q;
      els.emptyState.querySelector('.empty-title').textContent = isFiltered ? 'Aucun résultat' : 'Aucun fichier';
      els.emptyState.querySelector('.empty-sub').innerHTML = isFiltered
        ? 'Essaie un autre filtre ou un autre terme.'
        : 'Appuie sur le bouton <strong>+</strong> pour en ajouter un.';
      els.emptyAddBtn.hidden = isFiltered;
    } else {
      els.fileList.hidden = false;
      els.emptyState.hidden = true;
      els.fileList.innerHTML = filtered.map(renderFileCard).join('');
      attachFileCardListeners(els.fileList);
    }
  }

  /* ==========================================================
     FILE CARD HTML
     ========================================================== */
  function renderFileCard(f) {
    const cat = getCat(f.category);
    const sub = f.frequency
      ? `${cat.name} · ${escapeHtml(f.frequency)}`
      : (f.description ? escapeHtml(f.description.slice(0, 60)) : cat.name);
    return `
      <button class="file-card" data-id="${f.id}">
        <span class="file-iconbox" style="background:${cat.color}">${cat.icon}</span>
        <span class="file-info">
          <span class="file-title">${escapeHtml(f.title)}</span>
          <span class="file-sub">${sub}</span>
        </span>
        <span class="file-meta">
          <span class="file-meta-badge" style="background:${cat.color}">${escapeHtml(cat.name.split(' ')[0])}</span>
          <span>${formatDate(f.updatedAt)}</span>
        </span>
      </button>
    `;
  }

  function attachFileCardListeners(root) {
    $$('.file-card', root).forEach(card => {
      card.addEventListener('click', () => openDetail(card.dataset.id));
    });
  }

  /* ==========================================================
     VIEW SWITCHING
     ========================================================== */
  function switchView(view) {
    state.currentView = view;
    const isFiles = view === 'files';

    els.viewDashboard.hidden = isFiles;
    els.viewFiles.hidden = !isFiles;

    // Re-trigger fade-in
    const activeView = isFiles ? els.viewFiles : els.viewDashboard;
    activeView.style.animation = 'none';
    void activeView.offsetWidth;
    activeView.style.animation = '';

    els.largeTitle.textContent = isFiles ? 'Fichiers' : 'Accueil';
    els.topbarTitle.textContent = isFiles ? 'Fichiers' : 'Accueil';
    els.searchbarWrap.hidden = !isFiles;

    els.tabs.forEach(t => {
      const isActive = t.dataset.tab === view;
      if (t.dataset.tab === 'add') return;
      t.classList.toggle('active', isActive);
    });

    if (isFiles) renderFiles();
    else renderDashboard();

    // Reset scroll
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /* ==========================================================
     CATEGORY DROPDOWN POPULATION
     ========================================================== */
  function populateCategorySelect() {
    els.formCategory.innerHTML = CATEGORIES.map(c =>
      `<option value="${c.id}">${c.name}</option>`
    ).join('');
  }

  /* ==========================================================
     ADD / EDIT SHEET
     ========================================================== */
  function openAddSheet(file = null) {
    state.editingId = file ? file.id : null;
    els.addSheetTitle.textContent = file ? 'Modifier' : 'Nouveau fichier';

    els.formId.value           = file?.id || '';
    els.formTitle.value        = file?.title || '';
    els.formCategory.value     = file?.category || 'subghz';
    els.formFrequency.value    = file?.frequency || '';
    els.formDescription.value  = file?.description || '';
    els.formContent.value      = file?.content || '';

    // Action buttons (only Delete on edit)
    if (file) {
      els.formActions.innerHTML = `
        <button type="button" class="btn btn-destructive btn-full" id="formDeleteBtn">Supprimer</button>
      `;
      $('#formDeleteBtn').addEventListener('click', () => {
        if (confirm(`Supprimer « ${file.title} » ?`)) {
          deleteFile(file.id);
          closeSheet(els.addSheet);
        }
      });
    } else {
      els.formActions.innerHTML = '';
    }

    openSheet(els.addSheet);
    setTimeout(() => els.formTitle.focus(), 350);
  }

  function submitForm(e) {
    e.preventDefault();
    const title       = els.formTitle.value.trim();
    const category    = els.formCategory.value;
    const frequency   = els.formFrequency.value.trim();
    const description = els.formDescription.value.trim();
    const content     = els.formContent.value;

    if (!title) {
      toast('Le titre est requis');
      els.formTitle.focus();
      return;
    }
    if (!content.trim()) {
      toast('Le contenu est requis');
      els.formContent.focus();
      return;
    }

    const now = Date.now();
    if (state.editingId) {
      const file = state.files.find(f => f.id === state.editingId);
      if (file) {
        Object.assign(file, { title, category, frequency, description, content, updatedAt: now });
      }
      toast('Modifié');
    } else {
      state.files.push({
        id: uid(),
        title, category, frequency, description, content,
        createdAt: now,
        updatedAt: now,
      });
      toast('Ajouté');
    }

    saveFiles();
    closeSheet(els.addSheet);
    if (state.currentView === 'files') renderFiles();
    else renderDashboard();
  }

  /* ==========================================================
     DETAIL SHEET
     ========================================================== */
  function openDetail(id) {
    const file = state.files.find(f => f.id === id);
    if (!file) return;

    const cat = getCat(file.category);

    els.detailBody.innerHTML = `
      <div class="detail-head">
        <div class="detail-iconbox" style="background:${cat.color}">${cat.icon}</div>
        <div class="detail-titles">
          <h2 class="detail-title">${escapeHtml(file.title)}</h2>
          <div class="detail-sub">
            <span class="badge" style="background:${cat.color}">${escapeHtml(cat.name)}</span>
            ${file.frequency ? `<span>· ${escapeHtml(file.frequency)}</span>` : ''}
            <span>· ${formatDate(file.updatedAt)}</span>
          </div>
        </div>
      </div>

      <div class="detail-actions">
        <button class="detail-action" id="copyBtn">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          Copier le code
        </button>
        <button class="detail-action" id="downloadBtn">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          Télécharger
        </button>
        <button class="detail-action destructive" id="deleteBtn" aria-label="Supprimer">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
        </button>
      </div>

      ${file.description ? `
        <div class="detail-section-label">Description</div>
        <div class="detail-description">${escapeHtml(file.description)}</div>
      ` : ''}

      <div class="detail-section-label">Contenu brut</div>
      <pre class="code-block">${escapeHtml(file.content)}</pre>
    `;

    // Wire up action buttons
    $('#copyBtn').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(file.content);
        const btn = $('#copyBtn');
        btn.classList.add('copied');
        btn.innerHTML = `
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          Copié`;
        toast('Code copié dans le presse-papiers');
        setTimeout(() => {
          btn.classList.remove('copied');
          btn.innerHTML = `
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            Copier le code`;
        }, 1600);
      } catch (err) {
        // Fallback for non-HTTPS contexts
        const ta = document.createElement('textarea');
        ta.value = file.content;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); toast('Code copié'); }
        catch (e) { toast('Impossible de copier'); }
        document.body.removeChild(ta);
      }
    });

    $('#downloadBtn').addEventListener('click', () => {
      const safeName = file.title.replace(/[^\w\-]+/g, '_').toLowerCase();
      const ext = guessExtension(file.category);
      const blob = new Blob([file.content], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Fichier téléchargé');
    });

    $('#deleteBtn').addEventListener('click', () => {
      if (confirm(`Supprimer « ${file.title} » ?`)) {
        deleteFile(file.id);
        closeSheet(els.detailSheet);
      }
    });

    // Edit button at top right of sheet
    els.detailEdit.onclick = () => {
      closeSheet(els.detailSheet);
      setTimeout(() => openAddSheet(file), 350);
    };

    openSheet(els.detailSheet);
  }

  function guessExtension(catId) {
    switch (catId) {
      case 'subghz':   return '.sub';
      case 'infrared': return '.ir';
      case 'nfc':      return '.nfc';
      case 'rfid':     return '.rfid';
      case 'ibutton':  return '.ibtn';
      case 'badusb':   return '.txt';
      default:         return '.txt';
    }
  }

  function deleteFile(id) {
    state.files = state.files.filter(f => f.id !== id);
    saveFiles();
    if (state.currentView === 'files') renderFiles();
    else renderDashboard();
    toast('Supprimé');
  }

  /* ==========================================================
     SHEET ANIMATIONS
     ========================================================== */
  let openedSheet = null;

  function openSheet(sheet) {
    if (openedSheet) closeSheet(openedSheet);
    sheet.hidden = false;
    sheet.setAttribute('aria-hidden', 'false');
    els.sheetBackdrop.hidden = false;
    // Force reflow then add class
    void sheet.offsetWidth;
    void els.sheetBackdrop.offsetWidth;
    sheet.classList.add('visible');
    els.sheetBackdrop.classList.add('visible');
    openedSheet = sheet;
    document.body.style.overflow = 'hidden';
  }

  function closeSheet(sheet) {
    if (!sheet) return;
    sheet.classList.remove('visible');
    els.sheetBackdrop.classList.remove('visible');
    setTimeout(() => {
      sheet.hidden = true;
      sheet.setAttribute('aria-hidden', 'true');
      els.sheetBackdrop.hidden = true;
      document.body.style.overflow = '';
    }, 380);
    openedSheet = null;
  }

  /* ==========================================================
     EXPORT / IMPORT / WIPE
     ========================================================== */
  function exportData() {
    if (state.files.length === 0) {
      toast('Rien à exporter');
      return;
    }
    const payload = {
      app: 'flipper-vault',
      version: 1,
      exportedAt: new Date().toISOString(),
      files: state.files,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flipper-vault-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`${state.files.length} fichier(s) exporté(s)`);
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        const incoming = Array.isArray(parsed) ? parsed : parsed.files;
        if (!Array.isArray(incoming)) throw new Error('Bad format');

        const existingIds = new Set(state.files.map(f => f.id));
        let added = 0, merged = 0;
        incoming.forEach(item => {
          if (!item || !item.title || !item.content) return;
          const obj = {
            id: item.id || uid(),
            title:       String(item.title).slice(0, 200),
            category:    CATEGORIES.find(c => c.id === item.category) ? item.category : 'other',
            frequency:   String(item.frequency || '').slice(0, 200),
            description: String(item.description || '').slice(0, 2000),
            content:     String(item.content),
            createdAt:   item.createdAt || Date.now(),
            updatedAt:   item.updatedAt || Date.now(),
          };
          if (existingIds.has(obj.id)) {
            // Replace
            state.files = state.files.map(f => f.id === obj.id ? obj : f);
            merged++;
          } else {
            state.files.push(obj);
            existingIds.add(obj.id);
            added++;
          }
        });

        saveFiles();
        renderDashboard();
        renderFiles();
        toast(`${added} ajouté(s), ${merged} mis à jour`, { duration: 2400 });
      } catch (err) {
        console.error(err);
        toast('Fichier JSON invalide');
      }
    };
    reader.readAsText(file);
  }

  function wipeAll() {
    if (state.files.length === 0) { toast('Déjà vide'); return; }
    const ok = confirm(`Supprimer définitivement tous les ${state.files.length} fichier(s) ? Cette action est irréversible. Pense à exporter avant.`);
    if (!ok) return;
    state.files = [];
    saveFiles();
    renderDashboard();
    renderFiles();
    toast('Tout a été effacé');
  }

  /* ==========================================================
     SEED DATA (only first launch, optional)
     ========================================================== */
  function seedIfEmpty() {
    if (state.files.length > 0) return;
    const now = Date.now();
    state.files = [
      {
        id: uid(),
        title: 'Exemple — Portail 433 MHz',
        category: 'subghz',
        frequency: '433.92 MHz',
        description: 'Exemple de fichier .sub Flipper Zero. Tu peux supprimer cet item.',
        content:
`Filetype: Flipper SubGhz Key File
Version: 1
Frequency: 433920000
Preset: FuriHalSubGhzPresetOok650Async
Protocol: Princeton
Bit: 24
Key: 00 00 00 00 00 D5 71 84
TE: 405
Repeat: 5`,
        createdAt: now - 1000 * 60 * 60 * 2,
        updatedAt: now - 1000 * 60 * 60 * 2,
      },
      {
        id: uid(),
        title: 'Exemple — TV Samsung Power',
        category: 'infrared',
        frequency: 'NEC',
        description: 'Bouton power universel pour TV Samsung.',
        content:
`Filetype: IR signals file
Version: 1
#
name: Power
type: parsed
protocol: NECext
address: 07 00 00 00
command: 02 00 00 00`,
        createdAt: now - 1000 * 60 * 60 * 24,
        updatedAt: now - 1000 * 60 * 60 * 24,
      },
      {
        id: uid(),
        title: 'Exemple — Hello World BadUSB',
        category: 'badusb',
        frequency: 'DuckyScript',
        description: 'Script de démo qui ouvre un éditeur de texte et écrit Hello.',
        content:
`REM Démo BadUSB
DELAY 1000
GUI r
DELAY 500
STRING notepad
ENTER
DELAY 800
STRING Hello from Flipper Zero
ENTER`,
        createdAt: now - 1000 * 60 * 60 * 48,
        updatedAt: now - 1000 * 60 * 60 * 48,
      },
    ];
    saveFiles();
  }

  /* ==========================================================
     EVENT BINDINGS
     ========================================================== */
  function bindEvents() {
    // Tabs
    els.tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        if (target === 'add') openAddSheet();
        else switchView(target);
      });
    });

    // Search
    els.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      els.searchClear.hidden = !e.target.value;
      renderFiles();
    });
    els.searchClear.addEventListener('click', () => {
      els.searchInput.value = '';
      state.searchQuery = '';
      els.searchClear.hidden = true;
      els.searchInput.focus();
      renderFiles();
    });

    // Sheets
    els.sheetBackdrop.addEventListener('click', () => {
      if (openedSheet) closeSheet(openedSheet);
    });
    els.addCancel.addEventListener('click', () => closeSheet(els.addSheet));
    els.addSubmit.addEventListener('click', () => els.addForm.requestSubmit());
    els.addForm.addEventListener('submit', submitForm);
    els.detailClose.addEventListener('click', () => closeSheet(els.detailSheet));

    // ESC closes sheets
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && openedSheet) closeSheet(openedSheet);
      // Cmd/Ctrl+K focus search
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        switchView('files');
        setTimeout(() => els.searchInput.focus(), 100);
      }
      // Cmd/Ctrl+N new
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openAddSheet();
      }
    });

    // Top bar action (settings shortcut — opens dashboard)
    els.topbarAction.addEventListener('click', () => switchView('dashboard'));

    // Empty state add btn
    els.emptyAddBtn.addEventListener('click', () => openAddSheet());

    // Export / Import / Wipe
    els.exportBtn.addEventListener('click', exportData);
    els.importBtn.addEventListener('click', () => els.importFile.click());
    els.importFile.addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (f) importData(f);
      e.target.value = '';
    });
    els.wipeBtn.addEventListener('click', wipeAll);

    // Scroll → toggle topbar blur + compact title
    let lastScroll = 0;
    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      const scrolled = y > 14;
      els.topbar.classList.toggle('scrolled', scrolled);
      lastScroll = y;
    }, { passive: true });
  }

  /* ==========================================================
     INIT
     ========================================================== */
  function init() {
    state.files = loadFiles();
    seedIfEmpty();
    populateCategorySelect();
    bindEvents();
    renderDashboard();
    renderFiles();
    switchView('dashboard');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
