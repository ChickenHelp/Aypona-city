/* =============================================================
   SSD — Aypona OS
   Simulated local file explorer (Finder-style)
   Persistence: localStorage
   ============================================================= */

(() => {
  'use strict';

  // --------- CONSTANTS ----------------------------------------
  const LS_KEY      = 'aypona-ssd-fs-v1';
  const LS_VIEW_KEY = 'aypona-ssd-view-v1';
  const STORAGE_BYTES_TOTAL = 256 * 1024 * 1024 * 1024; // 256 GB simulé
  const TAGS = {
    webapp:    { color: 'var(--accent)',  label: 'webapp' },
    game:      { color: 'var(--orange)',  label: 'game' },
    premium:   { color: 'var(--violet)',  label: 'premium' },
    important: { color: 'var(--red)',     label: 'important' },
    work:      { color: 'var(--green)',   label: 'work' },
  };

  // --------- UTIL ----------------------------------------------
  const $  = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const now = () => Date.now();

  function fmtBytes(bytes) {
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} Ko`;
    if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} Mo`;
    return `${(bytes / 1024 ** 3).toFixed(2)} Go`;
  }
  function fmtDate(ts) {
    const d = new Date(ts);
    const today = new Date();
    const isToday = d.toDateString() === today.toDateString();
    if (isToday) {
      return `aujourd'hui ${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
    }
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function ext(name) {
    const i = name.lastIndexOf('.');
    return i >= 0 ? name.slice(i + 1).toLowerCase() : '';
  }

  // --------- DATA / STATE -------------------------------------
  const state = {
    fs: null,        // root tree
    cwd: 'root',     // current folder id
    view: 'grid',    // 'grid' | 'list'
    selected: new Set(),
    history: [],
    histIdx: -1,
    search: '',
    activeTagFilter: null,  // null | 'recents' | 'tagged' | tagName
    sidebarMode: 'browse',  // 'browse' | 'recents' | 'tagged' | 'tag:<name>'
    ctxOpenId: null,
    renamingId: null,
  };

  // --------- PERSISTENCE --------------------------------------
  function loadFS() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  }
  function saveFS() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state.fs)); }
    catch (e) { toast('Stockage saturé'); }
  }
  function loadView() {
    return localStorage.getItem(LS_VIEW_KEY) || 'grid';
  }
  function saveView(v) {
    localStorage.setItem(LS_VIEW_KEY, v);
  }

  // --------- FS PRIMITIVES ------------------------------------
  function makeRoot() {
    const t = now();
    return {
      version: 1,
      root: {
        id: 'root',
        name: 'Aypona SSD',
        type: 'folder',
        created: t,
        modified: t,
        children: [
          mkFolder('Documents', t, [
            mkFile('Bienvenue.txt', t,
`Bienvenue sur SSD — Aypona OS

Vous voici dans votre disque local simulé.

Astuces :
• Double-clic pour ouvrir un fichier ou un dossier
• Clic droit pour le menu contextuel
• Glisser-déposer pour déplacer
• ⌘ N (ou Ctrl N) pour un nouveau fichier
• ⌘ ⇧ N pour un nouveau dossier
• Suppr pour supprimer
• Entrée ou F2 pour renommer

Bonne navigation.`,
              ['important']),
            mkFile('Notes.md', t, '# Mes notes\n\n- Idée 1\n- Idée 2\n', []),
          ]),
          mkFolder('Projets', t, [
            mkFolder('Paddock Club', t, [
              mkFile('readme.md', t, '# Paddock Club\nReact / Vite — membres Scuderia.', ['webapp', 'premium']),
            ]),
            mkFolder('Datamax', t, [
              mkFile('config.json', t, '{ "series": 8, "stack": "Netlify" }', ['webapp']),
            ]),
          ]),
          mkFolder('Téléchargements', t, []),
          mkFile('Aypona.txt', t, 'Scuderia El Talon Aypona — F3 → F2', ['important']),
        ],
      },
    };
  }
  function mkFolder(name, t, children) {
    return { id: uid(), name, type: 'folder', created: t, modified: t, children };
  }
  function mkFile(name, t, content, tags = []) {
    return {
      id: uid(),
      name,
      type: 'file',
      created: t,
      modified: t,
      content,
      tags,
      size: new Blob([content]).size,
    };
  }

  // tree walking
  function walk(node, fn, parent = null) {
    fn(node, parent);
    if (node.type === 'folder') {
      for (const c of node.children) walk(c, fn, node);
    }
  }
  function findById(id, node = state.fs.root) {
    if (node.id === id) return node;
    if (node.type !== 'folder') return null;
    for (const c of node.children) {
      const r = findById(id, c);
      if (r) return r;
    }
    return null;
  }
  function findParent(id, node = state.fs.root) {
    if (node.type !== 'folder') return null;
    for (const c of node.children) {
      if (c.id === id) return node;
      const r = findParent(id, c);
      if (r) return r;
    }
    return null;
  }
  function pathOf(id) {
    const trail = [];
    let cur = findById(id);
    while (cur) {
      trail.unshift(cur);
      const p = findParent(cur.id);
      cur = p;
    }
    return trail;
  }
  function isDescendant(ancestorId, nodeId) {
    if (ancestorId === nodeId) return true;
    const a = findById(ancestorId);
    if (!a || a.type !== 'folder') return false;
    let found = false;
    walk(a, n => { if (n.id === nodeId) found = true; });
    return found;
  }

  function ensureUniqueName(parent, name) {
    const existing = new Set(parent.children.map(c => c.name));
    if (!existing.has(name)) return name;
    const dot = name.lastIndexOf('.');
    const base = dot > 0 ? name.slice(0, dot) : name;
    const e = dot > 0 ? name.slice(dot) : '';
    let i = 2;
    while (existing.has(`${base} ${i}${e}`)) i++;
    return `${base} ${i}${e}`;
  }

  function fsCreateFolder(parentId, name = 'Sans titre') {
    const p = findById(parentId);
    if (!p || p.type !== 'folder') return null;
    const n = mkFolder(ensureUniqueName(p, name), now(), []);
    p.children.push(n);
    p.modified = n.created;
    saveFS();
    return n;
  }
  function fsCreateFile(parentId, name = 'Sans titre.txt', content = '') {
    const p = findById(parentId);
    if (!p || p.type !== 'folder') return null;
    const n = mkFile(ensureUniqueName(p, name), now(), content, []);
    p.children.push(n);
    p.modified = n.created;
    saveFS();
    return n;
  }
  function fsRename(id, newName) {
    if (!newName || !newName.trim()) return false;
    if (id === 'root') return false;
    const node = findById(id);
    const parent = findParent(id);
    if (!node || !parent) return false;
    const nn = newName.trim();
    if (parent.children.some(c => c !== node && c.name === nn)) {
      toast('Un élément porte déjà ce nom');
      return false;
    }
    node.name = nn;
    node.modified = now();
    parent.modified = node.modified;
    saveFS();
    return true;
  }
  function fsDelete(id) {
    if (id === 'root') return false;
    const parent = findParent(id);
    if (!parent) return false;
    parent.children = parent.children.filter(c => c.id !== id);
    parent.modified = now();
    saveFS();
    return true;
  }
  function fsMove(id, newParentId) {
    if (id === 'root') return false;
    if (id === newParentId) return false;
    if (isDescendant(id, newParentId)) return false; // can't move into own subtree
    const node = findById(id);
    const oldParent = findParent(id);
    const newParent = findById(newParentId);
    if (!node || !oldParent || !newParent || newParent.type !== 'folder') return false;
    if (oldParent.id === newParent.id) return false;
    if (newParent.children.some(c => c.name === node.name)) {
      node.name = ensureUniqueName(newParent, node.name);
    }
    oldParent.children = oldParent.children.filter(c => c.id !== id);
    newParent.children.push(node);
    oldParent.modified = newParent.modified = node.modified = now();
    saveFS();
    return true;
  }
  function fsWrite(id, content) {
    const node = findById(id);
    if (!node || node.type !== 'file') return false;
    node.content = content;
    node.size = new Blob([content]).size;
    node.modified = now();
    const p = findParent(id);
    if (p) p.modified = node.modified;
    saveFS();
    return true;
  }
  function fsToggleTag(id, tag) {
    const node = findById(id);
    if (!node) return false;
    if (!node.tags) node.tags = [];
    const i = node.tags.indexOf(tag);
    if (i >= 0) node.tags.splice(i, 1);
    else node.tags.push(tag);
    node.modified = now();
    saveFS();
    return true;
  }

  // search / aggregations
  function searchAll(query) {
    const q = query.toLowerCase().trim();
    if (!q) return [];
    const out = [];
    walk(state.fs.root, (n, parent) => {
      if (n.id === 'root') return;
      if (n.name.toLowerCase().includes(q)) {
        out.push({ node: n, parent });
      }
    });
    return out;
  }
  function recentFiles(limit = 30) {
    const out = [];
    walk(state.fs.root, (n, parent) => {
      if (n.id === 'root' || n.type !== 'file') return;
      out.push({ node: n, parent });
    });
    out.sort((a, b) => b.node.modified - a.node.modified);
    return out.slice(0, limit);
  }
  function taggedFiles(tag = null) {
    const out = [];
    walk(state.fs.root, (n, parent) => {
      if (n.id === 'root') return;
      if (!n.tags || !n.tags.length) return;
      if (tag && !n.tags.includes(tag)) return;
      out.push({ node: n, parent });
    });
    return out;
  }
  function totalUsedBytes() {
    let total = 0;
    walk(state.fs.root, n => { if (n.type === 'file') total += (n.size || 0); });
    return total;
  }

  // --------- ICONS --------------------------------------------
  function fileKind(name) {
    const e = ext(name);
    if (['md'].includes(e)) return 'md';
    if (['txt', ''].includes(e)) return 'txt';
    if (['json', 'js', 'ts', 'jsx', 'tsx', 'css', 'html', 'py', 'rb', 'go', 'rs', 'java', 'c', 'cpp', 'sh'].includes(e)) return 'code';
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(e)) return 'image';
    if (['mp4', 'mov', 'webm'].includes(e)) return 'video';
    if (['mp3', 'wav', 'ogg', 'flac'].includes(e)) return 'audio';
    if (['zip', 'tar', 'gz', '7z', 'rar'].includes(e)) return 'archive';
    if (['pdf'].includes(e)) return 'pdf';
    return 'txt';
  }

  function iconSVG(node, size = 56) {
    if (node.type === 'folder') return folderSVG(size);
    return fileSVGByKind(fileKind(node.name), node.name);
  }
  function folderSVG() {
    return `
      <svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="fg1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#5cb6ff"/>
            <stop offset="1" stop-color="#0a84ff"/>
          </linearGradient>
          <linearGradient id="fg2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#7cc6ff"/>
            <stop offset="1" stop-color="#3699f5"/>
          </linearGradient>
        </defs>
        <path d="M6 18 a4 4 0 0 1 4 -4 h14 l5 5 h25 a4 4 0 0 1 4 4 v3 H6 Z" fill="url(#fg1)"/>
        <path d="M6 22 h52 a4 4 0 0 1 4 4 v22 a4 4 0 0 1 -4 4 H6 a4 4 0 0 1 -4 -4 V26 a4 4 0 0 1 4 -4 Z" fill="url(#fg2)"/>
        <rect x="2" y="22" width="60" height="2" fill="rgba(255,255,255,0.55)"/>
      </svg>`;
  }
  function fileSVGByKind(kind, name) {
    const e = ext(name).toUpperCase().slice(0, 4) || '';
    const accents = {
      txt:    { tag: 'TXT', color: '#8e8e93' },
      md:     { tag: 'MD',  color: '#34c759' },
      code:   { tag: e || 'JS',   color: '#5e5ce6' },
      image:  { tag: 'IMG', color: '#ff9500' },
      video:  { tag: 'MP4', color: '#ff2d55' },
      audio:  { tag: 'MP3', color: '#af52de' },
      archive:{ tag: 'ZIP', color: '#ff9500' },
      pdf:    { tag: 'PDF', color: '#ff3b30' },
    };
    const a = accents[kind] || accents.txt;
    return `
      <svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="pg-${kind}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#ffffff"/>
            <stop offset="1" stop-color="#eef0f4"/>
          </linearGradient>
        </defs>
        <path d="M14 6 h26 l12 12 v36 a4 4 0 0 1 -4 4 H14 a4 4 0 0 1 -4 -4 V10 a4 4 0 0 1 4 -4 Z"
              fill="url(#pg-${kind})" stroke="rgba(0,0,0,0.12)" stroke-width="0.8"/>
        <path d="M40 6 v8 a4 4 0 0 0 4 4 h8" fill="rgba(0,0,0,0.08)"/>
        <rect x="14" y="36" width="22" height="14" rx="3" fill="${a.color}"/>
        <text x="25" y="46" text-anchor="middle" font-family="-apple-system, system-ui, sans-serif"
              font-size="7" font-weight="700" fill="white" letter-spacing="0.4">${a.tag}</text>
        <line x1="16" y1="24" x2="48" y2="24" stroke="rgba(0,0,0,0.12)" stroke-width="0.8"/>
        <line x1="16" y1="28" x2="46" y2="28" stroke="rgba(0,0,0,0.12)" stroke-width="0.8"/>
        <line x1="16" y1="32" x2="42" y2="32" stroke="rgba(0,0,0,0.12)" stroke-width="0.8"/>
      </svg>`;
  }
  function smallIconSVG(node) {
    if (node.type === 'folder') return folderSVG();
    return fileSVGByKind(fileKind(node.name), node.name);
  }

  // --------- RENDERING ----------------------------------------
  const els = {
    app: $('#app'),
    mount: $('#mount'),
    breadcrumb: $('#breadcrumb'),
    contentArea: $('#content-area'),
    contentTitle: $('#content-title'),
    contentMeta: $('#content-meta'),
    statusLeft: $('#status-left'),
    statusRight: $('#status-right'),
    storageMeta: $('#storage-meta'),
    storageFill: $('#storage-fill'),
    navBack: $('#nav-back'),
    navForward: $('#nav-forward'),
    btnNewFolder: $('#btn-new-folder'),
    btnNewFile: $('#btn-new-file'),
    search: $('#search'),
    sbFavorites: $('#sb-favorites'),
    sbTags: $('#sb-tags'),
    ctx: $('#ctx'),
    modal: $('#modal'),
    modalTitle: $('#modal-title'),
    modalText: $('#modal-text'),
    modalClose: $('#modal-close'),
    modalSave: $('#modal-save'),
    modalFoot: $('#modal-foot'),
    toast: $('#toast'),
    viewSegs: $$('.seg'),
  };

  function render() {
    renderBreadcrumb();
    renderContent();
    renderStorage();
    renderSidebarHighlights();
    renderNavButtons();
    renderViewToggle();
  }

  function renderBreadcrumb() {
    if (state.sidebarMode !== 'browse') {
      const labels = {
        recents: 'Récents',
        tagged:  'Étiquettes',
      };
      const label = labels[state.sidebarMode] || `Étiquette : ${state.sidebarMode.replace('tag:', '')}`;
      els.breadcrumb.innerHTML = `<span class="bc-item is-current">${escapeHTML(label)}</span>`;
      return;
    }
    const trail = pathOf(state.cwd);
    els.breadcrumb.innerHTML = trail.map((n, i) => {
      const isLast = i === trail.length - 1;
      return `<span class="bc-item ${isLast ? 'is-current' : ''}" data-id="${n.id}">${escapeHTML(n.name)}</span>`
           + (isLast ? '' : `<span class="bc-sep">›</span>`);
    }).join('');
    $$('.bc-item', els.breadcrumb).forEach(el => {
      const id = el.dataset.id;
      if (!id) return;
      el.addEventListener('click', () => navigateTo(id));
      // drop target
      el.addEventListener('dragover', e => {
        if (!dragData.id) return;
        e.preventDefault();
        el.classList.add('drop-target');
      });
      el.addEventListener('dragleave', () => el.classList.remove('drop-target'));
      el.addEventListener('drop', e => {
        e.preventDefault();
        el.classList.remove('drop-target');
        if (dragData.id) handleDropOn(id);
      });
    });
  }

  function renderContent() {
    let title = 'Aypona SSD';
    let items = [];

    if (state.search.trim()) {
      title = `Résultats : "${state.search.trim()}"`;
      items = searchAll(state.search).map(r => r.node);
    } else if (state.sidebarMode === 'recents') {
      title = 'Récents';
      items = recentFiles().map(r => r.node);
    } else if (state.sidebarMode === 'tagged') {
      title = 'Tous les éléments étiquetés';
      items = taggedFiles().map(r => r.node);
    } else if (state.sidebarMode.startsWith('tag:')) {
      const t = state.sidebarMode.slice(4);
      title = `Étiquette : ${t}`;
      items = taggedFiles(t).map(r => r.node);
    } else {
      const cwd = findById(state.cwd) || state.fs.root;
      title = cwd.name;
      items = [...cwd.children];
      // sort: folders first then files, alphabetical
      items.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
      });
    }

    els.contentTitle.textContent = title;
    const count = items.length;
    const meta = `${count} élément${count > 1 ? 's' : ''}`;
    els.contentMeta.textContent = meta;
    els.statusLeft.textContent = title;
    els.statusRight.textContent = state.selected.size
      ? `${state.selected.size} sélectionné${state.selected.size > 1 ? 's' : ''} · ${meta}`
      : meta;

    if (count === 0) {
      els.contentArea.innerHTML = emptyStateHTML();
      return;
    }

    if (state.view === 'grid') renderGrid(items);
    else renderList(items);
  }

  function emptyStateHTML() {
    return `
      <div class="empty">
        <div class="empty-glyph">
          <svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" width="72" height="72">
            <path d="M6 18 a4 4 0 0 1 4 -4 h14 l5 5 h25 a4 4 0 0 1 4 4 v25 a4 4 0 0 1 -4 4 H10 a4 4 0 0 1 -4 -4 Z"
                  fill="none" stroke="currentColor" stroke-width="1.5"/>
          </svg>
        </div>
        <div class="empty-title">Dossier vide</div>
        <div class="empty-sub">Clic droit pour créer un fichier ou un dossier</div>
      </div>`;
  }

  function renderGrid(items) {
    const html = items.map(n => {
      const selected = state.selected.has(n.id) ? 'is-selected' : '';
      const tags = (n.tags || []).slice(0, 3).map(t =>
        `<span class="item-tag" style="background:${TAGS[t]?.color || '#999'}"></span>`
      ).join('');
      return `
        <div class="item ${selected}" data-id="${n.id}" draggable="true">
          <div class="item-icon">${iconSVG(n)}</div>
          ${tags ? `<div class="item-tags">${tags}</div>` : ''}
          ${state.renamingId === n.id
            ? `<input class="item-name-input" value="${escapeHTML(n.name)}" />`
            : `<div class="item-name">${escapeHTML(n.name)}</div>`}
        </div>`;
    }).join('');
    els.contentArea.innerHTML = `<div class="grid-view">${html}</div>`;
    bindItems();
    if (state.renamingId) focusRenameInput();
  }

  function renderList(items) {
    const rows = items.map(n => {
      const selected = state.selected.has(n.id) ? 'is-selected' : '';
      const sizeStr = n.type === 'folder' ? '—' : fmtBytes(n.size || 0);
      const kind = n.type === 'folder' ? 'Dossier' : (fileKind(n.name) === 'md' ? 'Markdown' : 'Document');
      return `
        <div class="list-row ${selected}" data-id="${n.id}" draggable="true">
          <div class="list-name">
            <div class="list-name-icon">${smallIconSVG(n)}</div>
            ${state.renamingId === n.id
              ? `<input class="item-name-input" value="${escapeHTML(n.name)}" />`
              : `<span class="list-name-text">${escapeHTML(n.name)}</span>`}
          </div>
          <div class="list-meta">${fmtDate(n.modified)}</div>
          <div class="list-meta">${sizeStr}</div>
          <div class="list-meta">${kind}</div>
        </div>`;
    }).join('');
    els.contentArea.innerHTML = `
      <div class="list-view">
        <div class="list-head">
          <div>Nom</div><div>Modifié</div><div>Taille</div><div>Type</div>
        </div>
        ${rows}
      </div>`;
    bindItems();
    if (state.renamingId) focusRenameInput();
  }

  function focusRenameInput() {
    const input = $('.item-name-input', els.contentArea);
    if (!input) return;
    input.focus();
    const dot = input.value.lastIndexOf('.');
    if (dot > 0) input.setSelectionRange(0, dot);
    else input.select();
    const commit = () => {
      const id = state.renamingId;
      state.renamingId = null;
      if (id && input.value.trim() && input.value.trim() !== findById(id)?.name) {
        fsRename(id, input.value);
      }
      render();
    };
    input.addEventListener('blur', commit, { once: true });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
      else if (e.key === 'Escape') { state.renamingId = null; input.removeEventListener('blur', commit); render(); }
      e.stopPropagation();
    });
  }

  function renderStorage() {
    const used = totalUsedBytes();
    const pct = Math.max(0.5, (used / STORAGE_BYTES_TOTAL) * 100);
    els.storageMeta.textContent = `${fmtBytes(used)} / 256 Go`;
    els.storageFill.style.width = `${Math.min(100, pct)}%`;
  }

  function renderSidebarHighlights() {
    $$('.sb-item', els.sbFavorites).forEach(el => {
      el.classList.remove('is-active');
      const a = el.dataset.action;
      if (state.sidebarMode === 'browse' && a === 'goto-root' && state.cwd === 'root') el.classList.add('is-active');
      if (state.sidebarMode === 'recents' && a === 'recents') el.classList.add('is-active');
      if (state.sidebarMode === 'tagged'  && a === 'tagged')  el.classList.add('is-active');
    });
    $$('.sb-item', els.sbTags).forEach(el => {
      el.classList.remove('is-active');
      const t = el.dataset.tag;
      if (state.sidebarMode === `tag:${t}`) el.classList.add('is-active');
    });
  }

  function renderNavButtons() {
    els.navBack.disabled    = state.histIdx <= 0;
    els.navForward.disabled = state.histIdx >= state.history.length - 1;
  }

  function renderViewToggle() {
    els.viewSegs.forEach(b => b.classList.toggle('is-active', b.dataset.view === state.view));
  }

  function escapeHTML(s = '') {
    return s.replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  }

  // --------- NAVIGATION ---------------------------------------
  function navigateTo(id, { fromHistory = false } = {}) {
    state.search = '';
    els.search.value = '';
    state.sidebarMode = 'browse';
    state.cwd = id;
    state.selected.clear();
    if (!fromHistory) {
      state.history = state.history.slice(0, state.histIdx + 1);
      state.history.push(id);
      state.histIdx = state.history.length - 1;
    }
    render();
  }
  function goBack() {
    if (state.histIdx <= 0) return;
    state.histIdx--;
    state.cwd = state.history[state.histIdx];
    state.sidebarMode = 'browse';
    state.search = '';
    els.search.value = '';
    state.selected.clear();
    render();
  }
  function goForward() {
    if (state.histIdx >= state.history.length - 1) return;
    state.histIdx++;
    state.cwd = state.history[state.histIdx];
    state.sidebarMode = 'browse';
    state.search = '';
    els.search.value = '';
    state.selected.clear();
    render();
  }

  // --------- ITEM INTERACTION ---------------------------------
  function bindItems() {
    const items = $$('.item, .list-row', els.contentArea);
    items.forEach(el => {
      const id = el.dataset.id;
      // single click → select
      el.addEventListener('mousedown', e => {
        if (e.button === 2) return; // right click handled separately
        if (state.renamingId === id) return;
        if (e.metaKey || e.ctrlKey) {
          if (state.selected.has(id)) state.selected.delete(id);
          else state.selected.add(id);
        } else if (e.shiftKey && state.selected.size) {
          state.selected.add(id);
        } else {
          state.selected.clear();
          state.selected.add(id);
        }
        render();
      });
      // double click → open
      el.addEventListener('dblclick', e => {
        e.preventDefault();
        openNode(id);
      });
      // context menu
      el.addEventListener('contextmenu', e => {
        e.preventDefault();
        e.stopPropagation();
        if (!state.selected.has(id)) {
          state.selected.clear();
          state.selected.add(id);
          render();
        }
        showItemMenu(e.clientX, e.clientY, id);
      });
      // drag & drop
      el.addEventListener('dragstart', e => {
        if (state.renamingId === id) { e.preventDefault(); return; }
        dragData.id = id;
        el.classList.add('is-dragging');
        try { e.dataTransfer.setData('text/plain', id); } catch(_){}
        e.dataTransfer.effectAllowed = 'move';
      });
      el.addEventListener('dragend', () => {
        el.classList.remove('is-dragging');
        dragData.id = null;
        $$('.drop-target').forEach(x => x.classList.remove('drop-target'));
      });
      // drop on a folder item
      el.addEventListener('dragover', e => {
        if (!dragData.id) return;
        const node = findById(id);
        if (!node || node.type !== 'folder') return;
        if (dragData.id === id) return;
        if (isDescendant(dragData.id, id)) return;
        e.preventDefault();
        el.classList.add('drop-target');
      });
      el.addEventListener('dragleave', () => el.classList.remove('drop-target'));
      el.addEventListener('drop', e => {
        if (!dragData.id) return;
        const node = findById(id);
        if (!node || node.type !== 'folder') return;
        e.preventDefault();
        el.classList.remove('drop-target');
        handleDropOn(id);
      });
    });
  }

  const dragData = { id: null };

  function handleDropOn(targetId) {
    if (!dragData.id) return;
    const ok = fsMove(dragData.id, targetId);
    if (ok) {
      toast('Déplacé');
      render();
    }
  }

  function openNode(id) {
    const node = findById(id);
    if (!node) return;
    if (node.type === 'folder') {
      navigateTo(id);
    } else {
      openFile(node);
    }
  }

  // --------- MODAL (FILE VIEWER) ------------------------------
  let modalFileId = null;
  function openFile(node) {
    modalFileId = node.id;
    els.modalTitle.textContent = node.name;
    els.modalText.value = node.content || '';
    els.modalText.readOnly = false;
    els.modalFoot.textContent = `${fmtBytes(node.size || 0)}  ·  modifié ${fmtDate(node.modified)}`;
    els.modal.hidden = false;
    setTimeout(() => els.modalText.focus(), 30);
  }
  function closeModal() {
    els.modal.hidden = true;
    modalFileId = null;
  }
  function saveModal() {
    if (!modalFileId) return;
    fsWrite(modalFileId, els.modalText.value);
    const node = findById(modalFileId);
    if (node) els.modalFoot.textContent = `${fmtBytes(node.size || 0)}  ·  modifié ${fmtDate(node.modified)}`;
    toast('Enregistré');
    render();
  }

  // --------- CONTEXT MENU -------------------------------------
  function buildMenu(items, x, y) {
    const html = items.map(it => {
      if (it.sep) return `<div class="ctx-sep"></div>`;
      if (it.title) return `<div class="ctx-sub-title">${escapeHTML(it.title)}</div>`;
      if (it.tags) {
        return `<div class="ctx-tags">${
          Object.entries(TAGS).map(([key, t]) =>
            `<span class="ctx-tag ${it.tags.includes(key) ? 'is-on' : ''}" data-tag="${key}" style="background:${t.color}" title="${t.label}"></span>`
          ).join('')
        }</div>`;
      }
      return `<div class="ctx-item ${it.danger ? 'is-danger' : ''} ${it.disabled ? 'is-disabled' : ''}" data-key="${it.key}">
                <span>${escapeHTML(it.label)}</span>
                ${it.shortcut ? `<span class="ctx-shortcut">${it.shortcut}</span>` : ''}
              </div>`;
    }).join('');
    els.ctx.innerHTML = html;
    els.ctx.hidden = false;

    // position with edge avoidance
    els.ctx.style.left = '0px';
    els.ctx.style.top = '0px';
    const rect = els.ctx.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    const left = Math.min(x, vw - rect.width - 8);
    const top  = Math.min(y, vh - rect.height - 8);
    els.ctx.style.left = `${left}px`;
    els.ctx.style.top  = `${top}px`;

    return els.ctx;
  }

  function hideMenu() {
    els.ctx.hidden = true;
    els.ctx.innerHTML = '';
  }

  function showItemMenu(x, y, id) {
    const node = findById(id);
    if (!node) return;
    const isFolder = node.type === 'folder';
    const items = [
      { key: 'open',    label: isFolder ? 'Ouvrir' : 'Ouvrir',     shortcut: '↵' },
      { sep: true },
      { key: 'rename',  label: 'Renommer', shortcut: 'F2', disabled: id === 'root' },
      { key: 'duplicate', label: 'Dupliquer', shortcut: '⌘D', disabled: id === 'root' },
      { sep: true },
      ...(node.type === 'file' ? [{ title: 'Étiquettes' }, { tags: node.tags || [] }, { sep: true }] : []),
      { key: 'info',    label: 'Lire les informations' },
      { sep: true },
      { key: 'delete',  label: 'Mettre à la corbeille', shortcut: '⌫', danger: true, disabled: id === 'root' },
    ];
    const menu = buildMenu(items, x, y);

    menu.querySelectorAll('.ctx-item').forEach(el => {
      el.addEventListener('click', () => {
        const k = el.dataset.key;
        hideMenu();
        handleMenu(k, id);
      });
    });
    menu.querySelectorAll('.ctx-tag').forEach(el => {
      el.addEventListener('click', e => {
        e.stopPropagation();
        const tag = el.dataset.tag;
        fsToggleTag(id, tag);
        el.classList.toggle('is-on');
        render();
      });
    });
  }

  function showEmptyMenu(x, y) {
    if (state.sidebarMode !== 'browse') return; // no menu in virtual views
    const items = [
      { key: 'new-folder', label: 'Nouveau dossier', shortcut: '⌘⇧N' },
      { key: 'new-file',   label: 'Nouveau fichier', shortcut: '⌘N' },
      { sep: true },
      { key: 'paste',      label: 'Coller', disabled: !clipboard.id },
      { sep: true },
      { key: 'sort',       label: 'Trier par nom' },
    ];
    const menu = buildMenu(items, x, y);
    menu.querySelectorAll('.ctx-item').forEach(el => {
      el.addEventListener('click', () => {
        const k = el.dataset.key;
        hideMenu();
        handleEmptyMenu(k);
      });
    });
  }

  const clipboard = { id: null, mode: null };

  function handleMenu(key, id) {
    const node = findById(id);
    if (!node) return;
    switch (key) {
      case 'open':   openNode(id); break;
      case 'rename': state.renamingId = id; render(); break;
      case 'duplicate': {
        const parent = findParent(id);
        if (!parent) return;
        const copy = JSON.parse(JSON.stringify(node));
        // re-id recursively
        walk(copy, n => { n.id = uid(); n.modified = now(); });
        copy.name = ensureUniqueName(parent, node.name + ' (copie)');
        parent.children.push(copy);
        parent.modified = now();
        saveFS();
        render();
        toast('Dupliqué');
        break;
      }
      case 'info': openInfo(node); break;
      case 'delete': {
        const ok = window.confirm(`Supprimer « ${node.name} » ?\nCette action ne peut pas être annulée.`);
        if (ok) {
          fsDelete(id);
          state.selected.delete(id);
          render();
          toast('Supprimé');
        }
        break;
      }
    }
  }

  function handleEmptyMenu(key) {
    switch (key) {
      case 'new-folder': createNewFolderHere(); break;
      case 'new-file':   createNewFileHere(); break;
      case 'paste':      /* future */ break;
      case 'sort':       render(); break;
    }
  }

  function openInfo(node) {
    const path = pathOf(node.id).map(n => n.name).join(' / ');
    const tags = (node.tags && node.tags.length) ? node.tags.join(', ') : '—';
    const txt =
`${node.name}
${'─'.repeat(Math.min(40, node.name.length + 4))}

Type     : ${node.type === 'folder' ? 'Dossier' : 'Fichier ' + ext(node.name).toUpperCase()}
Taille   : ${node.type === 'folder' ? '—' : fmtBytes(node.size || 0)}
Créé     : ${fmtDate(node.created)}
Modifié  : ${fmtDate(node.modified)}
Étiquettes: ${tags}
Chemin   : ${path}`;
    modalFileId = null;
    els.modalTitle.textContent = 'Informations';
    els.modalText.value = txt;
    els.modalText.readOnly = true;
    els.modalFoot.textContent = '';
    els.modal.hidden = false;
  }

  // --------- ACTIONS ------------------------------------------
  function createNewFolderHere() {
    if (state.sidebarMode !== 'browse') {
      navigateTo('root');
    }
    const node = fsCreateFolder(state.cwd, 'Nouveau dossier');
    if (node) {
      state.selected.clear();
      state.selected.add(node.id);
      state.renamingId = node.id;
      render();
    }
  }
  function createNewFileHere() {
    if (state.sidebarMode !== 'browse') {
      navigateTo('root');
    }
    const node = fsCreateFile(state.cwd, 'Sans titre.txt', '');
    if (node) {
      state.selected.clear();
      state.selected.add(node.id);
      state.renamingId = node.id;
      render();
    }
  }
  function deleteSelection() {
    if (!state.selected.size) return;
    const ids = [...state.selected];
    const ok = window.confirm(ids.length === 1
      ? `Supprimer « ${findById(ids[0])?.name} » ?`
      : `Supprimer ${ids.length} éléments ?`);
    if (!ok) return;
    ids.forEach(id => fsDelete(id));
    state.selected.clear();
    render();
    toast(ids.length === 1 ? 'Supprimé' : `${ids.length} éléments supprimés`);
  }
  function renameSelection() {
    if (state.selected.size !== 1) return;
    const id = [...state.selected][0];
    if (id === 'root') return;
    state.renamingId = id;
    render();
  }

  // --------- TOAST --------------------------------------------
  let toastTimer = null;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    els.toast.style.animation = 'none';
    void els.toast.offsetWidth;
    els.toast.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { els.toast.hidden = true; }, 2000);
  }

  // --------- EVENTS / WIRING ----------------------------------
  function wire() {
    // top bar
    els.navBack.addEventListener('click', goBack);
    els.navForward.addEventListener('click', goForward);
    els.btnNewFolder.addEventListener('click', createNewFolderHere);
    els.btnNewFile.addEventListener('click', createNewFileHere);

    els.viewSegs.forEach(b => b.addEventListener('click', () => {
      state.view = b.dataset.view;
      saveView(state.view);
      render();
    }));

    els.search.addEventListener('input', e => {
      state.search = e.target.value;
      render();
    });
    els.search.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.target.value = ''; state.search = ''; render(); }
    });

    // sidebar
    $$('.sb-item', els.sbFavorites).forEach(el => {
      el.addEventListener('click', () => {
        const a = el.dataset.action;
        if (a === 'goto-root')  navigateTo('root');
        else if (a === 'recents') { state.sidebarMode = 'recents'; state.search = ''; els.search.value = ''; state.selected.clear(); render(); }
        else if (a === 'tagged')  { state.sidebarMode = 'tagged';  state.search = ''; els.search.value = ''; state.selected.clear(); render(); }
      });
      // sidebar drop target → root
      const a = el.dataset.action;
      if (a === 'goto-root') {
        el.addEventListener('dragover', e => { if (dragData.id) { e.preventDefault(); el.classList.add('drop-target'); } });
        el.addEventListener('dragleave', () => el.classList.remove('drop-target'));
        el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('drop-target'); if (dragData.id) handleDropOn('root'); });
      }
    });
    $$('.sb-item', els.sbTags).forEach(el => {
      el.addEventListener('click', () => {
        const t = el.dataset.tag;
        state.sidebarMode = `tag:${t}`;
        state.search = ''; els.search.value = ''; state.selected.clear();
        render();
      });
    });

    // content area: empty area click & contextmenu
    els.contentArea.addEventListener('mousedown', e => {
      if (e.target.closest('.item') || e.target.closest('.list-row')) return;
      if (state.selected.size) { state.selected.clear(); render(); }
    });
    els.contentArea.addEventListener('contextmenu', e => {
      if (e.target.closest('.item') || e.target.closest('.list-row')) return;
      e.preventDefault();
      showEmptyMenu(e.clientX, e.clientY);
    });
    // drop in empty area → move to current folder
    els.contentArea.addEventListener('dragover', e => {
      if (!dragData.id) return;
      if (state.sidebarMode !== 'browse') return;
      if (e.target.closest('.item') || e.target.closest('.list-row')) return;
      e.preventDefault();
    });
    els.contentArea.addEventListener('drop', e => {
      if (!dragData.id) return;
      if (state.sidebarMode !== 'browse') return;
      if (e.target.closest('.item') || e.target.closest('.list-row')) return;
      e.preventDefault();
      handleDropOn(state.cwd);
    });

    // global hide menu
    document.addEventListener('mousedown', e => {
      if (!els.ctx.hidden && !els.ctx.contains(e.target)) hideMenu();
    });
    document.addEventListener('scroll', () => hideMenu(), true);
    window.addEventListener('blur', hideMenu);
    window.addEventListener('resize', hideMenu);

    // modal
    els.modalClose.addEventListener('click', closeModal);
    els.modalSave.addEventListener('click', saveModal);
    els.modal.addEventListener('click', e => { if (e.target === els.modal) closeModal(); });

    // keyboard
    document.addEventListener('keydown', e => {
      // close modal first
      if (!els.modal.hidden) {
        if (e.key === 'Escape') { closeModal(); return; }
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
          e.preventDefault(); saveModal(); return;
        }
        return; // let typing pass
      }
      // typing in inputs → ignore
      const tag = (e.target.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape' && e.target.id === 'search') { e.target.value = ''; state.search = ''; render(); }
        return;
      }
      if (state.renamingId) return;

      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault(); createNewFolderHere();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault(); createNewFileHere();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault(); els.search.focus();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        const cwd = findById(state.cwd);
        if (cwd?.type === 'folder') {
          state.selected = new Set(cwd.children.map(c => c.id));
          render();
        }
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        deleteSelection();
      } else if (e.key === 'Enter') {
        if (state.selected.size === 1) {
          e.preventDefault();
          openNode([...state.selected][0]);
        }
      } else if (e.key === 'F2') {
        e.preventDefault();
        renameSelection();
      } else if (e.key === 'Escape') {
        if (state.selected.size) { state.selected.clear(); render(); }
      } else if (e.key === 'ArrowLeft' && (e.metaKey || e.altKey)) {
        e.preventDefault(); goBack();
      } else if (e.key === 'ArrowRight' && (e.metaKey || e.altKey)) {
        e.preventDefault(); goForward();
      }
    });
  }

  // --------- BOOT ---------------------------------------------
  function boot() {
    state.fs = loadFS() || makeRoot();
    state.view = loadView();
    if (!findById(state.cwd)) state.cwd = 'root';
    state.history = ['root'];
    state.histIdx = 0;
    saveFS();

    wire();
    render();

    // reveal app after mount animation finishes
    setTimeout(() => {
      els.app.hidden = false;
      els.mount.style.pointerEvents = 'none';
    }, 1500);
    setTimeout(() => {
      els.mount.remove();
    }, 2200);

    // a tiny welcome toast
    setTimeout(() => toast('Volume « Aypona SSD » monté'), 2200);
  }

  // start
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
