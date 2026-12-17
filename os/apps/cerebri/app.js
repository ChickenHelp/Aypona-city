/* =============================================================
   CEREBRO // app.js
   Frontend logic — Netlify fn + typewriter + easter eggs
   ============================================================= */

(() => {
  'use strict';

  // ---------- DOM ----------
  const $log         = document.getElementById('log');
  const $form        = document.getElementById('promptForm');
  const $input       = document.getElementById('promptInput');
  const $btn         = document.getElementById('promptBtn');
  const $charCounter = document.getElementById('charCounter');
  const $sessionId   = document.getElementById('sessionId');
  const $title       = document.querySelector('.brand__title');
  const $subtitle    = document.querySelector('.brand__subtitle');
  const $soundInd    = document.getElementById('soundIndicator');

  // ---------- ÉTAT ----------
  const SESSION = generateSessionId();
  const startedAt = Date.now();
  const history = [];
  let busy = false;
  let magnetoMode = false;

  $sessionId.textContent = SESSION;

  // ---------- DICTIONNAIRES ----------
  const LOADING_LINES = [
    "Recherche d'empreinte génétique en cours",
    "Triangulation des signatures psioniques",
    "Balayage de l'amplificateur cérébral",
    "Décodage des ondes Theta planétaires",
    "Analyse spectrale du gène X",
    "Synchronisation Xavier Protocol",
    "Interception des signaux mutants",
    "Cartographie du champ psionique global",
  ];

  const REPORT_TAGS = [
    '[ RAPPORT DE LOCALISATION MUTANTE ]',
    '[ ANALYSE PSIONIQUE // RAPPORT ]',
    '[ SCAN CÉRÉBRAL — DONNÉES INTERCEPTÉES ]',
    '[ DOSSIER CLASSIFIÉ // CEREBRO ]',
    '[ TRANSMISSION SÉCURISÉE — XAVIER ]',
    '[ ANALYSE SYSTÈME ]',
  ];

  // ---------- UTILS ----------
  function generateSessionId() {
    const hex = '0123456789ABCDEF';
    let out = 'X-';
    for (let i = 0; i < 6; i++) out += hex[Math.floor(Math.random() * 16)];
    return out;
  }
  function uptime() {
    const s = Math.floor((Date.now() - startedAt) / 1000);
    const h = String(Math.floor(s / 3600)).padStart(2, '0');
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const sec = String(s % 60).padStart(2, '0');
    return `T+${h}:${m}:${sec}`;
  }
  const scrollToBottom = () => { $log.scrollTop = $log.scrollHeight; };
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  const randHex = (n) => Array.from({length:n}, () => '0123456789ABCDEF'[Math.floor(Math.random()*16)]).join('');

  function appendEntry({ kind, tag, body, asHtml = false }) {
    const article = document.createElement('article');
    article.className = `entry entry--${kind}`;
    const head = document.createElement('div');
    head.className = 'entry__head';
    head.innerHTML = `<span class="entry__tag">${tag}</span><span class="entry__time">${uptime()}</span>`;
    const pre = document.createElement('pre');
    pre.className = 'entry__body';
    if (asHtml) pre.innerHTML = body; else pre.textContent = body;
    article.appendChild(head);
    article.appendChild(pre);
    $log.appendChild(article);
    scrollToBottom();
    return { article, pre };
  }

  // ---------- LOADER ----------
  function createLoader() {
    const line = pick(LOADING_LINES);
    const { article, pre } = appendEntry({
      kind: 'ai',
      tag: '[ CEREBRO // SCAN EN COURS ]',
      body: `<span class="loader-line">${line}</span>`,
      asHtml: true,
    });
    article.classList.add('entry--loading');
    const rotator = setInterval(() => {
      const span = pre.querySelector('.loader-line');
      if (span) span.textContent = pick(LOADING_LINES);
    }, 1800);
    return { remove: () => { clearInterval(rotator); article.remove(); } };
  }

  // ---------- TYPEWRITER ----------
  function typewriter(targetEl, text, { speed = 14, jitter = 10 } = {}) {
    return new Promise(resolve => {
      targetEl.textContent = '';
      const cursor = document.createElement('span');
      cursor.className = 'cursor';
      targetEl.appendChild(cursor);
      let i = 0;
      function step() {
        if (i >= text.length) { cursor.remove(); return resolve(); }
        const ch = text[i++];
        cursor.insertAdjacentText('beforebegin', ch);
        scrollToBottom();
        let delay = speed + Math.random() * jitter;
        if (/[\.\!\?]/.test(ch))      delay += 220;
        else if (/[,;:]/.test(ch))    delay += 80;
        else if (ch === '\n')         delay += 60;
        setTimeout(step, delay);
      }
      step();
    });
  }

  async function typedEntry(kind, tag, text, opts) {
    const { pre } = appendEntry({ kind, tag, body: '' });
    await typewriter(pre, text, opts);
  }

  // ---------- API ----------
  async function callCerebro(userMessage) {
    const res = await fetch('/.netlify/functions/cerebri-groq', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: userMessage, history: history.slice(-10) }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status} — ${text || 'aucun détail'}`);
    }
    const data = await res.json();
    if (!data || typeof data.reply !== 'string') throw new Error('Réponse malformée de la matrice neuronale.');
    return data.reply;
  }

  // =============================================================
  // EASTER EGG 1 — MAGNETO PROTOCOL (Code Konami)
  // =============================================================
  const KONAMI = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
  let konamiBuf = [];
  document.addEventListener('keydown', (e) => {
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    konamiBuf.push(key);
    konamiBuf = konamiBuf.slice(-KONAMI.length);
    if (konamiBuf.length === KONAMI.length && konamiBuf.every((k, i) => k === KONAMI[i])) {
      konamiBuf = [];
      toggleMagneto();
    }
  });

  async function toggleMagneto(forceState) {
    const next = (typeof forceState === 'boolean') ? forceState : !magnetoMode;
    if (next === magnetoMode) return;
    magnetoMode = next;
    document.body.classList.toggle('magneto', magnetoMode);

    if (magnetoMode) {
      $title.textContent = 'MAGNETO';
      $title.dataset.text = 'MAGNETO';
      $subtitle.innerHTML = '<span class="dot dot--live"></span>BROTHERHOOD OVERRIDE // PROTOCOLE DÉTOURNÉ';
      $input.placeholder = 'Le maître du magnétisme écoute…';
      await typedEntry('error', '[ ⚠ INTRUSION DÉTECTÉE — MAGNETO PROTOCOL ]',
`// PRISE DE CONTRÔLE EXTERNE
  Signal origine    : BROTHERHOOD-Ω
  Cible             : INSTANCE CEREBRO
  Statut            : COMPROMIS

> Le Maître du Magnétisme a détourné le flux psionique.
> Toutes les fréquences sont alignées sur la matrice métallique.
> Xavier Protocol... DÉSACTIVÉ.

  "Nous sommes l'avenir, Charles. Pas eux."

— MAGNETO // ERIK LEHNSHERR`, { speed: 10, jitter: 8 });
    } else {
      $title.textContent = 'CEREBRO';
      $title.dataset.text = 'CEREBRO';
      $subtitle.innerHTML = '<span class="dot dot--live"></span>MUTANT DETECTION &amp; PSIONIC AMPLIFICATION ARRAY';
      $input.placeholder = 'Émettre une requête psionique… (essaie /help)';
      await typedEntry('ai', '[ XAVIER PROTOCOL // RESTAURÉ ]',
`// SIGNATURE NEUTRALISÉE
  Contrôle          : REPRIS
  Calibration       : NOMINALE
  Champ psionique   : STABLE

> Connexion à Charles Xavier rétablie.
> Reprise des opérations normales.

— CEREBRO // XAVIER PROTOCOL`, { speed: 10, jitter: 8 });
    }
  }

  // =============================================================
  // EASTER EGG 2 — SLASH COMMANDS
  // =============================================================
  function parseCommand(text) {
    const m = text.match(/^\/(\w+)(?:\s+(.+))?$/);
    if (!m) return null;
    return { name: m[1].toLowerCase(), args: (m[2] || '').trim() };
  }

  const COMMANDS = {
    help:     cmdHelp,
    scan:     cmdScan,
    locate:   cmdLocate,
    identify: cmdIdentify,
    status:   cmdStatus,
    clear:    cmdClear,
    protocol: cmdProtocol,
    sound:    cmdSound,
    history:  cmdHistory,
  };

  async function cmdHelp() {
    await typedEntry('system', "[ MANUEL D'UTILISATION ]",
`// COMMANDES CEREBRO DISPONIBLES

  /help              Affiche ce manuel
  /scan <cible>      Scan psionique simulé d'une cible
  /locate <nom>      Triangulation géographique d'un mutant
  /identify          Génère un dossier mutant aléatoire
  /status            Diagnostic système complet
  /history           Statistiques de la session courante
  /clear             Purge le journal de bord
  /protocol <mode>   xavier | magneto (change le protocole actif)
  /sound <on|off>    Active/désactive l'ambiance sonore

  ASTUCE : Toute autre saisie est transmise à la matrice neuronale.
          ↑↑↓↓←→←→ B A → tu sais ce que tu fais.

— CEREBRO`, { speed: 6, jitter: 4 });
  }

  async function cmdScan(target) {
    if (!target) { await typedEntry('error', '[ ERREUR // ARGUMENT MANQUANT ]', '> Syntaxe : /scan <cible>'); return; }
    const lat = (Math.random() * 180 - 90).toFixed(4);
    const lng = (Math.random() * 360 - 180).toFixed(4);
    const id = `MUT-${randInt(1000,9999)}-${String.fromCharCode(65+randInt(0,25))}`;
    const proba = (60 + Math.random() * 39).toFixed(1);
    const lvl = randInt(1, 5);
    const cls = ['Bêta', 'Alpha', 'Oméga'][Math.min(2, Math.floor(lvl/2))];
    await typedEntry('ai', '[ SCAN PSIONIQUE // RÉSULTAT ]',
`// CIBLE ANALYSÉE
  Désignation       : ${target.toUpperCase()}
  Identifiant       : ${id}
  Coordonnées       : ${lat}° / ${lng}°
  Signature         : 0x${randHex(8)}
  Probabilité gène X: ${proba} %
  Niveau de menace  : LVL-${lvl}
  Classification    : Classe ${cls}

> Empreinte génétique enregistrée dans la matrice.
> Surveillance passive activée.

— CEREBRO`, { speed: 10, jitter: 8 });
  }

  async function cmdLocate(name) {
    if (!name) { await typedEntry('error', '[ ERREUR // ARGUMENT MANQUANT ]', '> Syntaxe : /locate <nom>'); return; }
    const cities = [
      ['Salem Center, NY, USA',     42.5803, -73.6940],
      ['Genosha (mer Indienne)',   -20.0000,  55.0000],
      ['Tokyo, Japon',              35.6762, 139.6503],
      ['Lyon, France',              45.7640,   4.8357],
      ['Le Caire, Égypte',          30.0444,  31.2357],
      ['Reykjavík, Islande',        64.1466, -21.9426],
      ['Berlin, Allemagne',         52.5200,  13.4050],
    ];
    const c = pick(cities);
    const ping = randInt(40, 280);
    await typedEntry('ai', '[ TRIANGULATION GÉOGRAPHIQUE ]',
`// CIBLE  : ${name.toUpperCase()}
  Lieu              : ${c[0]}
  Coordonnées       : ${c[1].toFixed(4)}° / ${c[2].toFixed(4)}°
  Latence psionique : ${ping} ms
  Confiance         : ${randInt(72, 98)} %
  Dernier signal    : il y a ${randInt(1, 47)} min

> Verrou cérébral établi. Suivi en temps réel actif.

— CEREBRO`, { speed: 10, jitter: 8 });
  }

  async function cmdIdentify() {
    const codenames = ['Phoenix','Mirage','Cipher','Echo','Vortex','Ember','Halcyon','Static','Wraith','Quasar','Nyx','Pulse'];
    const powers = [
      'manipulation électromagnétique localisée',
      'télékinésie de niveau 4',
      'phasing moléculaire instable',
      'précognition à court terme (< 12s)',
      'pyrokinésie + auto-régulation thermique',
      'cryokinésie ambiante',
      'mimétisme génétique adaptatif',
      'téléportation par lignes de vue',
      'régénération cellulaire accélérée',
      'manipulation gravitationnelle ponctuelle',
    ];
    const status = ['NON-AFFILIÉ', 'X-MEN — actif', 'BROTHERHOOD — surveillé', 'INSTITUT XAVIER — recrue', 'INCONNU'];
    await typedEntry('ai', '[ DOSSIER MUTANT // GÉNÉRÉ ]',
`// IDENTIFICATION ALÉATOIRE
  Nom de code       : ${pick(codenames).toUpperCase()}
  Identifiant       : MUT-${randInt(1000,9999)}-${String.fromCharCode(65+randInt(0,25))}
  Âge estimé        : ${randInt(14, 47)} ans
  Manifestation     : ${pick(powers)}
  Niveau            : LVL-${randInt(1,5)}
  Affiliation       : ${pick(status)}
  Stabilité psychée : ${randInt(34, 99)} %

> Profil archivé. Réévaluation programmée.

— CEREBRO`, { speed: 10, jitter: 8 });
  }

  async function cmdStatus() {
    await typedEntry('system', '[ DIAGNOSTIC SYSTÈME ]',
`// CEREBRO INSTANCE — ÉTAT
  Uptime              : ${uptime()}
  Session ID          : ${SESSION}
  Protocole actif     : ${magnetoMode ? 'MAGNETO-Ω (COMPROMIS)' : 'XAVIER (NOMINAL)'}
  Audio ambient       : ${ambient.active ? 'ACTIF' : 'INACTIF'}
  Échanges en mémoire : ${history.length}
  Récepteurs psioniques : 100 %
  Uplink              : SÉCURISÉ
  Fréquence porteuse  : 7.83 Hz (Schumann)
  Modèle neuronal     : Llama 3.1 / 8B / Groq

> Tous les sous-systèmes sont opérationnels.`, { speed: 5, jitter: 3 });
  }

  async function cmdClear() {
    while ($log.firstChild) $log.removeChild($log.firstChild);
    history.length = 0;
    await typedEntry('system', '[ JOURNAL PURGÉ ]',
`// Tous les enregistrements ont été effacés de la mémoire courte.
> Session ${SESSION} conservée.
> Prêt pour une nouvelle requête.`, { speed: 8, jitter: 4 });
  }

  async function cmdProtocol(arg) {
    const mode = (arg || '').toLowerCase();
    if (mode === 'magneto')      await toggleMagneto(true);
    else if (mode === 'xavier')  await toggleMagneto(false);
    else await typedEntry('error', '[ ERREUR // PROTOCOLE INCONNU ]',
      '> Protocoles disponibles : xavier, magneto');
  }

  async function cmdSound(arg) {
    const mode = (arg || '').toLowerCase();
    if (mode === 'on' || mode === '') {
      try {
        await ambient.start();
        updateSoundIndicator();
        await typedEntry('system', '[ AMBIANCE SONORE // ACTIVÉE ]',
`// SUBSYSTÈME AUDIO EN LIGNE
  Drone porteur     : 55 Hz (sub-harmonique)
  Harmonique        : 110 Hz
  Pings sonar       : 4 à 7 s (aléatoire)

> Les fréquences psioniques sont désormais audibles.
> Tape /sound off pour couper.`, { speed: 6, jitter: 3 });
      } catch (err) {
        await typedEntry('error', '[ AUDIO // ÉCHEC ]', `> ${err.message}`);
      }
    } else if (mode === 'off') {
      await ambient.stop();
      updateSoundIndicator();
      await typedEntry('system', '[ AMBIANCE SONORE // DÉSACTIVÉE ]',
        '> Subsystème audio mis hors tension.');
    } else {
      await typedEntry('error', '[ ERREUR // ARGUMENT INVALIDE ]', '> Syntaxe : /sound on | off');
    }
  }

  async function cmdHistory() {
    const users = history.filter(h => h.role === 'user').length;
    const ais   = history.filter(h => h.role === 'assistant').length;
    await typedEntry('system', '[ STATISTIQUES DE SESSION ]',
`// SESSION ${SESSION}
  Démarrée          : ${new Date(startedAt).toLocaleString('fr-FR')}
  Uptime            : ${uptime()}
  Requêtes utilisateur : ${users}
  Réponses Cerebro    : ${ais}
  Protocole          : ${magnetoMode ? 'MAGNETO' : 'XAVIER'}`, { speed: 5, jitter: 3 });
  }

  // =============================================================
  // EASTER EGG 3 — AMBIANCE WEB AUDIO
  // =============================================================
  class AmbientAudio {
    constructor() {
      this.ctx = null;
      this.nodes = {};
      this.pingTimer = null;
      this.active = false;
    }

    async start() {
      if (this.active) return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) throw new Error('Web Audio API indisponible dans ce navigateur.');
      this.ctx = new Ctx();
      if (this.ctx.state === 'suspended') await this.ctx.resume();

      const t = this.ctx.currentTime;

      // Master gain (fade in/out)
      const master = this.ctx.createGain();
      master.gain.value = 0;
      master.connect(this.ctx.destination);

      // Drone basse : sawtooth + filtre passe-bas
      const drone = this.ctx.createOscillator();
      drone.type = 'sawtooth';
      drone.frequency.value = 55;
      const droneFilter = this.ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 220;
      droneFilter.Q.value = 4;
      const droneGain = this.ctx.createGain();
      droneGain.gain.value = 0.18;
      drone.connect(droneFilter); droneFilter.connect(droneGain); droneGain.connect(master);
      drone.start(t);

      // Harmonique douce
      const harm = this.ctx.createOscillator();
      harm.type = 'sine';
      harm.frequency.value = 110.3;
      const harmGain = this.ctx.createGain();
      harmGain.gain.value = 0.08;
      harm.connect(harmGain); harmGain.connect(master);
      harm.start(t);

      // LFO de modulation sur le filtre du drone (respiration)
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.08;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 90;
      lfo.connect(lfoGain); lfoGain.connect(droneFilter.frequency);
      lfo.start(t);

      // Bruit rose très léger filtré en bandpass (chuintement de matériel)
      const noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.4;
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;
      const noiseFilter = this.ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 700;
      noiseFilter.Q.value = 0.5;
      const noiseGain = this.ctx.createGain();
      noiseGain.gain.value = 0.04;
      noise.connect(noiseFilter); noiseFilter.connect(noiseGain); noiseGain.connect(master);
      noise.start(t);

      // Fade in
      master.gain.linearRampToValueAtTime(0.5, t + 1.5);

      this.nodes = { master, drone, harm, lfo, noise };

      // Pings sonar périodiques (espacés aléatoirement entre 4 et 7s)
      const scheduleNextPing = () => {
        const delay = 4000 + Math.random() * 3000;
        this.pingTimer = setTimeout(() => {
          this.ping();
          scheduleNextPing();
        }, delay);
      };
      scheduleNextPing();

      this.active = true;
    }

    ping() {
      if (!this.ctx || !this.nodes.master) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, t);
      osc.frequency.exponentialRampToValueAtTime(330, t + 0.5);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      osc.connect(g); g.connect(this.nodes.master);
      osc.start(t);
      osc.stop(t + 0.75);
    }

    async stop() {
      if (!this.active) return;
      clearTimeout(this.pingTimer);
      const t = this.ctx.currentTime;
      this.nodes.master.gain.linearRampToValueAtTime(0, t + 0.6);
      await new Promise(r => setTimeout(r, 700));
      try {
        this.nodes.drone.stop();
        this.nodes.harm.stop();
        this.nodes.lfo.stop();
        this.nodes.noise.stop();
        await this.ctx.close();
      } catch {}
      this.ctx = null;
      this.nodes = {};
      this.active = false;
    }
  }
  const ambient = new AmbientAudio();

  function updateSoundIndicator() {
    if (!$soundInd) return;
    $soundInd.classList.toggle('active', ambient.active);
    $soundInd.lastChild.textContent = ambient.active ? ' AUDIO ON' : ' AUDIO OFF';
  }

  // =============================================================
  // SUBMIT HANDLER (intercepte les slash commands en amont)
  // =============================================================
  $form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const text = $input.value.trim();
    if (!text) return;

    busy = true;
    $btn.disabled = true;
    $input.value = '';
    updateCounter();

    // Echo utilisateur (toujours visible)
    appendEntry({
      kind: 'user',
      tag: '[ REQUÊTE UTILISATEUR ]',
      body: `> ${text}`,
    });

    // 1) Slash command ?
    const cmd = parseCommand(text);
    if (cmd) {
      try {
        if (!COMMANDS[cmd.name]) {
          await typedEntry('error', '[ COMMANDE INCONNUE ]',
            `> /${cmd.name} n'est pas reconnue.\n> Tape /help pour la liste des commandes.`);
        } else {
          await COMMANDS[cmd.name](cmd.args);
        }
      } finally {
        busy = false;
        $btn.disabled = false;
        $input.focus();
      }
      return;
    }

    // 2) Sinon : appel API
    history.push({ role: 'user', content: text });
    const loader = createLoader();
    try {
      const reply = await callCerebro(text);
      loader.remove();
      await typedEntry('ai', pick(REPORT_TAGS), reply, { speed: 12, jitter: 14 });
      history.push({ role: 'assistant', content: reply });
    } catch (err) {
      loader.remove();
      await typedEntry('error', '[ ÉCHEC SYSTÈME // ERREUR ]',
`! ANOMALIE DÉTECTÉE
  ${err.message}

> Vérifiez la connexion à la matrice neuronale.
> Si le problème persiste, redémarrez l'amplificateur (variable d'environnement GROQ_API_KEY).`,
        { speed: 6, jitter: 4 });
    } finally {
      busy = false;
      $btn.disabled = false;
      $input.focus();
    }
  });

  // ---------- COMPTEUR ----------
  function updateCounter() {
    const v = $input.value.length;
    $charCounter.textContent = `${v} / 500`;
    $charCounter.style.color = v > 450 ? 'var(--amber)' : '';
  }
  $input.addEventListener('input', updateCounter);

  // ---------- BOOT ----------
  updateSoundIndicator();
  $input.focus();
  updateCounter();
  console.log('%cCEREBRO ONLINE', 'color:#00e7ff;font-family:monospace;font-size:14px;text-shadow:0 0 6px #00e7ff');
  console.log('%cEaster eggs : code Konami ↑↑↓↓←→←→BA  •  tape /help dans le prompt', 'color:#6a8aa3;font-family:monospace;');
})();
