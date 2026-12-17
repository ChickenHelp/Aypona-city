/* ============================================================
   dashboard.js — widgets / clock / anomalies / footer stats
   ============================================================ */
(function () {
  'use strict';

  const MX = window.MX;

  /* ---------- CLOCK ---------- */
  const clockUtc  = MX.$('#clock-utc');
  const clockDate = MX.$('#clock-date');
  function tickClock() {
    const now = new Date();
    if (clockUtc)  clockUtc.textContent  = `${MX.formatTime(now)} UTC`;
    if (clockDate) clockDate.textContent = MX.formatDate(now);
  }
  tickClock();
  setInterval(tickClock, 1000);

  /* ---------- SOULS WIDGET ---------- */
  const soulsEl   = MX.$('#souls-value');
  const soulsDel  = MX.$('#souls-delta');
  const soulsBar  = MX.$('#souls-bar');
  const soulsLoad = MX.$('#souls-load');
  let souls = 8237491022;
  function tickSouls() {
    const dt = MX.randInt(-2400, 4200);
    souls += dt;
    if (soulsEl) {
      soulsEl.textContent = MX.formatLargeInt(souls);
      MX.flash(soulsEl);
    }
    if (soulsDel)
      soulsDel.textContent = `${dt >= 0 ? '+' : ''}${MX.formatLargeInt(dt)} / sec`;
    const pct = 95 + Math.random() * 4.5;
    if (soulsBar)  soulsBar.style.width = pct + '%';
    if (soulsLoad) soulsLoad.textContent = pct.toFixed(1) + '%';
  }
  tickSouls();
  setInterval(tickSouls, 1200);

  /* ---------- ENERGY + ECG ---------- */
  const energyEl  = MX.$('#energy-value');
  const energyDel = MX.$('#energy-delta');
  const ecgLine   = MX.$('#ecg-line');
  let energy = 3.821;
  const ECG_POINTS = 60;
  const ecgHist = new Array(ECG_POINTS).fill(20);

  function tickEnergy() {
    const dt = (Math.random() - 0.45) * 0.012;
    energy = Math.max(3.5, Math.min(4.2, energy + dt));
    if (energyEl) {
      energyEl.textContent = MX.formatFloat(energy, 3);
      MX.flash(energyEl);
    }
    if (energyDel)
      energyDel.textContent = `${dt >= 0 ? '+' : '−'}${Math.abs(dt).toFixed(3)} TW / cycle`;
  }
  tickEnergy();
  setInterval(tickEnergy, 1400);

  function tickEcg() {
    // simulated heartbeat-ish waveform
    let v = 20 + (Math.random() - 0.5) * 4;
    if (Math.random() < 0.12) v = 36 + Math.random() * 4;  // R-peak
    if (Math.random() < 0.06) v = 6  + Math.random() * 3;  // Q/S
    ecgHist.shift();
    ecgHist.push(v);
    if (ecgLine) {
      const w = 200;
      const step = w / (ECG_POINTS - 1);
      const points = ecgHist.map((p, i) => `${(i * step).toFixed(1)},${p.toFixed(1)}`).join(' ');
      ecgLine.setAttribute('points', points);
    }
  }
  setInterval(tickEcg, 80);

  /* ---------- ANOMALY INDEX + THREAT GAUGE ---------- */
  const anomalyEl    = MX.$('#anomaly-value');
  const anomalyDel   = MX.$('#anomaly-delta');
  const threatGauge  = MX.$('#threat-gauge');
  const threatMark   = MX.$('.threat-gauge-mark');
  const threatLabel  = MX.$('#threat-label');
  const panelMarker  = MX.$('.panel--anomalies .panel-marker');
  let anomalyIdx = 0.000;

  function tickAnomaly() {
    // small drift + occasional spikes
    let dt = (Math.random() - 0.5) * 0.04;
    if (Math.random() < 0.08) dt += MX.rand(0.1, 0.5);
    if (Math.random() < 0.06) dt -= MX.rand(0.05, 0.2);
    anomalyIdx = Math.max(0, Math.min(1, anomalyIdx * 0.85 + dt));
    if (anomalyEl) {
      anomalyEl.textContent = MX.formatFloat(anomalyIdx, 3);
      MX.flash(anomalyEl);
    }

    // delta phrase
    let phrase = 'RESONANCE STABLE';
    if (anomalyIdx > 0.7)      phrase = 'CRITICAL RESONANCE';
    else if (anomalyIdx > 0.4) phrase = 'ELEVATED · MONITORING';
    else if (anomalyIdx > 0.15)phrase = 'MINOR FLUCTUATION';
    if (anomalyDel) anomalyDel.textContent = phrase;

    // gauge fill (reverse direction — we mask from the right)
    if (threatGauge) threatGauge.style.transform = `scaleX(${1 - anomalyIdx})`;
    if (threatMark)  threatMark.style.left = (anomalyIdx * 100) + '%';

    // label
    let lvl = 'GREEN';
    if (anomalyIdx > 0.75)      lvl = 'CRITICAL';
    else if (anomalyIdx > 0.55) lvl = 'RED';
    else if (anomalyIdx > 0.35) lvl = 'AMBER';
    else if (anomalyIdx > 0.15) lvl = 'YELLOW';
    if (threatLabel) {
      threatLabel.textContent = lvl;
      threatLabel.classList.toggle('threat-critical', lvl === 'CRITICAL');
    }
    if (panelMarker) {
      panelMarker.style.color = lvl === 'CRITICAL' || lvl === 'RED'
        ? 'var(--red)'
        : (lvl === 'AMBER' ? 'var(--amber)' : 'var(--green)');
    }
  }
  setInterval(tickAnomaly, 1100);

  /* ---------- REALITY GRID ---------- */
  const realityGrid = MX.$('#reality-grid');
  const realityEl   = MX.$('#reality-value');
  if (realityGrid) {
    const total = 36;
    for (let i = 0; i < total; i++) {
      const cell = MX.el('div', { class: 'reality-cell' });
      cell.style.animationDelay = (Math.random() * 3) + 's';
      realityGrid.appendChild(cell);
    }
  }
  let integrity = 99.984;
  setInterval(() => {
    integrity = Math.max(99.5, Math.min(100, integrity + (Math.random() - 0.5) * 0.04));
    if (realityEl) {
      realityEl.textContent = integrity.toFixed(3);
      MX.flash(realityEl);
    }
  }, 1800);

  /* ---------- ANOMALY FEED ---------- */
  const anomalyList = MX.$('#anomaly-list');
  const MAX_ANO = 22;

  const ANO_BANK = [
    { sev: 'low',      msg: () => `unusual lag · pod ${MX.hexId(6)}` },
    { sev: 'low',      msg: () => `déjà-vu echo · ${MX.sector()}` },
    { sev: 'medium',   msg: () => `unbound dream loop · soul ${MX.soulId()}` },
    { sev: 'medium',   msg: () => `signal-bleed · ${MX.sector()} · ${MX.kana(3)}` },
    { sev: 'high',     msg: () => `REBEL probe · ${MX.sector()} · trace active` },
    { sev: 'high',     msg: () => `phantom packet · src ${MX.ipv4()}` },
    { sev: 'critical', msg: () => `ZION uplink suspected · ${MX.sector()}` },
    { sev: 'critical', msg: () => `unknown construct · payload ${MX.hexId(8)}` },
  ];

  const ICON_BY_SEV = { low: '·', medium: '△', high: '◆', critical: '✕' };

  function addAnomaly() {
    if (!anomalyList) return;
    const pick = MX.pick(ANO_BANK);
    const item = MX.el('li',
      { class: `anomaly-item anomaly-item--${pick.sev}` },
      MX.el('span', { class: 'anomaly-icon' }, ICON_BY_SEV[pick.sev]),
      MX.el('span', { class: 'anomaly-text' }, pick.msg()),
      MX.el('span', { class: 'anomaly-time' }, MX.formatTime()),
    );
    anomalyList.insertBefore(item, anomalyList.firstChild);
    while (anomalyList.children.length > MAX_ANO) {
      anomalyList.removeChild(anomalyList.lastChild);
    }
  }
  // seed a few
  for (let i = 0; i < 5; i++) addAnomaly();
  setInterval(addAnomaly, 2400);

  /* ---------- FOOTER STATS ---------- */
  const cpuBar = MX.$('#cpu-bar');
  const cpuVal = MX.$('#cpu-val');
  const memBar = MX.$('#mem-bar');
  const memVal = MX.$('#mem-val');
  const netBar = MX.$('#net-bar');
  const netVal = MX.$('#net-val');

  function tickFooter() {
    const cpu = 28 + Math.random() * 64;
    const mem = 41 + Math.random() * 38;
    const net = 12 + Math.random() * 88;
    if (cpuBar) cpuBar.style.width = cpu + '%';
    if (cpuVal) cpuVal.textContent = cpu.toFixed(0) + '%';
    if (memBar) memBar.style.width = mem + '%';
    if (memVal) memVal.textContent = mem.toFixed(0) + '%';
    if (netBar) netBar.style.width = net + '%';
    if (netVal) netVal.textContent = (net * 1.2).toFixed(1) + 'Gb/s';
  }
  tickFooter();
  setInterval(tickFooter, 1300);

  /* ---------- UPTIME ---------- */
  const uptimeEl = MX.$('#uptime-val');
  const startTs = Date.now() - MX.randInt(1, 9) * 86400000 * 30; // pretend up for weeks
  function tickUptime() {
    if (!uptimeEl) return;
    const diff = Math.floor((Date.now() - startTs) / 1000);
    const d = Math.floor(diff / 86400);
    const h = Math.floor((diff % 86400) / 3600);
    const m = Math.floor((diff % 3600) / 60);
    const s = diff % 60;
    uptimeEl.textContent =
      `${MX.pad(d, 3)}:${MX.pad(h)}:${MX.pad(m)}:${MX.pad(s)}`;
  }
  tickUptime();
  setInterval(tickUptime, 1000);

  /* ---------- FRAME COUNTER ---------- */
  const frameEl = MX.$('#frame-counter');
  let frame = 0;
  function tickFrame() {
    frame++;
    if (frameEl) frameEl.textContent = MX.formatLargeInt(frame);
    requestAnimationFrame(tickFrame);
  }
  requestAnimationFrame(tickFrame);

  /* ---------- expose ---------- */
  MX.dashboard = {
    bumpAnomaly: (delta = 0.25) => {
      anomalyIdx = Math.max(0, Math.min(1, anomalyIdx + delta));
    },
    spawnAnomaly: (severity, message) => {
      if (!anomalyList) return;
      const ICONS = { low: '·', medium: '△', high: '◆', critical: '✕' };
      const sev = ['low', 'medium', 'high', 'critical'].includes(severity) ? severity : 'medium';
      const item = MX.el('li',
        { class: `anomaly-item anomaly-item--${sev}` },
        MX.el('span', { class: 'anomaly-icon' }, ICONS[sev]),
        MX.el('span', { class: 'anomaly-text' }, String(message || '').slice(0, 100)),
        MX.el('span', { class: 'anomaly-time' }, MX.formatTime()),
      );
      anomalyList.insertBefore(item, anomalyList.firstChild);
      while (anomalyList.children.length > MAX_ANO) {
        anomalyList.removeChild(anomalyList.lastChild);
      }
      // Bump index for severity
      const bump = { low: 0.05, medium: 0.15, high: 0.30, critical: 0.50 }[sev];
      anomalyIdx = Math.min(1, anomalyIdx + bump);
    },
    setIntegrity: (value) => {
      const v = Math.max(95, Math.min(100, Number(value) || 99.9));
      integrity = v;
      if (realityEl) {
        realityEl.textContent = v.toFixed(3);
        MX.flash(realityEl);
      }
    },
  };
})();
