/* =========================================================
   POKAYDEX — app.js
   Logique frontend :
   - Soumission formulaire → fetch /api/groq-pokedex
   - Affichage typewriter d'une fiche Pokémon
   - Mode REGISTRE : sauvegarde localStorage des scans réussis,
     liste consultable et restauration au clic.
   ========================================================= */

(() => {
  'use strict';

  // ---------- Constantes ----------
  const TYPE_SPEED_MS  = 14;                  // Vitesse typewriter (ms / char)
  const STORAGE_KEY    = 'pokaydex:registry'; // Clé localStorage
  const STORAGE_VER    = 1;                   // Version du schéma (pour migrations futures)

  // ---------- Références DOM ----------
  const form              = document.getElementById('inputForm');
  const input             = document.getElementById('pokemonInput');
  const analyzeBtn        = document.getElementById('analyzeBtn');
  const screenContent     = document.getElementById('screenContent');
  const bigLed            = document.getElementById('bigLed');
  const pokeIdEl          = document.getElementById('pokeId');
  const registryBtn       = document.getElementById('registryBtn');
  const registryCountEl   = document.getElementById('registryCount');
  const registryClearBtn  = document.getElementById('registryClearBtn');

  // ---------- État ----------
  let currentTypewriter = null;   // handle annulable
  let viewMode          = 'scan'; // 'scan' | 'registry'
  let registry          = {};     // chargé depuis localStorage : { "025": {...}, ... }

  // ---------- Soumission du formulaire ----------
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const query = input.value.trim();
    if (!query) return;

    // Si on est en vue registre, on revient en mode scan
    if (viewMode === 'registry') setViewMode('scan');

    setLoading(true);
    clearScreen();
    printSystemLine(`> ANALYSE EN COURS : "${query.toUpperCase()}"`);
    printSystemLine('> CONNEXION AU RÉSEAU GROQ...');

    try {
      const data = await fetchPokedex(query);
      // Annule toute saisie typewriter résiduelle
      if (currentTypewriter) currentTypewriter.cancel();

      // Affiche le résultat structuré
      await renderPokemon(data);

      // ↓↓↓ Sauvegarde automatique si Pokémon identifié ↓↓↓
      saveToRegistry(data);

    } catch (err) {
      console.error('[Pokaydex] Erreur :', err);
      showError(err.message || 'Erreur inconnue.');
    } finally {
      setLoading(false);
    }
  });

  // ---------- Appel à la Netlify Function ----------
  async function fetchPokedex(query) {
    const res = await fetch('/os/apps/pokaydex/api/groq-pokedex', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query })
    });

    if (!res.ok) {
      // Tente de lire un message d'erreur structuré
      let errMsg = `HTTP ${res.status}`;
      try {
        const errBody = await res.json();
        if (errBody && errBody.error) errMsg = errBody.error;
      } catch { /* on garde le message HTTP */ }
      throw new Error(errMsg);
    }

    return res.json();
  }

  // ---------- Rendu structuré du résultat ----------
  async function renderPokemon(data) {
    clearScreen();

    // Met à jour le mini-écran ID
    pokeIdEl.textContent = data.numero ? `#${String(data.numero).padStart(3, '0')}` : '#???';

    // Construit chaque champ et le tape progressivement
    const fields = [
      { label: 'NOM',          value: data.nom         || '—' },
      { label: 'N°',           value: data.numero ? `#${String(data.numero).padStart(3, '0')}` : '—' },
      { label: 'TYPE',         value: Array.isArray(data.type) ? data.type.join(' / ') : (data.type || '—') },
      { label: 'CAPACITÉS',    value: data.capacites    || data.description || '—' },
      { label: 'ÉVOLUTION',    value: data.evolution    || '—' },
      { label: 'ANECDOTE',     value: data.anecdote     || '—' }
    ];

    for (const f of fields) {
      const line = document.createElement('div');
      line.className = 'poke-field';
      const label = document.createElement('strong');
      label.textContent = f.label;
      const valueSpan = document.createElement('span');
      valueSpan.className = 'poke-value';
      line.appendChild(label);
      line.appendChild(valueSpan);
      screenContent.appendChild(line);

      // Effet machine à écrire sur la valeur
      await typeInto(valueSpan, f.value);
      // Auto-scroll bas de l'écran
      scrollScreenToBottom();
    }

    // Curseur clignotant final
    const cursor = document.createElement('span');
    cursor.className = 'typewriter-cursor';
    screenContent.appendChild(cursor);
  }

  // ---------- Affichage d'une erreur ----------
  function showError(message) {
    clearScreen();
    pokeIdEl.textContent = '#ERR';
    const errBox = document.createElement('div');
    errBox.className = 'screen-error';
    errBox.innerHTML = `
      &gt; ERREUR SYSTÈME<br/>
      &gt; ${escapeHtml(message)}<br/>
      &gt; VEUILLEZ RÉESSAYER.
    `;
    screenContent.appendChild(errBox);
  }

  // ---------- Effet machine à écrire ----------
  // Retourne une promesse résolue quand le texte est entièrement tapé.
  // Stocke un handle annulable dans `currentTypewriter`.
  function typeInto(targetEl, text) {
    return new Promise((resolve) => {
      const chars = String(text).split('');
      let i = 0;
      let cancelled = false;

      const tick = () => {
        if (cancelled) return resolve();
        if (i >= chars.length) return resolve();
        targetEl.textContent += chars[i++];
        // Léger jitter pour casser la régularité = plus organique
        const jitter = (Math.random() * 8) - 4;
        setTimeout(tick, TYPE_SPEED_MS + jitter);
      };

      currentTypewriter = {
        cancel: () => { cancelled = true; }
      };

      tick();
    });
  }

  // ---------- Utilitaires UI ----------
  function setLoading(isLoading) {
    analyzeBtn.disabled = isLoading;
    analyzeBtn.classList.toggle('loading', isLoading);
    bigLed.classList.toggle('loading', isLoading);
  }

  function clearScreen() {
    screenContent.innerHTML = '';
  }

  function printSystemLine(text) {
    const p = document.createElement('p');
    p.className = 'boot-line';
    p.textContent = text;
    screenContent.appendChild(p);
    scrollScreenToBottom();
  }

  function scrollScreenToBottom() {
    const screen = screenContent.parentElement; // .screen
    screen.scrollTop = screen.scrollHeight;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ===========================================================
  // MODULE REGISTRE — localStorage
  // ===========================================================

  /**
   * Charge le registre depuis localStorage (avec validation
   * minimale du schéma). Met à jour le compteur.
   */
  function loadRegistry() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) { registry = {}; return; }
      const parsed = JSON.parse(raw);
      // Sanity check : on attend { version, entries }
      if (parsed && parsed.version === STORAGE_VER && parsed.entries && typeof parsed.entries === 'object') {
        registry = parsed.entries;
      } else {
        registry = {};
      }
    } catch (err) {
      console.warn('[Pokaydex] Registre illisible, reset.', err);
      registry = {};
    }
    updateRegistryCount();
  }

  /**
   * Sauvegarde une fiche dans le registre — seulement si elle
   * correspond à un Pokémon identifié (numero > 0, pas "INCONNU").
   * Indexée par numero pour dédupliquer.
   */
  function saveToRegistry(data) {
    if (!data || !data.numero || data.numero <= 0) return;
    if ((data.nom || '').toUpperCase() === 'INCONNU') return;

    const key = String(data.numero).padStart(3, '0');
    const isNew = !registry[key];

    registry[key] = {
      ...data,
      scannedAt: Date.now(),
      fresh: isNew   // marqueur pour l'effet "flash" à la prochaine ouverture
    };

    persistRegistry();
    updateRegistryCount(isNew);
  }

  /**
   * Persiste le registre dans localStorage. Gère le QuotaExceededError
   * proprement (rare mais possible si l'utilisateur scanne 1000+ entrées).
   */
  function persistRegistry() {
    try {
      const payload = JSON.stringify({ version: STORAGE_VER, entries: registry });
      localStorage.setItem(STORAGE_KEY, payload);
    } catch (err) {
      console.error('[Pokaydex] Impossible de sauvegarder le registre :', err);
      // Pas bloquant — on continue, mais on prévient via la console.
    }
  }

  /**
   * Met à jour le compteur dans le bouton REGISTRE.
   * Si `pulse` est true, ajoute une petite anim au compteur.
   */
  function updateRegistryCount(pulse = false) {
    const count = Object.keys(registry).length;
    registryCountEl.textContent = String(count).padStart(3, '0');
    if (pulse) {
      registryCountEl.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }],
        { duration: 320, easing: 'ease-out' }
      );
    }
  }

  /**
   * Bascule entre vue scan et vue registre.
   */
  function setViewMode(mode) {
    viewMode = mode;
    const isRegistry = mode === 'registry';
    registryBtn.setAttribute('aria-pressed', String(isRegistry));
    registryBtn.querySelector('.reg-label').textContent = isRegistry ? 'RETOUR' : 'REGISTRE';
    registryClearBtn.hidden = !isRegistry;

    if (isRegistry) {
      renderRegistryList();
    } else {
      // En revenant au mode scan, on remet un écran d'accueil neutre
      clearScreen();
      printSystemLine('> POKAYDEX v1.0');
      printSystemLine('> SYSTÈME OPÉRATIONNEL');
      printSystemLine('> ENTREZ UN NOM OU UNE DESCRIPTION');
      const cursor = document.createElement('p');
      cursor.className = 'boot-line blink';
      cursor.textContent = '> _';
      screenContent.appendChild(cursor);
      pokeIdEl.textContent = '#???';
    }
  }

  /**
   * Affiche la liste des Pokémon scannés dans l'écran LCD.
   * Triés par numéro de Pokédex.
   */
  function renderRegistryList() {
    clearScreen();
    if (currentTypewriter) currentTypewriter.cancel();

    const keys = Object.keys(registry).sort(); // tri lexicographique = tri numérique grâce au padStart(3)
    pokeIdEl.textContent = `${String(keys.length).padStart(3, '0')}/∞`;

    // En-tête
    const header = document.createElement('div');
    header.className = 'registry-header';
    header.innerHTML = `
      <span>REGISTRE</span>
      <span class="meta">${keys.length} ${keys.length > 1 ? 'spécimens' : 'spécimen'}</span>
    `;
    screenContent.appendChild(header);

    if (keys.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'registry-empty';
      empty.innerHTML = `
        &gt; AUCUNE DONNÉE ARCHIVÉE.<br/>
        &gt; LANCEZ UNE ANALYSE POUR<br/>
        &nbsp;&nbsp;ENRICHIR LE REGISTRE.
      `;
      screenContent.appendChild(empty);
      return;
    }

    // Liste cliquable
    const list = document.createElement('div');
    list.className = 'registry-list';
    screenContent.appendChild(list);

    keys.forEach((key) => {
      const entry = registry[key];
      const item = document.createElement('div');
      item.className = 'registry-item' + (entry.fresh ? ' fresh' : '');
      item.setAttribute('role', 'button');
      item.setAttribute('tabindex', '0');
      item.dataset.key = key;

      const typeStr = Array.isArray(entry.type) ? entry.type.join(' / ') : (entry.type || '???');

      item.innerHTML = `
        <span class="registry-item-num">#${key}</span>
        <span class="registry-item-name">${escapeHtml(entry.nom || '???')}</span>
        <span class="registry-item-type">${escapeHtml(typeStr)}</span>
      `;

      // Restauration au clic
      item.addEventListener('click', () => restoreFromRegistry(key));
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          restoreFromRegistry(key);
        }
      });

      list.appendChild(item);

      // Le flag fresh n'est utile qu'une fois
      if (entry.fresh) {
        delete entry.fresh;
      }
    });

    // On persiste pour effacer les flags fresh consommés
    persistRegistry();
  }

  /**
   * Restaure une fiche depuis le registre : repasse en mode scan
   * et rejoue le typewriter avec les données stockées.
   */
  async function restoreFromRegistry(key) {
    const entry = registry[key];
    if (!entry) return;

    setViewMode('scan');
    setLoading(false);

    // Réutilise le même renderer que pour un scan live
    if (currentTypewriter) currentTypewriter.cancel();
    await renderPokemon(entry);

    // Affiche subtilement que ça vient du cache
    const tag = document.createElement('p');
    tag.className = 'boot-line';
    tag.style.opacity = '0.65';
    tag.style.marginTop = '8px';
    tag.textContent = `> SOURCE : ARCHIVES LOCALES`;
    screenContent.appendChild(tag);
    scrollScreenToBottom();
  }

  // ---------- Listeners des boutons registre ----------
  registryBtn.addEventListener('click', () => {
    setViewMode(viewMode === 'registry' ? 'scan' : 'registry');
  });

  registryClearBtn.addEventListener('click', () => {
    const count = Object.keys(registry).length;
    if (count === 0) return;
    const ok = confirm(`Effacer définitivement les ${count} spécimen(s) du registre ?`);
    if (!ok) return;
    registry = {};
    persistRegistry();
    updateRegistryCount();
    renderRegistryList(); // re-render la vue (état vide)
  });

  // Charge le registre au démarrage
  loadRegistry();


  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.shiftKey && !input.value) {
      input.value = 'Pikachu';
    }
  });

})();
