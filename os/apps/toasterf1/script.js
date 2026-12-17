/* ============================================================
   F1 TOASTER — Application logic
   - Chargement des données depuis teams.json
   - Rendu de la grille bento
   - Overlay détail (ouverture / fermeture iOS-like)
   - Filtres par état
   ============================================================ */

(() => {
  'use strict';

  // --- Refs DOM ---
  const grid        = document.getElementById('grid');
  const overlay     = document.getElementById('overlay');
  const overlayCard = document.getElementById('overlay-card');
  const oTitle      = document.getElementById('overlay-title');
  const oReason     = document.getElementById('overlay-reason');
  const oDate       = document.getElementById('overlay-date');
  const oPill       = document.getElementById('overlay-pill');
  const oPillIcon   = document.getElementById('overlay-pill-icon');
  const oPillText   = document.getElementById('overlay-pill-text');
  const oGlow       = document.getElementById('overlay-glow');
  const emptyState  = document.getElementById('empty-state');
  const filters     = document.querySelectorAll('.filter-chip');
  const cAll        = document.getElementById('count-all');
  const cTension    = document.getElementById('count-tension');
  const cCalm       = document.getElementById('count-calm');

  // --- État global ---
  let teams = [];
  let currentFilter = 'all';

  // ============================================================
  // Utilitaires
  // ============================================================

  /** Formate une date ISO "2026-04-29" → "29 avril 2026" */
  const formatDate = (iso) => {
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      return d.toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  /** Génère un acronyme à partir d'un nom d'écurie (ex: "Red Bull Racing" → "RB") */
  const initials = (name) => {
    const stop = new Set(['de', 'la', 'le', 'du', 'f1', 'racing', 'team', 'amg']);
    const parts = name
      .split(/[\s-]+/)
      .map((w) => w.replace(/[^A-Za-zÀ-ÿ]/g, ''))
      .filter((w) => w && !stop.has(w.toLowerCase()));
    if (!parts.length) return name.slice(0, 2).toUpperCase();
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  };

  /** Étiquette lisible pour un statut */
  const statusLabel = (status) =>
    status === 'tension' ? 'Sous tension' : 'Sur un nuage';

  /** Icône emoji d'un statut */
  const statusIcon = (status) => (status === 'tension' ? '🔥' : '☁️');

  // ============================================================
  // Rendu
  // ============================================================

  /** Construit l'élément DOM d'une carte écurie */
  const renderCard = (team, index) => {
    const card = document.createElement('button');
    card.className = `team-card is-${team.status === 'tension' ? 'tension' : 'calm'} size-${team.size || 'medium'}`;
    card.style.setProperty('--logo-color', team.color || '#444');
    card.style.animationDelay = `${Math.min(index * 60, 600)}ms`;
    card.setAttribute('aria-label', `${team.name}, ${statusLabel(team.status)}`);
    card.dataset.status = team.status;

    card.innerHTML = `
      <div class="card-top">
        <div class="card-logo" aria-hidden="true">${initials(team.shortName || team.name)}</div>
        <div class="status-icon" aria-hidden="true">${statusIcon(team.status)}</div>
      </div>
      <div class="card-bottom">
        <div>
          <div class="card-name">${team.shortName || team.name}</div>
          <div class="card-status-label">${statusLabel(team.status)}</div>
        </div>
        <div class="card-arrow" aria-hidden="true">↗</div>
      </div>
    `;

    // Interaction : suit la souris pour le gradient lumineux
    card.addEventListener('mousemove', (e) => {
      const r = card.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 100;
      const y = ((e.clientY - r.top)  / r.height) * 100;
      card.style.setProperty('--mx', `${x}%`);
      card.style.setProperty('--my', `${y}%`);
    });

    // Ouverture overlay
    card.addEventListener('click', () => openOverlay(team));

    return card;
  };

  /** Affiche les cartes selon le filtre courant */
  const renderGrid = () => {
    grid.innerHTML = '';
    const visible = teams.filter(
      (t) => currentFilter === 'all' || t.status === currentFilter,
    );

    if (visible.length === 0) {
      emptyState.hidden = false;
      return;
    }
    emptyState.hidden = true;

    const frag = document.createDocumentFragment();
    visible.forEach((team, i) => frag.appendChild(renderCard(team, i)));
    grid.appendChild(frag);
  };

  /** Met à jour les compteurs sur les chips de filtre */
  const updateCounts = () => {
    const tension = teams.filter((t) => t.status === 'tension').length;
    const calm    = teams.filter((t) => t.status === 'calm').length;
    cAll.textContent     = teams.length;
    cTension.textContent = tension;
    cCalm.textContent    = calm;
  };

  // ============================================================
  // Overlay
  // ============================================================

  const openOverlay = (team) => {
    oTitle.textContent  = team.name;
    oReason.textContent = team.reason || '—';
    oDate.textContent   = formatDate(team.lastUpdate);

    // Pilule statut
    oPillIcon.textContent = statusIcon(team.status);
    oPillText.textContent = statusLabel(team.status);
    oPill.style.borderColor =
      team.status === 'tension'
        ? 'rgba(255, 90, 50, 0.45)'
        : 'rgba(140, 200, 255, 0.45)';

    // Glow d'ambiance (couleur d'accent du statut)
    oGlow.style.background =
      team.status === 'tension'
        ? 'radial-gradient(circle, rgba(255, 80, 40, 0.55), transparent 70%)'
        : 'radial-gradient(circle, rgba(110, 195, 255, 0.45), transparent 70%)';

    overlay.hidden = false;
    overlay.classList.remove('is-closing');
    document.body.style.overflow = 'hidden';

    // Focus pour accessibilité
    requestAnimationFrame(() => {
      overlayCard.querySelector('.overlay-close')?.focus();
    });
  };

  const closeOverlay = () => {
    if (overlay.hidden) return;
    overlay.classList.add('is-closing');
    document.body.style.overflow = '';
    setTimeout(() => {
      overlay.hidden = true;
      overlay.classList.remove('is-closing');
    }, 300);
  };

  // Fermetures
  overlay.addEventListener('click', (e) => {
    if (e.target.dataset.close !== undefined) closeOverlay();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !overlay.hidden) closeOverlay();
  });

  // ============================================================
  // Filtres
  // ============================================================
  filters.forEach((chip) => {
    chip.addEventListener('click', () => {
      filters.forEach((c) => c.classList.remove('is-active'));
      chip.classList.add('is-active');
      currentFilter = chip.dataset.filter;
      renderGrid();
    });
  });

  // ============================================================
  // Initialisation
  // ============================================================
  const init = async () => {
    try {
      // Cache-bust pour les mises à jour fréquentes du JSON
      const res = await fetch(`teams.json?v=${Date.now()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      teams = await res.json();

      if (!Array.isArray(teams)) throw new Error('Format invalide');

      updateCounts();
      renderGrid();
    } catch (err) {
      console.error('[F1 Toaster] Échec du chargement des écuries :', err);
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          Impossible de charger les données des écuries.<br>
          Vérifie que <code>teams.json</code> est bien présent.
        </div>
      `;
    }
  };

  init();
})();
