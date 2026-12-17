/* ============================================================
   Dragster v2 — Game Logic
   Features: burnout phase, splits, car selection, AI difficulty,
             sound, championship mode, achievements, history.
   ============================================================ */

(() => {
  'use strict';

  const D = window.DATA;
  const A = window.AUDIO;

  // Cached track dimensions (read on resize, not every frame)
  let trackDims = { width: 0 };
  function updateTrackDims() {
    if (!$.track) return;
    const r = $.track.getBoundingClientRect();
    trackDims.width = r.width;
  }
  window.addEventListener('resize', updateTrackDims);

  // -------------------- Constants --------------------
  const CONFIG = {
    raceDistance: 402,
    maxRpm: 9000,
    redlineRpm: 8800,
    shiftZoneStart: 6800,
    shiftZoneEnd: 8400,
    perfectMargin: 250,
    gears: [
      { name: '1', rpmRate: 5800, maxSpeed: 90 },
      { name: '2', rpmRate: 4200, maxSpeed: 165 },
      { name: '3', rpmRate: 3300, maxSpeed: 235 },
      { name: '4', rpmRate: 2600, maxSpeed: 295 },
      { name: '5', rpmRate: 2000, maxSpeed: 345 },
      { name: '6', rpmRate: 1500, maxSpeed: 380 },
    ],
    shiftQuality: {
      perfect: { boost: 1.18, rpmAfter: 5800, label: 'PARFAIT' },
      good:    { boost: 1.05, rpmAfter: 5400, label: 'BIEN' },
      early:   { boost: 0.78, rpmAfter: 4400, label: 'TROP TÔT' },
      late:    { boost: 0.55, rpmAfter: 3800, label: 'TROP TARD' },
    },
    redlineDamagePerSec: 0.9,
    splits: [
      { key: '60ft',    metersFromStart: 18.29 },
      { key: '330ft',   metersFromStart: 100.58 },
      { key: 'eighth',  metersFromStart: 201.17 },
      { key: 'quarter', metersFromStart: 402.00 },
    ],
  };

  // -------------------- DOM helpers --------------------
  const el = (id) => document.getElementById(id);
  const $ = {
    menu: el('screen-menu'), setup: el('screen-setup'), race: el('screen-race'),
    results: el('screen-results'), career: el('screen-career'),
    stats: el('screen-stats'), settings: el('screen-settings'),

    btnQuickplay: el('btn-quickplay'), btnCareer: el('btn-career'),
    btnStats: el('btn-stats'), btnHowto: el('btn-howto'),
    bestPill: el('best-pill'), bestTime: el('best-time'),
    careerPill: el('career-pill'), careerProgress: el('career-progress'),
    achPill: el('achievements-pill'), achCount: el('achievements-count'),

    modal: el('modal-howto'),

    carCards: el('car-cards'),
    diffSegments: el('diff-segments'),
    diffDesc: el('diff-desc'),
    btnGoRace: el('btn-go-race'),

    hudSpeed: el('hud-speed'), hudGear: el('hud-gear'), hudTime: el('hud-time'),
    hudDistance: el('hud-distance'),
    hudSpeedUnit: el('hud-speed-unit'), hudDistanceUnit: el('hud-distance-unit'),
    phaseBanner: el('phase-banner'),
    track: el('track'), trackLines: el('track-lines'),
    tree: el('tree'),
    carPlayer: el('car-player'), carAi: el('car-ai'),
    carPlayerSvg: el('car-player-svg'),
    exhaustPlayer: el('exhaust-player'), exhaustAi: el('exhaust-ai'),
    parachutePlayer: el('parachute-player'),
    smokePlayer: el('smoke-player'), smokeAi: el('smoke-ai'),
    speedLines: el('speed-lines'), shiftToast: el('shift-toast'),
    rpmFill: el('rpm-fill'), rpmValue: el('rpm-value'),
    zoneShift: el('zone-shift'),
    btnShift: el('btn-shift'), btnShiftLabel: el('btn-shift-label'),
    burnoutOverlay: el('burnout-overlay'),
    heatFill: el('heat-fill'), heatPct: el('heat-pct'),
    btnSkipBurnout: el('btn-skip-burnout'),

    badge: el('results-badge'),
    resultsTime: el('results-time'),
    resultsMeta: el('results-meta'),
    splitRows: {
      '60ft': el('split-60ft'),
      '330ft': el('split-330ft'),
      'eighth': el('split-eighth'),
      'quarter': el('split-quarter'),
    },
    statReaction: el('stat-reaction'),
    statPerfects: el('stat-perfects'),
    statBurnout: el('stat-burnout'),
    statAitime: el('stat-aitime'),
    btnReplay: el('btn-replay'),
    btnBackMenu: el('btn-back-menu'),

    careerCurrent: el('career-current'),
    careerWins: el('career-wins'),
    careerBest: el('career-best'),
    careerRounds: el('career-rounds'),
    btnCareerStart: el('btn-career-start'),
    btnCareerReset: el('btn-career-reset'),

    recordsGrid: el('records-grid'),
    achievementsGrid: el('achievements-grid'),
    achCounter: el('ach-counter'),
    historyList: el('history-list'),

    toggleSound: el('toggle-sound'),
    unitsSegments: el('units-segments'),
    btnResetAll: el('btn-reset-all'),

    achToast: el('ach-toast'),
    achToastIcon: el('ach-toast-icon'),
    achToastName: el('ach-toast-name'),
  };

  // -------------------- Storage --------------------
  const STORAGE = {
    bestTime: 'dragster.best',
    bestTopSpeed: 'dragster.bestTopSpeed',
    bestReaction: 'dragster.bestReaction',
    bestPerfects: 'dragster.bestPerfects',
    achievements: 'dragster.achievements',
    history: 'dragster.history',
    career: 'dragster.career',
    settings: 'dragster.settings',
    selected: 'dragster.selected',
    carsRaced: 'dragster.carsRaced',
  };
  function lsGet(key, fb = null) {
    try {
      const v = localStorage.getItem(key);
      return v == null ? fb : JSON.parse(v);
    } catch (_) { return fb; }
  }
  function lsSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  // -------------------- Settings & selection --------------------
  let settings = Object.assign({}, D.DEFAULTS, lsGet(STORAGE.settings, {}));
  function saveSettings() { lsSet(STORAGE.settings, settings); }

  let selected = Object.assign(
    { car: D.DEFAULTS.selectedCar, difficulty: D.DEFAULTS.selectedDifficulty },
    lsGet(STORAGE.selected, {})
  );
  function saveSelected() { lsSet(STORAGE.selected, selected); }

  // -------------------- Career --------------------
  function getCareer() { return lsGet(STORAGE.career, { current: 1, results: [] }); }
  function saveCareer(c) { lsSet(STORAGE.career, c); }

  // -------------------- Achievements --------------------
  function getAchievements() { return lsGet(STORAGE.achievements, []); }
  function unlockAchievement(id) {
    const list = getAchievements();
    if (list.includes(id)) return false;
    list.push(id);
    lsSet(STORAGE.achievements, list);
    const ach = D.ACHIEVEMENTS.find(a => a.id === id);
    if (ach) showAchToast(ach);
    return true;
  }
  function showAchToast(ach) {
    $.achToastIcon.textContent = ach.icon;
    $.achToastName.textContent = ach.name;
    $.achToast.classList.add('show');
    if (A.beep) { A.beep(990, 0.12, 0.18); setTimeout(() => A.beep(1320, 0.18, 0.16), 100); }
    setTimeout(() => $.achToast.classList.remove('show'), 3500);
  }

  // -------------------- History & cars-raced --------------------
  function getHistory() { return lsGet(STORAGE.history, []); }
  function pushHistory(entry) {
    const list = getHistory();
    list.unshift(entry);
    while (list.length > 10) list.pop();
    lsSet(STORAGE.history, list);
  }
  function recordCarRaced(carId) {
    const set = new Set(lsGet(STORAGE.carsRaced, []));
    set.add(carId);
    lsSet(STORAGE.carsRaced, [...set]);
  }
  function getCarsRaced() { return new Set(lsGet(STORAGE.carsRaced, [])); }

  // -------------------- Units --------------------
  function fmtSpeed(kmh) {
    return settings.units === 'imperial' ? Math.round(kmh * 0.621371) : Math.round(kmh);
  }
  function speedUnit() { return settings.units === 'imperial' ? 'mph' : 'km/h'; }
  function fmtDistance(m) {
    return settings.units === 'imperial' ? Math.round(m * 3.28084) : Math.round(m);
  }
  function fmtTrack() { return settings.units === 'imperial' ? '/ 1320 ft' : '/ 402 m'; }

  // -------------------- Screens --------------------
  function showScreen(name) {
    [$.menu, $.setup, $.race, $.results, $.career, $.stats, $.settings]
      .forEach(s => { if (s) s.dataset.active = 'false'; });
    const target = el('screen-' + name);
    if (target) target.dataset.active = 'true';
    if (name !== 'race') A.stopEngine();
  }

  // -------------------- State --------------------
  let state = null;

  function freshState(opts = {}) {
    const carDef = D.car(opts.carId || selected.car);
    const diffDef = D.diff(opts.difficultyId || selected.difficulty);
    const aiDef = opts.diffOverride || diffDef.ai;

    return {
      mode: opts.mode || 'quickplay',
      careerRound: opts.careerRound || null,
      carId: carDef.id,
      car: carDef,
      difficultyId: diffDef.id,
      ai_def: aiDef,

      phase: 'menu',
      startedAt: 0,
      lightsAt: 0,
      reactionTime: 0,
      jumped: false,

      burnoutHeat: 0,
      burnoutHolding: false,
      burnoutHoldStart: 0,
      burnoutFinalHeat: null,
      burnoutSkipped: false,

      gear: 0,
      rpm: 0,
      speed: 0,
      distance: 0,
      topSpeed: 0,
      shifts: [],
      perfects: 0,
      finishTime: null,
      shiftBoost: 1,
      shiftBoostUntil: 0,
      overRevTime: 0,
      gripMul: 1,
      wheelspinUntil: 0,

      splits: { '60ft': null, '330ft': null, 'eighth': null, 'quarter': null },

      ai: {
        gear: 0, rpm: 0, speed: 0, distance: 0,
        finishTime: null,
        shiftBoost: 1, shiftBoostUntil: 0,
        nextShiftAt: 0, launchAt: 0,
        speedMul: aiDef.speedMul || 1,
      },

      trackOffset: 0,
      lastFrame: 0,
      zone: null,
    };
  }

  // -------------------- Player car SVG --------------------
  function renderPlayerCar(car) {
    const c = car.colors;
    const id = `pBody-${car.id}`;
    const idW = `pWheel-${car.id}`;
    $.carPlayerSvg.innerHTML = `
      <defs>
        <linearGradient id="${id}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${c.bodyTop}"/>
          <stop offset="100%" stop-color="${c.bodyBot}"/>
        </linearGradient>
        <radialGradient id="${idW}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#48484a"/>
          <stop offset="70%" stop-color="#1c1c1e"/>
          <stop offset="100%" stop-color="#000"/>
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="65" rx="80" ry="3" fill="#000" opacity="0.35"/>
      <path d="M14,55 L40,55 L50,42 L140,42 L150,32 L172,32 L180,48 L186,55 L186,60 L14,60 Z" fill="url(#${id})"/>
      <rect x="55" y="46" width="80" height="2" fill="${c.accent}"/>
      <path d="M126,42 L140,42 L150,32 L132,32 Z" fill="${c.accent}" opacity="0.9"/>
      <rect x="150" y="22" width="13" height="10" rx="1" fill="#1d1d1f"/>
      <rect x="152" y="18" width="2" height="6" fill="#48484a"/>
      <rect x="155" y="18" width="2" height="6" fill="#48484a"/>
      <rect x="158" y="18" width="2" height="6" fill="#48484a"/>
      <circle cx="40" cy="55" r="9" fill="url(#${idW})"/>
      <circle cx="40" cy="55" r="3" fill="#1c1c1e"/>
      <circle cx="166" cy="52" r="14" fill="url(#${idW})"/>
      <circle cx="166" cy="52" r="5" fill="#1c1c1e"/>
    `;
  }
  function smallCarSvg(car) {
    const c = car.colors;
    return `
      <svg viewBox="0 0 200 70" class="car-card-svg" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="sg-${car.id}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${c.bodyTop}"/>
            <stop offset="100%" stop-color="${c.bodyBot}"/>
          </linearGradient>
        </defs>
        <ellipse cx="100" cy="65" rx="80" ry="3" fill="#000" opacity="0.35"/>
        <path d="M14,55 L40,55 L50,42 L140,42 L150,32 L172,32 L180,48 L186,55 L186,60 L14,60 Z" fill="url(#sg-${car.id})"/>
        <rect x="55" y="46" width="80" height="2" fill="${c.accent}"/>
        <path d="M126,42 L140,42 L150,32 L132,32 Z" fill="${c.accent}" opacity="0.85"/>
        <rect x="150" y="22" width="13" height="10" rx="1" fill="#1d1d1f"/>
        <rect x="152" y="18" width="2" height="6" fill="#48484a"/>
        <rect x="155" y="18" width="2" height="6" fill="#48484a"/>
        <rect x="158" y="18" width="2" height="6" fill="#48484a"/>
        <circle cx="40" cy="55" r="9" fill="#1c1c1e"/>
        <circle cx="40" cy="55" r="3" fill="#48484a"/>
        <circle cx="166" cy="52" r="14" fill="#1c1c1e"/>
        <circle cx="166" cy="52" r="5" fill="#48484a"/>
      </svg>
    `;
  }

  // -------------------- Setup screen --------------------
  function renderCarCards() {
    $.carCards.innerHTML = D.CARS.map(car => `
      <button class="car-card" data-car="${car.id}" data-selected="${car.id === selected.car}"
              style="--card-glow: ${car.colors.accent}40;">
        <div class="car-card-name">
          <span>${car.name}</span>
          <span class="car-card-tag">${car.tag}</span>
        </div>
        ${smallCarSvg(car)}
        <div class="car-card-desc">${car.desc}</div>
        <div class="car-stats">
          <div class="car-stat-row"><span>V max</span><div class="car-stat-bar"><span style="width:${car.stats.topSpeed*100}%"></span></div></div>
          <div class="car-stat-row"><span>Accel</span><div class="car-stat-bar"><span style="width:${car.stats.accel*100}%"></span></div></div>
          <div class="car-stat-row"><span>Tolér.</span><div class="car-stat-bar"><span style="width:${car.stats.forgive*100}%"></span></div></div>
        </div>
      </button>
    `).join('');
    $.carCards.querySelectorAll('.car-card').forEach(card => {
      card.addEventListener('click', () => {
        selected.car = card.dataset.car;
        saveSelected();
        $.carCards.querySelectorAll('.car-card').forEach(c => c.dataset.selected = (c === card));
        if (A.tap) A.tap();
      });
    });
  }
  function renderDifficultyControl() {
    $.diffSegments.innerHTML = D.DIFFICULTIES.map(d => `
      <button class="seg-btn" data-diff="${d.id}" aria-pressed="${d.id === selected.difficulty}">${d.name}</button>
    `).join('');
    $.diffSegments.querySelectorAll('.seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        selected.difficulty = btn.dataset.diff;
        saveSelected();
        $.diffSegments.querySelectorAll('.seg-btn').forEach(b => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
        $.diffDesc.textContent = D.diff(selected.difficulty).desc;
        if (A.tap) A.tap();
      });
    });
    $.diffDesc.textContent = D.diff(selected.difficulty).desc;
  }

  // -------------------- Career rendering --------------------
  function renderCareer() {
    const c = getCareer();
    const wins = c.results.filter(r => r && r.win).length;
    const winTimes = c.results.filter(r => r && r.win).map(r => r.time);
    const bestT = winTimes.length ? Math.min(...winTimes).toFixed(2) + 's' : '—';

    $.careerCurrent.textContent = Math.min(c.current, 5);
    $.careerWins.textContent = wins;
    $.careerBest.textContent = bestT;

    $.careerRounds.innerHTML = D.CHAMPIONSHIP.map((round, idx) => {
      const result = c.results[idx];
      let status = 'locked';
      if (result) status = result.win ? 'won' : 'lost';
      else if (idx + 1 === c.current && c.current <= 5) status = 'next';

      const timeStr = result ? `${result.time.toFixed(2)}s` : '';
      const cls = result ? (result.win ? 'win' : 'lose') : '';

      return `
        <div class="round-card" data-status="${status}">
          <div class="round-num">${result ? (result.win ? '✓' : '✕') : (idx + 1)}</div>
          <div class="round-info">
            <div class="round-name">${round.name}</div>
            <div class="round-opp">vs ${round.opponent}</div>
          </div>
          <div class="round-time ${cls}">${timeStr}</div>
        </div>
      `;
    }).join('');

    if (c.current > 5) {
      $.btnCareerStart.disabled = false;
      $.btnCareerStart.textContent = wins === 5 ? 'Champion 🏆 Recommencer' : 'Recommencer';
    } else {
      $.btnCareerStart.disabled = false;
      $.btnCareerStart.textContent = c.current === 1 && wins === 0 && c.results.length === 0
        ? 'Lancer le championnat'
        : `Lancer l'étape ${c.current}`;
    }
  }
  function startCareerRound() {
    const c = getCareer();
    if (c.current > 5) {
      saveCareer({ current: 1, results: [] });
      renderCareer();
      return;
    }
    const round = D.CHAMPIONSHIP[c.current - 1];
    startRace({
      mode: 'career',
      careerRound: c.current,
      diffOverride: round.diffOverride,
    });
  }
  function recordCareerResult(win, time) {
    const c = getCareer();
    c.results[c.current - 1] = { win, time };
    c.current = c.current + 1;
    saveCareer(c);
    if (c.current > 5 && c.results.filter(r => r && r.win).length === 5) {
      unlockAchievement('champion');
    }
  }

  // -------------------- Stats rendering --------------------
  function renderStats() {
    const best = lsGet(STORAGE.bestTime);
    const bestSpeed = lsGet(STORAGE.bestTopSpeed);
    const bestReact = lsGet(STORAGE.bestReaction);
    const bestPerf = lsGet(STORAGE.bestPerfects);

    $.recordsGrid.innerHTML = `
      <div class="record">
        <span class="record-label">Meilleur temps</span>
        <span class="record-value">${best != null ? best.toFixed(2) + 's' : '—'}</span>
        <span class="record-sub">Quart de mile</span>
      </div>
      <div class="record">
        <span class="record-label">V. de pointe</span>
        <span class="record-value">${bestSpeed != null ? fmtSpeed(bestSpeed) + ' ' + speedUnit() : '—'}</span>
        <span class="record-sub">Trap speed</span>
      </div>
      <div class="record">
        <span class="record-label">Réaction</span>
        <span class="record-value">${bestReact != null ? bestReact.toFixed(3) + 's' : '—'}</span>
        <span class="record-sub">Au feu vert</span>
      </div>
      <div class="record">
        <span class="record-label">Passages parfaits</span>
        <span class="record-value">${bestPerf != null ? bestPerf : '—'}</span>
        <span class="record-sub">Record en course</span>
      </div>
    `;

    const unlocked = getAchievements();
    $.achCounter.textContent = `${unlocked.length} / ${D.ACHIEVEMENTS.length}`;
    $.achievementsGrid.innerHTML = D.ACHIEVEMENTS.map(a => `
      <div class="achievement" data-unlocked="${unlocked.includes(a.id)}">
        <div class="ach-icon">${a.icon}</div>
        <div class="ach-text">
          <div class="ach-name">${a.name}</div>
          <div class="ach-desc">${a.desc}</div>
        </div>
      </div>
    `).join('');

    const hist = getHistory();
    if (hist.length === 0) {
      $.historyList.innerHTML = '<div class="history-empty">Pas encore de course terminée.</div>';
    } else {
      $.historyList.innerHTML = hist.map(h => {
        const carName = D.car(h.car).name;
        const diffName = D.diff(h.difficulty).name;
        const modeLabel = h.mode === 'career' ? `Champ. R${h.round}` : `Quick · ${diffName}`;
        return `
          <div class="history-row">
            <span class="history-result ${h.win ? 'win' : 'lose'}"></span>
            <div class="history-meta">
              <span class="history-meta-name">${carName}</span>
              <span class="history-meta-sub">${modeLabel}</span>
            </div>
            <div class="history-time">${h.time.toFixed(2)}s</div>
            <div class="history-time" style="color:var(--label-tertiary);font-size:11px">vs ${h.aiTime.toFixed(2)}s</div>
          </div>
        `;
      }).join('');
    }
  }

  // -------------------- Settings --------------------
  function applySettings() {
    A.setEnabled(settings.sound);
    $.toggleSound.setAttribute('aria-checked', settings.sound ? 'true' : 'false');
    $.unitsSegments.querySelectorAll('.seg-btn').forEach(b => {
      b.setAttribute('aria-pressed', b.dataset.units === settings.units ? 'true' : 'false');
    });
    if ($.hudSpeedUnit) $.hudSpeedUnit.textContent = speedUnit();
    if ($.hudDistanceUnit) $.hudDistanceUnit.textContent = fmtTrack();
  }
  function bindSettings() {
    $.toggleSound.addEventListener('click', () => {
      settings.sound = !settings.sound;
      saveSettings();
      applySettings();
      if (settings.sound) A.unlock();
    });
    $.unitsSegments.querySelectorAll('.seg-btn').forEach(b => {
      b.addEventListener('click', () => {
        settings.units = b.dataset.units;
        saveSettings();
        applySettings();
        if (A.tap) A.tap();
      });
    });
    $.btnResetAll.addEventListener('click', () => {
      if (!confirm('Réinitialiser tous les records, succès, championnat et historique ?')) return;
      [STORAGE.bestTime, STORAGE.bestTopSpeed, STORAGE.bestReaction, STORAGE.bestPerfects,
       STORAGE.achievements, STORAGE.history, STORAGE.career, STORAGE.carsRaced]
        .forEach(k => localStorage.removeItem(k));
      refreshMenuPills();
      if (A.beep) A.beep(220, 0.3, 0.2);
    });
  }

  // -------------------- Menu pills --------------------
  function refreshMenuPills() {
    const best = lsGet(STORAGE.bestTime);
    if (best != null) {
      $.bestPill.hidden = false;
      $.bestTime.textContent = best.toFixed(2) + 's';
    } else {
      $.bestPill.hidden = true;
    }
    const c = getCareer();
    const wins = c.results.filter(r => r && r.win).length;
    if (c.current > 1 || wins > 0) {
      $.careerPill.hidden = false;
      $.careerProgress.textContent = `${wins} / 5`;
    } else {
      $.careerPill.hidden = true;
    }
    const unlocked = getAchievements();
    $.achCount.textContent = `${unlocked.length} / ${D.ACHIEVEMENTS.length}`;
  }

  // -------------------- RPM zone --------------------
  function applyShiftZoneFor(car) {
    const baseStart = CONFIG.shiftZoneStart;
    const baseEnd = CONFIG.shiftZoneEnd;
    const center = (baseStart + baseEnd) / 2;
    const half = (baseEnd - baseStart) / 2 * (car.mods.shiftZoneMul || 1);
    const start = Math.max(4500, center - half);
    const end = Math.min(8800, center + half);
    const startPct = (start / CONFIG.maxRpm) * 100;
    const endPct = (end / CONFIG.maxRpm) * 100;
    $.zoneShift.style.left = startPct + '%';
    $.zoneShift.style.width = (endPct - startPct) + '%';
    return { start, end, center, half };
  }

  // -------------------- Race lifecycle --------------------
  function startRace(opts = {}) {
    state = freshState(opts);
    state.phase = 'prestage';

    showScreen('race');
    renderPlayerCar(state.car);
    state.zone = applyShiftZoneFor(state.car);
    recordCarRaced(state.carId);

    resetCarPositions();
    $.tree.dataset.visible = 'false';
    $.tree.querySelectorAll('.tree-light').forEach(l => l.dataset.on = 'false');
    $.parachutePlayer.classList.remove('deployed');
    $.smokePlayer.dataset.active = 'false';
    $.smokeAi.dataset.active = 'false';
    $.track.classList.add('race-running');
    $.heatFill.style.width = '0%';
    $.heatPct.textContent = '0';
    $.shiftToast.className = 'shift-toast';
    $.btnShift.classList.remove('in-zone');

    A.unlock();
    updateTrackDims();

    setPhaseBanner('PRÉ-STAGE');
    $.btnShiftLabel.textContent = 'Maintiens';

    setTimeout(() => beginBurnout(), 1400);
  }

  function setPhaseBanner(text) {
    if (text) {
      const span = $.phaseBanner.querySelector('.phase-text');
      if (span) span.textContent = text;
      $.phaseBanner.dataset.show = 'true';
    } else {
      $.phaseBanner.dataset.show = 'false';
    }
  }

  function resetCarPositions() {
    $.carPlayer.style.left = '6%';
    $.carAi.style.left = '6%';
    $.carPlayer.style.transform = '';
    $.carAi.style.transform = 'scale(0.9)';
  }

  // -------------------- Phase: Burnout --------------------
  function beginBurnout() {
    state.phase = 'burnout';
    setPhaseBanner('BURNOUT — maintiens pour chauffer');
    $.burnoutOverlay.dataset.show = 'true';
    $.btnShiftLabel.textContent = 'Maintiens';
  }
  function startBurnoutHold() {
    if (state.phase !== 'burnout' || state.burnoutHolding) return;
    state.burnoutHolding = true;
    state.burnoutHoldStart = performance.now();
    $.smokePlayer.dataset.active = 'true';
    A.startEngine();
    if (A.tireSquech) A.tireSquech();
    startBurnoutLoop();
  }
  function stopBurnoutHold() {
    if (state.phase !== 'burnout' || !state.burnoutHolding) return;
    state.burnoutHolding = false;
    $.smokePlayer.dataset.active = 'false';
    state.burnoutFinalHeat = state.burnoutHeat;
    finishBurnout();
  }
  function skipBurnout() {
    if (state.phase !== 'burnout') return;
    state.burnoutSkipped = true;
    state.burnoutFinalHeat = 0;
    state.burnoutHolding = false;
    $.smokePlayer.dataset.active = 'false';
    finishBurnout();
  }
  function finishBurnout() {
    $.burnoutOverlay.dataset.show = 'false';
    const heat = state.burnoutFinalHeat || 0;
    // Base grip from heat. Car's gripBase shifts the floor (better cars handle cold tires better).
    const heatGrip = computeGripFromHeat(heat);
    const carFloor = state.car.mods.gripBase || 0.78;
    // The car floor sets minimum cold-tire grip: torque cars rarely lose grip
    state.gripMul = Math.max(heatGrip, carFloor + (heatGrip - 0.92) * 0.5);
    setPhaseBanner('STAGING');
    setTimeout(beginStaging, 600);
  }
  function computeGripFromHeat(heat) {
    if (heat >= 75 && heat <= 93) return 1.20;
    if (heat > 93 && heat <= 100) return 1.10;
    if (heat >= 50 && heat < 75) return 1.05;
    if (heat >= 30 && heat < 50) return 0.98;
    if (heat > 100) return Math.max(0.85, 1.20 - (heat - 100) * 0.02);
    return 0.92;
  }
  function gripLabel(heat) {
    if (heat >= 75 && heat <= 93) return 'PARFAIT';
    if (heat > 93 && heat <= 100) return 'OPTIMAL';
    if (heat >= 50 && heat < 75) return 'CORRECT';
    if (heat >= 30 && heat < 50) return 'TIÈDE';
    if (heat > 100) return 'SURCHAUFFE';
    return 'FROID';
  }

  // -------------------- Phase: Staging --------------------
  function beginStaging() {
    state.phase = 'staging';
    $.tree.dataset.visible = 'true';
    const lights = $.tree.querySelectorAll('.tree-light');
    lights.forEach(l => l.dataset.on = 'false');

    setTimeout(() => { lights[0].dataset.on = 'true'; if (A.beep) A.beep(660, 0.06, 0.12); }, 400);
    setTimeout(() => { lights[1].dataset.on = 'true'; if (A.beep) A.beep(660, 0.06, 0.12); }, 900);
    setTimeout(() => beginTree(), 1500);
  }

  // -------------------- Phase: Tree --------------------
  function beginTree() {
    setPhaseBanner('READY');
    const lights = $.tree.querySelectorAll('.tree-light');
    const stagger = 500;

    setTimeout(() => { lights[2].dataset.on = 'true'; A.tick(); }, stagger * 1);
    setTimeout(() => { lights[3].dataset.on = 'true'; A.tick(); }, stagger * 2);
    setTimeout(() => { lights[4].dataset.on = 'true'; A.tick(); }, stagger * 3);

    setTimeout(() => {
      lights[2].dataset.on = 'false';
      lights[3].dataset.on = 'false';
      lights[4].dataset.on = 'false';
      lights[5].dataset.on = 'true';
      A.go();

      const now = performance.now();
      state.phase = 'running';
      state.lightsAt = now;
      state.startedAt = now;
      state.lastFrame = now;

      const launchMs = state.ai_def.launchMin + Math.random() * (state.ai_def.launchMax - state.ai_def.launchMin);
      state.ai.launchAt = now + launchMs;
      state.ai.nextShiftAt = pickAiShift();

      setPhaseBanner('GO !');
      setTimeout(() => setPhaseBanner(''), 800);
      $.btnShiftLabel.textContent = 'Launch';

      setTimeout(() => {
        $.tree.dataset.visible = 'false';
        lights.forEach(l => l.dataset.on = 'false');
      }, 700);

      requestAnimationFrame(loop);
    }, stagger * 3 + 400);
  }

  function pickAiShift() {
    const r = Math.random();
    const aid = state.ai_def;
    const center = state.zone.center;
    if (r < aid.skill) {
      if (Math.random() < aid.perfect) return center;
      return state.zone.start + Math.random() * (state.zone.end - state.zone.start);
    } else {
      if (Math.random() < 0.5) return state.zone.start - 600 - Math.random() * 800;
      return state.zone.end + 100 + Math.random() * 400;
    }
  }

  // -------------------- Action handler --------------------
  function attemptAction() {
    if (!state) return;

    if (state.phase === 'burnout') {
      if (!state.burnoutHolding) startBurnoutHold();
      return;
    }

    if (state.phase === 'staging') {
      if (!state.jumped) {
        state.jumped = true;
        flashToast('FAUX DÉPART', 'late');
        if (A.fail) A.fail();
      }
      return;
    }

    if (state.phase !== 'running') return;

    if (state.gear === 0) {
      const reaction = (performance.now() - state.lightsAt) / 1000;
      state.reactionTime = reaction;
      state.gear = 1;

      let label, kind, boost = 1;
      if (reaction < 0.15) { label = 'LAUNCH PARFAIT'; kind = 'perfect'; boost = 1.18; }
      else if (reaction < 0.30) { label = 'BON LAUNCH'; kind = 'good'; boost = 1.08; }
      else if (reaction < 0.55) { label = 'LAUNCH'; kind = 'good'; boost = 1.0; }
      else { label = 'RÉACTION LENTE'; kind = 'early'; boost = 0.92; }

      boost *= state.gripMul;

      if (state.gripMul < 0.95) {
        $.smokePlayer.dataset.active = 'true';
        state.wheelspinUntil = performance.now() + 600;
        if (A.tireSquech) A.tireSquech();
        setTimeout(() => { $.smokePlayer.dataset.active = 'false'; }, 700);
      }

      state.rpm = 1800;
      state.shiftBoost = boost;
      state.shiftBoostUntil = performance.now() + 1200;
      flashToast(label, kind);
      triggerExhaust($.exhaustPlayer);
      A.shift(kind);
      return;
    }

    if (state.gear >= CONFIG.gears.length) {
      flashToast('DERNIÈRE', 'good');
      return;
    }
    const cur = state.rpm;
    const z = state.zone;
    let quality;
    if (cur < z.start) quality = 'early';
    else if (cur > CONFIG.redlineRpm) quality = 'late';
    else {
      const dist = Math.abs(cur - z.center);
      if (dist <= CONFIG.perfectMargin) quality = 'perfect';
      else if (cur >= z.start && cur <= z.end) quality = 'good';
      else quality = 'late';
    }

    const q = CONFIG.shiftQuality[quality];
    state.shifts.push({ gear: state.gear, quality, rpm: cur });
    if (quality === 'perfect') state.perfects++;

    state.shiftBoost = q.boost;
    state.shiftBoostUntil = performance.now() + 1000;
    state.gear += 1;
    state.rpm = q.rpmAfter;

    flashToast(q.label, quality);
    triggerExhaust($.exhaustPlayer);
    A.shift(quality);
  }

  function flashToast(label, kind) {
    $.shiftToast.textContent = label;
    $.shiftToast.className = 'shift-toast';
    void $.shiftToast.offsetWidth;
    $.shiftToast.classList.add('show', kind);
  }
  function triggerExhaust(node) {
    node.classList.remove('firing');
    void node.offsetWidth;
    node.classList.add('firing');
  }

  // -------------------- Game loop --------------------
  function loop(now) {
    if (!state || state.phase !== 'running') return;

    const dt = Math.min(0.05, (now - state.lastFrame) / 1000);
    state.lastFrame = now;

    // Player physics
    if (state.gear > 0 && state.gear <= CONFIG.gears.length) {
      const g = CONFIG.gears[state.gear - 1];
      const rpmRate = g.rpmRate * (state.car.mods.rpmRateMul || 1);
      state.rpm += rpmRate * dt;

      if (state.rpm > CONFIG.maxRpm) {
        state.rpm = CONFIG.maxRpm;
        state.overRevTime += dt;
      } else {
        state.overRevTime = Math.max(0, state.overRevTime - dt * 0.5);
      }

      const rpmFactor = Math.min(state.rpm / CONFIG.maxRpm, 1);
      const carTopMul = state.car.mods.topSpeedMul || 1;
      let targetSpeed = rpmFactor * g.maxSpeed * carTopMul;
      if (now < state.shiftBoostUntil) targetSpeed *= state.shiftBoost;
      if (now < state.wheelspinUntil) targetSpeed *= 0.65;

      const overRevPenalty = Math.max(0, 1 - state.overRevTime * CONFIG.redlineDamagePerSec * 0.4);
      const accelRate = state.speed < targetSpeed ? 8 + state.gear * 1.2 : 12;
      state.speed += (targetSpeed * overRevPenalty - state.speed) * Math.min(1, dt * accelRate);
      if (state.speed < 0) state.speed = 0;
    }

    state.distance += (state.speed / 3.6) * dt;
    state.topSpeed = Math.max(state.topSpeed, state.speed);

    // Splits
    for (const sp of CONFIG.splits) {
      if (!state.splits[sp.key] && state.distance >= sp.metersFromStart) {
        state.splits[sp.key] = {
          time: (now - state.startedAt) / 1000,
          speed: state.speed,
        };
      }
    }

    // AI physics
    const ai = state.ai;
    if (ai.gear === 0 && now >= ai.launchAt) {
      ai.gear = 1;
      ai.rpm = 1800;
      const r = Math.random();
      if (r < state.ai_def.perfect) { ai.shiftBoost = 1.16; ai.shiftBoostUntil = now + 1100; }
      else if (r < state.ai_def.skill) { ai.shiftBoost = 1.05; ai.shiftBoostUntil = now + 800; }
      triggerExhaust($.exhaustAi);
    }
    if (ai.gear > 0 && ai.gear <= CONFIG.gears.length && ai.finishTime == null) {
      const g = CONFIG.gears[ai.gear - 1];
      ai.rpm += g.rpmRate * dt;
      if (ai.rpm > CONFIG.maxRpm) ai.rpm = CONFIG.maxRpm;

      if (ai.gear < CONFIG.gears.length && ai.rpm >= ai.nextShiftAt) {
        let q = 'good';
        if (ai.rpm < state.zone.start) q = 'early';
        else if (ai.rpm > CONFIG.redlineRpm) q = 'late';
        else if (Math.abs(ai.rpm - state.zone.center) <= CONFIG.perfectMargin) q = 'perfect';
        const qq = CONFIG.shiftQuality[q];
        ai.shiftBoost = qq.boost;
        ai.shiftBoostUntil = now + 1000;
        ai.gear += 1;
        ai.rpm = qq.rpmAfter;
        ai.nextShiftAt = pickAiShift();
        triggerExhaust($.exhaustAi);
      }

      const rpmFactor = Math.min(ai.rpm / CONFIG.maxRpm, 1);
      let targetSpeed = rpmFactor * g.maxSpeed * ai.speedMul;
      if (now < ai.shiftBoostUntil) targetSpeed *= ai.shiftBoost;
      const accelRate = ai.speed < targetSpeed ? 8 + ai.gear * 1.2 : 12;
      ai.speed += (targetSpeed - ai.speed) * Math.min(1, dt * accelRate);
      if (ai.speed < 0) ai.speed = 0;
    }
    if (ai.finishTime == null) ai.distance += (ai.speed / 3.6) * dt;

    // Finish
    if (state.distance >= CONFIG.raceDistance && state.finishTime == null) {
      state.finishTime = (now - state.startedAt) / 1000;
      if (state.jumped) state.finishTime += 0.5;
      if (state.splits.quarter) state.splits.quarter.speed = state.speed;
      $.parachutePlayer.classList.add('deployed');
      if (A.crowd) A.crowd();
    }
    if (ai.distance >= CONFIG.raceDistance && ai.finishTime == null) {
      ai.finishTime = (now - state.startedAt) / 1000;
    }

    if (A.updateEngine) A.updateEngine(state.rpm, CONFIG.maxRpm);

    render(now);

    const elapsed = (now - state.startedAt) / 1000;
    if ((state.finishTime != null && ai.finishTime != null) || elapsed > 30) {
      state.phase = 'finished';
      A.stopEngine();
      setTimeout(showResults, 1100);
      return;
    }

    requestAnimationFrame(loop);
  }

  // -------------------- Render --------------------
  let lastTextUpdate = 0;
  function render(now) {
    const rpmPct = Math.min(100, (state.rpm / CONFIG.maxRpm) * 100);
    $.rpmFill.style.width = rpmPct + '%';

    const inZone = state.rpm >= state.zone.start && state.rpm <= state.zone.end;
    $.btnShift.classList.toggle('in-zone', inZone && state.phase === 'running' && state.gear > 0);

    // Throttle text updates to ~10Hz to avoid 60fps reflows on text
    const updateText = (now - lastTextUpdate) > 90;
    if (updateText) {
      lastTextUpdate = now;
      $.rpmValue.textContent = Math.round(state.rpm).toLocaleString();
      if (state.gear > 0 && state.phase === 'running') {
        $.btnShiftLabel.textContent = state.gear < CONFIG.gears.length ? 'Vitesse +' : 'En 6e';
      }
      $.hudSpeed.textContent = fmtSpeed(state.speed);
      $.hudGear.textContent = state.gear === 0 ? 'N' : CONFIG.gears[state.gear - 1].name;
      $.hudTime.textContent = (state.phase === 'running'
        ? ((now - state.startedAt) / 1000)
        : (state.finishTime ?? 0)).toFixed(2);
      $.hudDistance.textContent = fmtDistance(Math.min(CONFIG.raceDistance, state.distance));
    }

    $.speedLines.classList.toggle('visible', state.speed > 180);

    state.trackOffset -= state.speed * 0.4;
    if (state.trackOffset < -210) state.trackOffset += 210;
    $.trackLines.style.backgroundPositionX = state.trackOffset + 'px';

    const trackWidth = trackDims.width || 600;
    const startX = trackWidth * 0.06;
    const finishX = trackWidth * 0.92;
    const span = finishX - startX;

    const leaderDist = Math.max(state.distance, state.ai.distance);
    const leaderProgress = Math.min(1, leaderDist / CONFIG.raceDistance);
    const playerProgress = Math.min(1, state.distance / CONFIG.raceDistance);
    const aiProgress = Math.min(1, state.ai.distance / CONFIG.raceDistance);

    const camTarget = 0.82;
    const cam = Math.max(0, leaderProgress - camTarget);
    const px = startX + Math.max(0, playerProgress - cam) * span;
    const ax = startX + Math.max(0, aiProgress - cam) * span;

    $.carPlayer.style.left = px + 'px';
    $.carAi.style.left = ax + 'px';

    if (state.speed > 250) {
      const sx = (Math.random() - 0.5) * 1.2;
      const sy = (Math.random() - 0.5) * 1.2;
      $.carPlayer.style.transform = `translate(${sx}px, ${sy}px)`;
    } else {
      $.carPlayer.style.transform = '';
    }
  }

  // -------------------- Burnout heat tick (on-demand) --------------------
  let burnoutRafId = null;
  function burnoutTick() {
    if (!state || state.phase !== 'burnout' || !state.burnoutHolding) {
      burnoutRafId = null;
      return; // stop scheduling
    }
    const elapsed = (performance.now() - state.burnoutHoldStart) / 1000;
    state.burnoutHeat = Math.min(120, elapsed * 35);
    $.heatFill.style.width = Math.min(100, state.burnoutHeat) + '%';
    $.heatPct.textContent = Math.round(state.burnoutHeat);
    if (A.updateEngine) A.updateEngine(2000 + Math.min(5000, elapsed * 1500), CONFIG.maxRpm);
    burnoutRafId = requestAnimationFrame(burnoutTick);
  }
  function startBurnoutLoop() {
    if (burnoutRafId == null) burnoutRafId = requestAnimationFrame(burnoutTick);
  }

  // -------------------- Results --------------------
  function showResults() {
    showScreen('results');
    A.stopEngine();

    const pTime = state.finishTime ?? 99.99;
    const aTime = state.ai.finishTime ?? 99.99;
    const won = pTime < aTime;

    $.badge.textContent = won ? 'VICTOIRE' : 'DÉFAITE';
    $.badge.classList.toggle('lose', !won);

    $.resultsTime.innerHTML = pTime.toFixed(2) + '<span class="results-unit">s</span>';

    if (state.jumped) {
      $.resultsMeta.textContent = 'Faux départ — pénalité de 0,5 s';
    } else {
      const diff = (pTime - aTime).toFixed(2);
      $.resultsMeta.textContent = won
        ? `${Math.abs(parseFloat(diff)).toFixed(2)} s d'avance sur l'adversaire`
        : `${diff} s de retard sur l'adversaire`;
    }

    // Splits table
    Object.keys($.splitRows).forEach(key => {
      const row = $.splitRows[key];
      const split = state.splits[key];
      const tCell = row.querySelector('.split-t');
      const vCell = row.querySelector('.split-v');
      if (split) {
        tCell.textContent = split.time.toFixed(3) + 's';
        vCell.textContent = fmtSpeed(split.speed) + ' ' + speedUnit();
      } else {
        tCell.textContent = '—';
        vCell.textContent = '—';
      }
    });

    $.statReaction.textContent = state.reactionTime > 0 ? state.reactionTime.toFixed(3) : '—';
    $.statPerfects.textContent = state.perfects;
    $.statBurnout.textContent = state.burnoutSkipped
      ? 'Sauté'
      : `${gripLabel(state.burnoutFinalHeat || 0)} (${Math.round(state.burnoutFinalHeat || 0)}%)`;
    $.statAitime.textContent = aTime.toFixed(2);

    // Persist records
    const prevBest = lsGet(STORAGE.bestTime, Infinity);
    if (won && !state.jumped && pTime < prevBest) lsSet(STORAGE.bestTime, pTime);
    const prevTop = lsGet(STORAGE.bestTopSpeed, 0);
    if (state.topSpeed > prevTop) lsSet(STORAGE.bestTopSpeed, state.topSpeed);
    const prevReact = lsGet(STORAGE.bestReaction, Infinity);
    if (state.reactionTime > 0 && state.reactionTime < prevReact && !state.jumped) {
      lsSet(STORAGE.bestReaction, state.reactionTime);
    }
    const prevPerf = lsGet(STORAGE.bestPerfects, 0);
    if (state.perfects > prevPerf) lsSet(STORAGE.bestPerfects, state.perfects);

    // History
    pushHistory({
      ts: Date.now(),
      mode: state.mode,
      round: state.careerRound,
      car: state.carId,
      difficulty: state.difficultyId,
      win: won && !state.jumped,
      time: pTime,
      aiTime: aTime,
      topSpeed: state.topSpeed,
      reaction: state.reactionTime,
      perfects: state.perfects,
    });

    // Achievements
    unlockAchievement('first_run');
    if (pTime < 7 && won && !state.jumped) unlockAchievement('sub_seven');
    if (state.perfects >= 5) unlockAchievement('all_perfect');
    if (state.reactionTime > 0 && state.reactionTime < 0.150) unlockAchievement('fast_react');
    if (state.topSpeed > 360) unlockAchievement('trap_king');
    if (state.difficultyId === 'legend' && won && !state.jumped) unlockAchievement('beat_legend');
    if (getCarsRaced().size >= D.CARS.length) unlockAchievement('collector');

    // Career update
    if (state.mode === 'career') {
      recordCareerResult(won && !state.jumped, pTime);
    }

    refreshMenuPills();
  }

  // -------------------- Inputs --------------------
  let spaceDown = false;
  document.addEventListener('keydown', (e) => {
    if ($.modal.dataset.open === 'true') {
      if (e.key === 'Escape') $.modal.dataset.open = 'false';
      return;
    }
    if (e.key === 'Escape' && state && (state.phase === 'running' || state.phase === 'burnout' || state.phase === 'staging' || state.phase === 'prestage')) {
      // Allow escape during race -> back to menu
      e.preventDefault();
      A.stopEngine();
      state = null;
      showScreen('menu');
      refreshMenuPills();
      return;
    }
    if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') {
      // Start from menu via space
      if (!state || state.phase === 'menu' || state.phase === 'finished') {
        if ($.menu.dataset.active === 'true') {
          e.preventDefault();
          $.btnQuickplay.click();
        }
        return;
      }
      e.preventDefault();
      if (state.phase === 'burnout') {
        if (!spaceDown) startBurnoutHold();
        spaceDown = true;
        return;
      }
      if (!e.repeat) attemptAction();
    }
  });
  document.addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.key === ' ') {
      if (state && state.phase === 'burnout' && spaceDown) stopBurnoutHold();
      spaceDown = false;
    }
  });

  $.btnShift.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state && state.phase === 'burnout') startBurnoutHold();
    else attemptAction();
  });
  $.btnShift.addEventListener('pointerup', (e) => {
    if (state && state.phase === 'burnout' && state.burnoutHolding) stopBurnoutHold();
  });
  $.btnShift.addEventListener('pointercancel', () => {
    if (state && state.phase === 'burnout' && state.burnoutHolding) stopBurnoutHold();
  });
  $.btnShift.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && state && state.phase === 'burnout' && state.burnoutHolding) stopBurnoutHold();
  });

  $.track.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.burnout-card') || e.target.closest('.btn-shift')) return;
    if (state && state.phase === 'burnout') startBurnoutHold();
    else if (state && (state.phase === 'staging' || state.phase === 'running')) attemptAction();
  });
  $.track.addEventListener('pointerup', () => {
    if (state && state.phase === 'burnout' && state.burnoutHolding) stopBurnoutHold();
  });

  $.btnSkipBurnout.addEventListener('click', (e) => {
    e.stopPropagation();
    skipBurnout();
  });

  // -------------------- Menu/Setup/Career/Stats wiring --------------------
  $.btnQuickplay.addEventListener('click', () => {
    A.unlock();
    showScreen('setup');
    renderCarCards();
    renderDifficultyControl();
  });
  $.btnGoRace.addEventListener('click', () => {
    A.unlock();
    startRace({ mode: 'quickplay' });
  });
  $.btnCareer.addEventListener('click', () => {
    A.unlock();
    showScreen('career');
    renderCareer();
  });
  $.btnCareerStart.addEventListener('click', () => {
    A.unlock();
    startCareerRound();
  });
  $.btnCareerReset.addEventListener('click', () => {
    if (confirm('Recommencer le championnat depuis le début ?')) {
      saveCareer({ current: 1, results: [] });
      renderCareer();
      refreshMenuPills();
    }
  });
  $.btnStats.addEventListener('click', () => {
    showScreen('stats');
    renderStats();
  });
  $.btnHowto.addEventListener('click', () => {
    $.modal.dataset.open = 'true';
  });
  $.modal.querySelectorAll('[data-close-modal]').forEach(b => {
    b.addEventListener('click', () => $.modal.dataset.open = 'false');
  });

  // Settings nav button
  document.querySelector('[data-nav="settings"]').addEventListener('click', () => {
    showScreen('settings');
  });

  // Back buttons
  document.querySelectorAll('[data-back]').forEach(btn => {
    btn.addEventListener('click', () => {
      A.stopEngine();
      state = null;
      showScreen(btn.dataset.back);
      refreshMenuPills();
    });
  });

  // Replay button: same mode/setup as last race
  $.btnReplay.addEventListener('click', () => {
    if (state && state.mode === 'career') {
      // career: show career screen for next round
      showScreen('career');
      renderCareer();
    } else {
      startRace({ mode: 'quickplay' });
    }
  });
  $.btnBackMenu.addEventListener('click', () => {
    state = null;
    showScreen('menu');
    refreshMenuPills();
  });

  // -------------------- Init --------------------
  applySettings();
  bindSettings();
  refreshMenuPills();
  applyShiftZoneFor(D.car(selected.car));
  updateTrackDims();
})();
