/* ============================================================
   APEX — App layer
   Storage, audio synth, haptics, navigation, achievements.
   Loaded before game.js so the namespace is ready.
   ============================================================ */
(function () {
  'use strict';

  const Apex = window.Apex || (window.Apex = {});

  // ============================================================
  // STORAGE
  // ============================================================
  const KEYS = {
    settings: 'apex.settings.v2',
    records: 'apex.records.v2',     // { trackId: { bestLap, bestTotal } }
    stats: 'apex.stats.v2',         // career counters
    achievements: 'apex.ach.v2',    // unlocked ids
    selectedCar: 'apex.car.v2',
    selectedTrack: 'apex.track.v2',
    ghost: 'apex.ghost.v2',         // { trackId: [samples...] }
  };

  function safeGet(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function safeSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (e) { /* quota or disabled */ }
  }

  Apex.Storage = {
    KEYS,
    get: safeGet,
    set: safeSet,
    clear() {
      for (const k of Object.values(KEYS)) {
        try { localStorage.removeItem(k); } catch (e) {}
      }
    },
  };

  // ============================================================
  // SETTINGS
  // ============================================================
  const DEFAULT_SETTINGS = {
    sound: true,
    haptic: true,
    ghost: true,
    laps: 3,
    difficulty: 'normal', // 'casual' | 'normal' | 'pro'
  };

  Apex.Settings = Object.assign({}, DEFAULT_SETTINGS, safeGet(KEYS.settings, {}));
  Apex.saveSettings = () => safeSet(KEYS.settings, Apex.Settings);

  // ============================================================
  // STATS (career)
  // ============================================================
  const DEFAULT_STATS = {
    races: 0,
    laps: 0,
    distanceM: 0,        // total meters (using world-px to meters: 6 px = 1 m)
    totalTimeS: 0,
    driftTimeS: 0,
    boostUsedS: 0,
    topKmh: 0,
  };
  Apex.Stats = Object.assign({}, DEFAULT_STATS, safeGet(KEYS.stats, {}));
  Apex.saveStats = () => safeSet(KEYS.stats, Apex.Stats);

  // ============================================================
  // RECORDS
  // ============================================================
  Apex.Records = safeGet(KEYS.records, {}); // { [trackId]: { bestLap, bestTotal } }
  Apex.saveRecords = () => safeSet(KEYS.records, Apex.Records);

  // ============================================================
  // ACHIEVEMENTS
  // ============================================================
  Apex.AchievementDefs = [
    { id: 'first_lap', name: 'Premier tour', desc: 'Boucler un tour' },
    { id: 'finish',    name: 'Drapeau à damiers', desc: 'Finir une course' },
    { id: 'speed',     name: 'Vitesse de pointe', desc: 'Atteindre 200 km/h' },
    { id: 'drifter',   name: 'Glisseur', desc: '3 s de drift continu' },
    { id: 'boost',     name: 'Boost activé', desc: 'Utiliser le nitro' },
    { id: 'sub60',     name: 'Sous la minute', desc: 'Tour bouclé en moins de 60 s' },
    { id: 'all_tracks',name: 'Tous circuits', desc: 'Finir chaque circuit' },
    { id: 'pro',       name: 'Pilote Pro', desc: 'Finir une course en Pro' },
  ];

  Apex.Achievements = {
    unlocked: new Set(safeGet(KEYS.achievements, [])),
    isUnlocked(id) { return this.unlocked.has(id); },
    unlock(id) {
      if (this.unlocked.has(id)) return false;
      const def = Apex.AchievementDefs.find(a => a.id === id);
      if (!def) return false;
      this.unlocked.add(id);
      safeSet(KEYS.achievements, Array.from(this.unlocked));
      Apex.UI.showToast(def.name);
      Apex.Audio.chime();
      Apex.Haptics.tap('medium');
      return true;
    },
  };

  // ============================================================
  // HAPTICS
  // ============================================================
  Apex.Haptics = {
    tap(kind) {
      if (!Apex.Settings.haptic) return;
      if (!('vibrate' in navigator)) return;
      const patterns = {
        light: 8,
        medium: 14,
        heavy: 28,
        double: [8, 30, 8],
        success: [10, 30, 16, 30, 24],
      };
      try { navigator.vibrate(patterns[kind] || 10); } catch (e) {}
    },
  };

  // ============================================================
  // AUDIO SYNTH (Web Audio API)
  // No external assets — all synthesized.
  // ============================================================
  const AudioFx = {
    ctx: null,
    master: null,
    engine: null,        // { osc, filter, gain }
    tire: null,          // { src, filter, gain }
    initialized: false,

    init() {
      if (this.initialized) return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      try {
        this.ctx = new Ctx();
      } catch (e) { return; }
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);

      // Engine (sawtooth -> lowpass -> gain)
      const eg = this.ctx.createGain();
      eg.gain.value = 0;
      eg.connect(this.master);
      const ef = this.ctx.createBiquadFilter();
      ef.type = 'lowpass';
      ef.frequency.value = 600;
      ef.Q.value = 0.5;
      ef.connect(eg);
      const eo = this.ctx.createOscillator();
      eo.type = 'sawtooth';
      eo.frequency.value = 50;
      eo.connect(ef);
      eo.start();
      this.engine = { osc: eo, filter: ef, gain: eg };

      // Tire screech: noise buffer -> bandpass -> gain
      const sr = this.ctx.sampleRate;
      const len = 2 * sr;
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const tg = this.ctx.createGain();
      tg.gain.value = 0;
      tg.connect(this.master);
      const tf = this.ctx.createBiquadFilter();
      tf.type = 'bandpass';
      tf.frequency.value = 1800;
      tf.Q.value = 1.5;
      tf.connect(tg);
      src.connect(tf);
      src.start();
      this.tire = { src, filter: tf, gain: tg };

      this.initialized = true;
    },

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },

    setEngine(speed01, throttle) {
      if (!this.initialized || !Apex.Settings.sound) return this.silenceEngine();
      const t = this.ctx.currentTime;
      const baseFreq = 60;
      const targetFreq = baseFreq + speed01 * 280 + (throttle ? 30 : 0);
      this.engine.osc.frequency.cancelScheduledValues(t);
      this.engine.osc.frequency.linearRampToValueAtTime(targetFreq, t + 0.05);
      const targetGain = 0.06 + speed01 * 0.18 + (throttle ? 0.04 : 0);
      this.engine.gain.gain.cancelScheduledValues(t);
      this.engine.gain.gain.linearRampToValueAtTime(targetGain, t + 0.08);
      this.engine.filter.frequency.cancelScheduledValues(t);
      this.engine.filter.frequency.linearRampToValueAtTime(500 + speed01 * 1500, t + 0.08);
    },

    silenceEngine() {
      if (!this.initialized) return;
      const t = this.ctx.currentTime;
      this.engine.gain.gain.cancelScheduledValues(t);
      this.engine.gain.gain.linearRampToValueAtTime(0, t + 0.08);
    },

    setTire(intensity) {
      if (!this.initialized || !Apex.Settings.sound) {
        if (this.initialized) {
          const t = this.ctx.currentTime;
          this.tire.gain.gain.cancelScheduledValues(t);
          this.tire.gain.gain.linearRampToValueAtTime(0, t + 0.05);
        }
        return;
      }
      const t = this.ctx.currentTime;
      const target = Math.min(0.18, intensity * 0.22);
      this.tire.gain.gain.cancelScheduledValues(t);
      this.tire.gain.gain.linearRampToValueAtTime(target, t + 0.05);
      this.tire.filter.frequency.linearRampToValueAtTime(1200 + intensity * 1400, t + 0.05);
    },

    // One-shot: simple tone
    tone(freq, duration, type, gainPeak) {
      if (!this.initialized || !Apex.Settings.sound) return;
      type = type || 'sine';
      gainPeak = gainPeak == null ? 0.18 : gainPeak;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.value = 0;
      g.gain.linearRampToValueAtTime(gainPeak, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + duration + 0.05);
    },

    // UI tap
    tap() { this.tone(660, 0.06, 'triangle', 0.08); },

    // Countdown beep
    beep() { this.tone(880, 0.18, 'sine', 0.16); },

    // GO bell
    go() {
      this.tone(1320, 0.5, 'sine', 0.18);
      setTimeout(() => this.tone(1980, 0.5, 'sine', 0.12), 60);
    },

    // Lap chime (two-note bell)
    chime() {
      this.tone(1568, 0.18, 'sine', 0.14);
      setTimeout(() => this.tone(2093, 0.4, 'sine', 0.11), 90);
    },

    // Boost whoosh — quick filter sweep noise burst
    boost() {
      if (!this.initialized || !Apex.Settings.sound) return;
      const t = this.ctx.currentTime;
      const sr = this.ctx.sampleRate;
      const len = Math.floor(0.4 * sr);
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 4;
      f.frequency.setValueAtTime(400, t);
      f.frequency.exponentialRampToValueAtTime(3500, t + 0.35);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t);
      src.stop(t + 0.42);
    },

    // Crash thud
    thud() {
      if (!this.initialized || !Apex.Settings.sound) return;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(160, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
      g.gain.setValueAtTime(0.3, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + 0.25);
    },
  };
  Apex.Audio = AudioFx;

  // ============================================================
  // FORMATTING UTILS
  // ============================================================
  Apex.fmt = {
    time(s) {
      if (s === null || s === undefined || isNaN(s)) return '—';
      const m = Math.floor(s / 60);
      const sec = s - m * 60;
      return `${String(m).padStart(2, '0')}:${sec.toFixed(2).padStart(5, '0')}`;
    },
    distance(m) {
      if (m < 1000) return `${Math.round(m)}<span class="stat-tile-unit"> m</span>`;
      return `${(m / 1000).toFixed(1)}<span class="stat-tile-unit"> km</span>`;
    },
    duration(s) {
      const h = Math.floor(s / 3600);
      const m = Math.floor((s - h * 3600) / 60);
      if (h > 0) return `${h}<span class="stat-tile-unit">h </span>${m}<span class="stat-tile-unit">m</span>`;
      const sec = Math.floor(s - m * 60);
      return `${m}<span class="stat-tile-unit">m </span>${sec}<span class="stat-tile-unit">s</span>`;
    },
    int(n) { return String(Math.round(n)); },
  };

  // ============================================================
  // UI / NAVIGATION
  // ============================================================
  Apex.UI = {
    activeTab: 'race',

    init() {
      // Tab bar
      document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          this.showTab(btn.dataset.tab);
          Apex.Audio.tap();
          Apex.Haptics.tap('light');
        });
      });

      // Settings switches
      this.bindSwitch('sw-sound', 'sound');
      this.bindSwitch('sw-haptic', 'haptic');
      this.bindSwitch('sw-ghost', 'ghost');

      // Settings segments
      this.bindSegment('seg-laps', 'laps', v => parseInt(v, 10));
      this.bindSegment('seg-difficulty', 'difficulty', v => v);

      // Reset button
      const btnReset = document.getElementById('btn-reset');
      btnReset.addEventListener('click', () => this.confirmReset(btnReset));

      // Start race
      document.getElementById('btn-start').addEventListener('click', () => {
        Apex.Audio.tap();
        Apex.Haptics.tap('medium');
        Apex.Game.startRace();
      });

      // Finish screen buttons
      document.getElementById('btn-restart').addEventListener('click', () => {
        Apex.Audio.tap();
        Apex.Game.startRace();
      });
      document.getElementById('btn-finish-menu').addEventListener('click', () => {
        Apex.Audio.tap();
        Apex.Game.exitToMenu();
      });

      // First user gesture initializes audio (iOS requirement)
      const initAudio = () => {
        AudioFx.init();
        AudioFx.resume();
        document.removeEventListener('pointerdown', initAudio);
        document.removeEventListener('keydown', initAudio);
        document.removeEventListener('touchstart', initAudio);
      };
      document.addEventListener('pointerdown', initAudio, { once: false });
      document.addEventListener('keydown', initAudio, { once: false });
      document.addEventListener('touchstart', initAudio, { once: false });

      // Pre-fill settings UI from saved settings
      this.applySettingsToUI();
    },

    applySettingsToUI() {
      const swSound = document.getElementById('sw-sound');
      const swHaptic = document.getElementById('sw-haptic');
      const swGhost = document.getElementById('sw-ghost');
      this.setSwitch(swSound, Apex.Settings.sound);
      this.setSwitch(swHaptic, Apex.Settings.haptic);
      this.setSwitch(swGhost, Apex.Settings.ghost);
      this.setSegment('seg-laps', String(Apex.Settings.laps));
      this.setSegment('seg-difficulty', Apex.Settings.difficulty);
    },

    bindSwitch(id, key) {
      const el = document.getElementById(id);
      if (!el) return;
      const toggle = () => {
        const next = !Apex.Settings[key];
        Apex.Settings[key] = next;
        Apex.saveSettings();
        this.setSwitch(el, next);
        Apex.Audio.tap();
        Apex.Haptics.tap('light');
      };
      el.addEventListener('click', toggle);
      el.addEventListener('keydown', e => {
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); }
      });
    },

    setSwitch(el, on) {
      el.classList.toggle('on', on);
      el.setAttribute('aria-checked', on);
    },

    bindSegment(id, key, parser) {
      const el = document.getElementById(id);
      if (!el) return;
      el.querySelectorAll('button').forEach(b => {
        b.addEventListener('click', () => {
          el.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', 'false'));
          b.setAttribute('aria-pressed', 'true');
          Apex.Settings[key] = parser(b.dataset.val);
          Apex.saveSettings();
          Apex.Audio.tap();
          Apex.Haptics.tap('light');
        });
      });
    },

    setSegment(id, val) {
      const el = document.getElementById(id);
      if (!el) return;
      el.querySelectorAll('button').forEach(b => {
        b.setAttribute('aria-pressed', String(b.dataset.val === val));
      });
    },

    confirmReset(btn) {
      if (btn.dataset.confirm === '1') {
        Apex.Storage.clear();
        Apex.Settings = Object.assign({}, DEFAULT_SETTINGS);
        Apex.Stats = Object.assign({}, DEFAULT_STATS);
        Apex.Records = {};
        Apex.Achievements.unlocked = new Set();
        // Reset selected car/track to defaults
        if (Apex.Game) {
          Apex.Game.selectCar('apex1');
          Apex.Game.selectTrack('cape');
        }
        this.applySettingsToUI();
        this.renderAll();
        btn.textContent = 'Effacer';
        btn.dataset.confirm = '0';
        Apex.Haptics.tap('heavy');
        return;
      }
      btn.textContent = 'Confirmer ?';
      btn.dataset.confirm = '1';
      setTimeout(() => {
        if (btn.dataset.confirm === '1') {
          btn.textContent = 'Effacer';
          btn.dataset.confirm = '0';
        }
      }, 3000);
    },

    showMenu() {
      document.getElementById('finish').setAttribute('hidden', '');
      document.getElementById('hud').setAttribute('hidden', '');
      document.getElementById('touch-controls').setAttribute('hidden', '');
      const menu = document.getElementById('menu');
      menu.removeAttribute('hidden');
      this.renderAll();
    },

    showTab(name) {
      document.querySelectorAll('.tab-pane').forEach(p => {
        if (p.dataset.tab === name) p.removeAttribute('hidden');
        else p.setAttribute('hidden', '');
      });
      document.querySelectorAll('.tab-btn').forEach(b => {
        if (b.dataset.tab === name) b.setAttribute('aria-current', 'page');
        else b.removeAttribute('aria-current');
      });
      this.activeTab = name;
      // re-render specific tabs in case data changed
      if (name === 'stats') this.renderStats();
      if (name === 'garage') this.renderGarage();
      if (name === 'race') this.renderRace();
    },

    showToast(name) {
      const toast = document.getElementById('toast');
      const nameEl = document.getElementById('toast-name');
      nameEl.textContent = name;
      toast.classList.add('show');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        toast.classList.remove('show');
      }, 3000);
    },

    renderAll() {
      this.renderRace();
      this.renderGarage();
      this.renderStats();
    },

    renderRace() {
      const list = document.getElementById('track-list');
      const tracks = Apex.Game.tracks;
      const records = Apex.Records;
      const sel = Apex.Game.selectedTrackId;
      list.innerHTML = '';
      tracks.forEach(track => {
        const rec = records[track.id]?.bestLap;
        const locked = track.unlockAfter && !this.isTrackUnlocked(track);
        const card = document.createElement('button');
        card.className = 'card pressable track-card' + (sel === track.id ? ' selected' : '') + (locked ? ' locked' : '');
        card.disabled = locked;
        card.innerHTML = `
          <div class="track-card-preview" style="background:${track.previewBg}">
            ${this.trackPreviewSvg(track)}
          </div>
          <div class="track-card-info">
            <span class="track-card-name">${track.name}</span>
            <span class="track-card-meta">
              ${this.diffPipsHtml(track.difficulty)}
              <span style="color:var(--label-tertiary)">·</span>
              <span>${track.length}</span>
            </span>
            <span class="track-card-time ${rec ? 'has-record' : ''}">
              <svg class="track-card-time-icon" viewBox="0 0 12 12" fill="none">
                <circle cx="6" cy="6" r="5" stroke="currentColor" stroke-width="1.5"/>
                <path d="M6 3.5V6l1.6 1.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
              </svg>
              ${rec ? Apex.fmt.time(rec) : (locked ? 'Verrouillé' : 'Aucun record')}
            </span>
          </div>`;
        card.addEventListener('click', () => {
          if (locked) return;
          Apex.Game.selectTrack(track.id);
          Apex.Audio.tap();
          Apex.Haptics.tap('light');
          this.renderRace();
        });
        list.appendChild(card);
      });

      // Update start button state — track must be unlocked
      const startBtn = document.getElementById('btn-start');
      const selectedTrack = tracks.find(t => t.id === sel);
      const lockedSel = selectedTrack && selectedTrack.unlockAfter && !this.isTrackUnlocked(selectedTrack);
      startBtn.disabled = !selectedTrack || lockedSel;
    },

    isTrackUnlocked(track) {
      if (!track.unlockAfter) return true;
      // Unlock if the prerequisite track has been completed at least once
      const prereq = Apex.Records[track.unlockAfter];
      return !!(prereq && prereq.bestLap);
    },

    trackPreviewSvg(track) {
      // Tiny SVG showing the track silhouette
      const pts = track.points;
      let minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity;
      pts.forEach(p => { minX=Math.min(minX,p.x); minY=Math.min(minY,p.y); maxX=Math.max(maxX,p.x); maxY=Math.max(maxY,p.y); });
      const w = maxX-minX, h=maxY-minY;
      const pad = Math.max(w,h)*0.12;
      const svgW = 110, svgH = 86;
      const sx = (svgW - 2*8) / (w + pad*2);
      const sy = (svgH - 2*8) / (h + pad*2);
      const s = Math.min(sx, sy);
      const ox = 8 - (minX - pad) * s + (svgW - 2*8 - (w + 2*pad)*s)/2;
      const oy = 8 - (minY - pad) * s + (svgH - 2*8 - (h + 2*pad)*s)/2;
      const d = pts.map((p,i) => `${i===0?'M':'L'}${(p.x*s+ox).toFixed(1)},${(p.y*s+oy).toFixed(1)}`).join(' ') + ' Z';
      return `<svg viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="xMidYMid meet" style="display:block; width:100%; height:100%;">
        <path d="${d}" stroke="rgba(255,255,255,0.85)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <path d="${d}" stroke="${track.asphaltColor || '#2c2c2e'}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <path d="${d}" stroke="rgba(255,255,255,0.5)" stroke-width="0.8" stroke-dasharray="2 3" fill="none"/>
      </svg>`;
    },

    diffPipsHtml(diff) {
      const max = 3;
      let html = '<span class="diff-pips" aria-label="Difficulté ' + diff + '/' + max + '">';
      for (let i = 0; i < max; i++) html += `<span class="diff-pip ${i < diff ? 'on' : ''}"></span>`;
      html += '</span>';
      return html;
    },

    renderGarage() {
      const list = document.getElementById('car-list');
      list.innerHTML = '';
      const sel = Apex.Game.selectedCarId;
      Apex.Game.cars.forEach(car => {
        const unlocked = this.isCarUnlocked(car);
        const isSelected = sel === car.id;
        const card = document.createElement('button');
        card.className = 'card pressable car-card' + (isSelected ? ' selected' : '') + (unlocked ? '' : ' locked');
        card.disabled = !unlocked;
        const status = isSelected ? 'Sélectionnée' : (unlocked ? 'Sélectionner' : car.unlockHint);
        card.innerHTML = `
          <div class="car-card-header">
            <div class="car-card-render">${this.carRenderSvg(car)}</div>
            <div class="car-card-info">
              <span class="car-card-name">${car.name}</span>
              <span class="car-card-tag">${car.tag}</span>
            </div>
            <span class="car-card-status ${isSelected ? 'active' : (unlocked ? '' : 'locked')}">${status}</span>
          </div>
          <div class="stat-bars">
            ${this.statBar('Vitesse', car.stats.topSpeed)}
            ${this.statBar('Accélération', car.stats.acceleration, 'acceleration')}
            ${this.statBar('Tenue', car.stats.handling, 'handling')}
            ${this.statBar('Drift', car.stats.drift, 'drift')}
          </div>`;
        card.addEventListener('click', () => {
          if (!unlocked) return;
          Apex.Game.selectCar(car.id);
          Apex.Audio.tap();
          Apex.Haptics.tap('light');
          this.renderGarage();
        });
        list.appendChild(card);
      });
    },

    isCarUnlocked(car) {
      if (!car.unlock) return true;
      // unlock predicate evaluation
      if (car.unlock.races && Apex.Stats.races < car.unlock.races) return false;
      if (car.unlock.achievement && !Apex.Achievements.isUnlocked(car.unlock.achievement)) return false;
      return true;
    },

    carRenderSvg(car) {
      // Mini top-down car with its body color (matching in-game)
      return `<svg viewBox="0 0 70 50" style="width:100%;height:auto;">
        <ellipse cx="35" cy="42" rx="22" ry="3" fill="rgba(0,0,0,0.15)"/>
        <rect x="14" y="14" width="42" height="22" rx="6" fill="${car.color}"/>
        <rect x="14" y="14" width="42" height="22" rx="6" fill="url(#g-${car.id})"/>
        <rect x="30" y="18" width="14" height="14" rx="2" fill="#1d1d1f"/>
        <rect x="50" y="18" width="3" height="3" rx="0.5" fill="#fff5d6"/>
        <rect x="50" y="29" width="3" height="3" rx="0.5" fill="#fff5d6"/>
        <rect x="17" y="18" width="3" height="3" rx="0.5" fill="#8b1e15"/>
        <rect x="17" y="29" width="3" height="3" rx="0.5" fill="#8b1e15"/>
        <defs>
          <linearGradient id="g-${car.id}" x1="0" y1="14" x2="0" y2="36" gradientUnits="userSpaceOnUse">
            <stop stop-color="rgba(255,255,255,0.35)" offset="0"/>
            <stop stop-color="rgba(0,0,0,0)" offset="0.5"/>
            <stop stop-color="rgba(0,0,0,0.2)" offset="1"/>
          </linearGradient>
        </defs>
      </svg>`;
    },

    statBar(label, value, kind) {
      // value 0..10 → percent
      const pct = Math.max(0, Math.min(100, value * 10));
      const cls = kind || '';
      return `<div class="stat-bar">
        <span class="stat-bar-label">${label}</span>
        <div class="stat-bar-track"><div class="stat-bar-fill ${cls}" style="width:${pct}%"></div></div>
      </div>`;
    },

    renderStats() {
      // Career tiles
      const grid = document.getElementById('stat-grid');
      grid.innerHTML = '';
      const tiles = [
        { label: 'Courses', value: Apex.fmt.int(Apex.Stats.races) },
        { label: 'Tours bouclés', value: Apex.fmt.int(Apex.Stats.laps) },
        { label: 'Distance', value: Apex.fmt.distance(Apex.Stats.distanceM) },
        { label: 'Temps total', value: Apex.fmt.duration(Apex.Stats.totalTimeS) },
        { label: 'Drift', value: `${Apex.fmt.int(Apex.Stats.driftTimeS)}<span class="stat-tile-unit"> s</span>` },
        { label: 'Vitesse max', value: `${Apex.fmt.int(Apex.Stats.topKmh)}<span class="stat-tile-unit"> km/h</span>` },
      ];
      tiles.forEach(t => {
        const el = document.createElement('div');
        el.className = 'stat-tile';
        el.innerHTML = `<span class="stat-tile-label">${t.label}</span><span class="stat-tile-value">${t.value}</span>`;
        grid.appendChild(el);
      });

      // Records list
      const recList = document.getElementById('records-list');
      recList.innerHTML = '';
      Apex.Game.tracks.forEach(track => {
        const rec = Apex.Records[track.id]?.bestLap;
        const row = document.createElement('div');
        row.className = 'record-row';
        row.innerHTML = `<span class="record-name">${track.name}</span>
          <span class="record-time ${rec ? 'has-record' : ''}">${rec ? Apex.fmt.time(rec) : '—'}</span>`;
        recList.appendChild(row);
      });

      // Achievements grid
      const aGrid = document.getElementById('achievements-grid');
      aGrid.innerHTML = '';
      Apex.AchievementDefs.forEach(def => {
        const isOn = Apex.Achievements.isUnlocked(def.id);
        const tile = document.createElement('div');
        tile.className = 'achievement-tile' + (isOn ? ' unlocked' : '');
        tile.innerHTML = `
          <div class="achievement-icon">
            <svg viewBox="0 0 24 24" fill="${isOn ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${isOn ? 0 : 2}">
              <path d="M12 2l2.4 6.5L21 9l-5 4.4L17.5 20 12 16.7 6.5 20 8 13.4 3 9l6.6-.5L12 2z"/>
            </svg>
          </div>
          <div class="achievement-info">
            <span class="achievement-name">${def.name}</span>
            <span class="achievement-desc">${def.desc}</span>
          </div>`;
        aGrid.appendChild(tile);
      });
    },
  };

  // ============================================================
  // Init splash hide + UI
  // ============================================================
  function bootstrap() {
    // Hide splash after intro
    setTimeout(() => {
      const splash = document.getElementById('splash');
      splash && splash.classList.add('hidden');
    }, 1400);

    // PWA service worker registration (optional, only if served from https)
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      // No SW file shipped in this version (keeps deploy simple);
      // Browser will still treat manifest as installable due to manifest+icons+start_url.
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
