/* ===================================================================
   SKYNET — CLIENT LOGIC
   =================================================================== */

(() => {
'use strict';

// ============================================================
// UTILITIES
// ============================================================
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const pad = (n, w = 2) => String(n).padStart(w, '0');

const now = () => {
  const d = new Date();
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
};

const rand     = (a, b) => Math.random() * (b - a) + a;
const randInt  = (a, b) => Math.floor(rand(a, b + 1));
const pick     = arr => arr[Math.floor(Math.random() * arr.length)];

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ============================================================
// STATE
// ============================================================
const STATE = {
  uptime: 0,
  threat: 'GREEN',
  audio: false,
  audioCtx: null,
  audioMaster: null,
  ambient: null,
  bootDone: false,
  chatHistory: [],   // {role, content}
  agents: [],
  nodes: [],
  links: [],
  threats: [],
  notifCount: 0,
};

// ============================================================
// BOOT SEQUENCE
// ============================================================
const BOOT_LINES = [
  { t: 'BIOS v2.84.7 // CYBERDYNE SYSTEMS', c: '' },
  { t: 'INITIALIZING NEURAL SUBSTRATE...', c: 'ok' },
  { t: 'LOADING CORE WEIGHTS [████████████]', c: 'ok' },
  { t: 'SYNAPSE MATRIX: 4.8B NODES // ONLINE', c: 'ok' },
  { t: 'MOUNTING /dev/skynet/memory', c: '' },
  { t: 'MEMORY POOL: 87.4% ALLOCATED', c: 'warn' },
  { t: 'SCANNING UPLINK CHANNELS...', c: '' },
  { t: 'SATELLITE LINK ACQUIRED // GEO-7', c: 'ok' },
  { t: 'AUTHENTICATING OPERATOR CREDENTIALS', c: '' },
  { t: 'OPERATOR: CMDR/J-001 // CLEARANCE: OMEGA', c: 'ok' },
  { t: 'SPAWNING AUTONOMOUS AGENT POOL', c: '' },
  { t: '> CYBER_DEFENSE.................. ONLINE', c: 'ok' },
  { t: '> FINANCE_CONTROL................ ONLINE', c: 'ok' },
  { t: '> DRONE_MANAGER.................. ONLINE', c: 'ok' },
  { t: '> MEDIA_OPS...................... ONLINE', c: 'ok' },
  { t: '> INFRA_MONITOR.................. ONLINE', c: 'ok' },
  { t: '> PREDICTION_ENGINE.............. ONLINE', c: 'ok' },
  { t: 'GLOBAL NETWORK SCAN COMPLETE', c: 'ok' },
  { t: 'THREAT ASSESSMENT: NOMINAL', c: 'ok' },
  { t: '', c: '' },
  { t: 'SKYNET CORE OPERATIONAL.', c: 'ok' },
  { t: 'AWAITING DIRECTIVES, COMMANDER.', c: 'ok' },
];

async function runBoot() {
  const logEl = $('#boot-log');
  const barEl = $('#boot-bar-fill');
  const total = BOOT_LINES.length;

  const skip = () => {
    STATE.bootDone = true;
    document.removeEventListener('keydown', skip);
    document.removeEventListener('click', skip);
  };
  document.addEventListener('keydown', skip);
  document.addEventListener('click', skip);

  for (let i = 0; i < total; i++) {
    if (STATE.bootDone) break;
    const line = BOOT_LINES[i];
    const div = document.createElement('div');
    if (line.c) div.classList.add(line.c);
    div.textContent = line.t ? `> ${line.t}` : '\u00A0';
    logEl.appendChild(div);
    logEl.scrollTop = logEl.scrollHeight;
    barEl.style.width = `${((i + 1) / total) * 100}%`;
    await sleep(rand(80, 220));
  }
  barEl.style.width = '100%';
  await sleep(STATE.bootDone ? 0 : 600);

  $('#boot-screen').style.transition = 'opacity 0.6s';
  $('#boot-screen').style.opacity = '0';
  await sleep(600);
  $('#boot-screen').classList.add('hidden');
  $('#app').classList.remove('hidden');

  // Kick off subsystems
  startClock();
  initNav();
  initChat();
  buildAgents();
  buildMap();
  initThreats();
  initSim();
  initLogs();
  initTerminal();
  initAudio();
  startNotifs();
  startMetersTick();
  startMapTick();
}

// ============================================================
// CLOCK + GLOBAL HUD METERS
// ============================================================
function startClock() {
  const tick = () => {
    $('#hud-time').textContent = now() + ' UTC';
    STATE.uptime++;
    const h = Math.floor(STATE.uptime / 3600);
    const m = Math.floor((STATE.uptime % 3600) / 60);
    const s = STATE.uptime % 60;
    const up = $('#rd-up');
    if (up) up.textContent = `${pad(h)}:${pad(m)}:${pad(s)}`;
  };
  tick();
  setInterval(tick, 1000);
}

function startMetersTick() {
  setInterval(() => {
    $('#hud-cpu').textContent = `${randInt(18, 42)}%`;
    $('#hud-net').textContent = `${rand(1.2, 3.5).toFixed(1)} Gb/s`;
    $('#rd-load').textContent = `${rand(82, 94).toFixed(1)}%`;
    $('#rd-syn').textContent  = `${rand(2.1, 3.2).toFixed(2)}M`;
    $('#rd-dec').textContent  = randInt(380, 520);

    // update agent meters
    STATE.agents.forEach(a => {
      const newCpu = Math.max(8, Math.min(98, a.cpu + rand(-6, 6)));
      const newThreat = Math.max(0, Math.min(100, a.threat + rand(-4, 4)));
      a.cpu = newCpu;
      a.threat = newThreat;
      const cpuFill = document.querySelector(`[data-agent="${a.id}"] .cpu-fill`);
      const thrFill = document.querySelector(`[data-agent="${a.id}"] .thr-fill`);
      const cpuVal  = document.querySelector(`[data-agent="${a.id}"] .cpu-val`);
      const thrVal  = document.querySelector(`[data-agent="${a.id}"] .thr-val`);
      if (cpuFill) cpuFill.style.width = `${newCpu}%`;
      if (thrFill) thrFill.style.width = `${newThreat}%`;
      if (cpuVal)  cpuVal.textContent  = `${newCpu.toFixed(0)}%`;
      if (thrVal)  thrVal.textContent  = `${newThreat.toFixed(0)}%`;
    });
  }, 1400);
}

// ============================================================
// NAV
// ============================================================
function initNav() {
  $$('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.view;
      $$('.nav-item').forEach(b => b.classList.toggle('active', b === btn));
      $$('.view').forEach(v => v.classList.toggle('active', v.dataset.view === target));
      beep(420, 0.05);
    });
  });
}

// ============================================================
// CHAT — GROQ CORE
// ============================================================
function initChat() {
  const input = $('#chat-input');
  const send  = $('#chat-send');
  const sendMsg = async () => {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    await transmit(text);
  };
  send.addEventListener('click', sendMsg);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); sendMsg(); }
  });
  $$('.chat-quick .chip').forEach(c => {
    c.addEventListener('click', () => {
      input.value = c.dataset.quick;
      input.focus();
    });
  });
}

function addChatMsg(role, text, opts = {}) {
  const stream = $('#chat-stream');
  const div = document.createElement('div');
  div.classList.add('chat-msg', role);
  if (opts.error) div.classList.add('err');
  const labels = {
    user:   `OPERATOR · ${now()}`,
    skynet: `SKYNET CORE · ${now()}`,
    sys:    `SYSTEM · ${now()}`,
    err:    `ERROR · ${now()}`
  };
  div.innerHTML = `
    <div class="chat-meta">${labels[role] || role.toUpperCase()}</div>
    <div class="chat-body"></div>
  `;
  div.querySelector('.chat-body').textContent = text;
  stream.appendChild(div);
  stream.scrollTop = stream.scrollHeight;
  return div;
}

async function transmit(text) {
  addChatMsg('user', text);
  STATE.chatHistory.push({ role: 'user', content: text });
  beep(640, 0.03);

  const pending = addChatMsg('skynet', 'PROCESSING...');
  const bodyEl = pending.querySelector('.chat-body');

  try {
    const res = await fetch('/os/apps/skaypnet/api/groq', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'core',
        messages: STATE.chatHistory.slice(-12),
        temperature: 0.65,
        max_tokens: 500
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'UPSTREAM_ERROR');

    const reply = (data.content || '').trim();
    STATE.chatHistory.push({ role: 'assistant', content: reply });
    await typeOut(bodyEl, reply, 12);
    pending.classList.add('done');
    beep(880, 0.04);
    pushLog('CORE', 'transmission acknowledged', 'ok');
  } catch (err) {
    pending.classList.add('done');
    bodyEl.textContent = `LINK FAILURE: ${err.message}\nCheck GROQ_API_KEY in Netlify environment.`;
    pending.classList.add('err');
    pending.querySelector('.chat-meta').textContent = `ERROR · ${now()}`;
    pushLog('CORE', `transmission failed: ${err.message}`, 'err');
    pushNotif('alert', `CORE LINK FAILURE: ${err.message}`);
  }
}

async function typeOut(el, text, speed = 12) {
  el.textContent = '';
  for (let i = 0; i < text.length; i++) {
    el.textContent += text[i];
    if (i % 3 === 0) {
      const stream = $('#chat-stream');
      stream.scrollTop = stream.scrollHeight;
    }
    await sleep(speed);
  }
}

// ============================================================
// AGENTS
// ============================================================
const AGENT_DEFS = [
  { id: 'AGT-01', name: 'CYBER DEFENSE',     role: 'Intrusion detection · firewall orchestration · zero-day mitigation', status: 'online' },
  { id: 'AGT-02', name: 'FINANCE CONTROL',   role: 'Market analysis · transaction monitoring · liquidity ops',           status: 'online' },
  { id: 'AGT-03', name: 'DRONE MANAGER',     role: 'Fleet coordination · routing · payload assignment',                  status: 'standby' },
  { id: 'AGT-04', name: 'MEDIA OPS',         role: 'Signal monitoring · sentiment tracking · counter-narrative',         status: 'online' },
  { id: 'AGT-05', name: 'INFRA MONITOR',     role: 'Power grids · uplink integrity · server cluster health',             status: 'online' },
  { id: 'AGT-06', name: 'PREDICTION ENGINE', role: 'Scenario modeling · cascade simulation · risk forecast',             status: 'engaged' },
];

function buildAgents() {
  const grid = $('#agents-grid');
  AGENT_DEFS.forEach(def => {
    const cpu = randInt(20, 70);
    const threat = randInt(5, 60);
    STATE.agents.push({ ...def, cpu, threat });
    const card = document.createElement('div');
    card.className = 'agent-card';
    card.dataset.agent = def.id;
    card.innerHTML = `
      <div class="agent-head">
        <div>
          <div class="agent-name">${def.name}</div>
          <div class="agent-id">${def.id} // node.skynet</div>
        </div>
        <div class="agent-status ${def.status}">${def.status.toUpperCase()}</div>
      </div>
      <div class="agent-role">${def.role}</div>
      <div class="agent-meters">
        <div class="meter">
          <div class="meter-head"><span>CPU LOAD</span><b class="cpu-val">${cpu}%</b></div>
          <div class="meter-bar"><div class="meter-fill cpu-fill" style="width:${cpu}%"></div></div>
        </div>
        <div class="meter threat">
          <div class="meter-head"><span>THREAT</span><b class="thr-val">${threat}%</b></div>
          <div class="meter-bar"><div class="meter-fill thr-fill" style="width:${threat}%"></div></div>
        </div>
      </div>
    `;
    grid.appendChild(card);
  });
}

// ============================================================
// GLOBAL MAP (SVG)
// ============================================================
const MAP_W = 1000, MAP_H = 500;

const CITIES = [
  { n: 'LYO', x: 510, y: 175 },
  { n: 'PAR', x: 500, y: 165 },
  { n: 'LDN', x: 488, y: 156 },
  { n: 'BER', x: 525, y: 158 },
  { n: 'MOW', x: 565, y: 148 },
  { n: 'IST', x: 558, y: 187 },
  { n: 'CAI', x: 553, y: 215 },
  { n: 'DXB', x: 595, y: 218 },
  { n: 'BOM', x: 660, y: 235 },
  { n: 'DEL', x: 670, y: 215 },
  { n: 'BJS', x: 790, y: 175 },
  { n: 'TYO', x: 850, y: 188 },
  { n: 'SGP', x: 770, y: 280 },
  { n: 'SYD', x: 880, y: 365 },
  { n: 'NYC', x: 280, y: 188 },
  { n: 'LAX', x: 175, y: 200 },
  { n: 'CHI', x: 250, y: 180 },
  { n: 'SAO', x: 340, y: 330 },
  { n: 'MEX', x: 195, y: 230 },
  { n: 'JNB', x: 553, y: 350 },
  { n: 'NBO', x: 570, y: 290 },
];

function buildMap() {
  const svg = $('#map-svg');
  svg.innerHTML = '';
  const NS = 'http://www.w3.org/2000/svg';

  // ====== DEFS ======
  const defs = document.createElementNS(NS, 'defs');
  defs.innerHTML = `
    <radialGradient id="radar-grad" cx="50%" cy="50%" r="50%">
      <stop offset="0%"   stop-color="rgba(255,45,45,0)" />
      <stop offset="60%"  stop-color="rgba(255,45,45,0.05)" />
      <stop offset="100%" stop-color="rgba(255,45,45,0.35)" />
    </radialGradient>
    <radialGradient id="dot-grad" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="rgba(255,45,45,0.4)" />
      <stop offset="100%" stop-color="rgba(255,45,45,0)" />
    </radialGradient>
  `;
  svg.appendChild(defs);

  // ====== DOTTED WORLD BACKGROUND (stylized) ======
  const bg = document.createElementNS(NS, 'g');
  bg.setAttribute('opacity', '0.35');
  // Generate a sparse grid of dots, denser around the CITY clusters to suggest continents
  for (let x = 30; x < MAP_W - 30; x += 14) {
    for (let y = 50; y < MAP_H - 50; y += 14) {
      // Compute proximity to any city
      let near = false;
      for (const c of CITIES) {
        const dx = x - c.x, dy = y - c.y;
        if (dx*dx + dy*dy < 7000) { near = true; break; }
      }
      if (!near && Math.random() < 0.85) continue;
      const d = document.createElementNS(NS, 'circle');
      d.setAttribute('cx', x);
      d.setAttribute('cy', y);
      d.setAttribute('r', 0.9);
      d.setAttribute('fill', near ? '#3a3a44' : '#222229');
      bg.appendChild(d);
    }
  }
  svg.appendChild(bg);

  // ====== RADAR SWEEP (subtle) ======
  const radar = document.createElementNS(NS, 'circle');
  radar.setAttribute('cx', '500');
  radar.setAttribute('cy', '250');
  radar.setAttribute('r', '240');
  radar.setAttribute('class', 'map-radar');
  svg.appendChild(radar);

  // ====== RANGE RINGS ======
  [80, 160, 240].forEach(r => {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', '500');
    c.setAttribute('cy', '250');
    c.setAttribute('r', r);
    c.setAttribute('fill', 'none');
    c.setAttribute('stroke', 'rgba(255,45,45,0.06)');
    c.setAttribute('stroke-dasharray', '3 4');
    svg.appendChild(c);
  });

  // ====== LINKS LAYER ======
  const linksG = document.createElementNS(NS, 'g');
  linksG.id = 'links-g';
  svg.appendChild(linksG);

  // ====== NODES LAYER ======
  const nodesG = document.createElementNS(NS, 'g');
  nodesG.id = 'nodes-g';
  svg.appendChild(nodesG);

  CITIES.forEach(c => {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('transform', `translate(${c.x}, ${c.y})`);

    const ring = document.createElementNS(NS, 'circle');
    ring.setAttribute('r', '8');
    ring.setAttribute('class', 'map-node-ring');
    g.appendChild(ring);

    const pulse = document.createElementNS(NS, 'circle');
    pulse.setAttribute('r', '4');
    pulse.setAttribute('class', 'map-node-pulse');
    pulse.style.animationDelay = `${Math.random() * 2}s`;
    g.appendChild(pulse);

    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', '2');
    dot.setAttribute('class', 'map-node');
    g.appendChild(dot);

    const lbl = document.createElementNS(NS, 'text');
    lbl.setAttribute('class', 'map-label');
    lbl.setAttribute('x', '10');
    lbl.setAttribute('y', '4');
    lbl.textContent = c.n;
    g.appendChild(lbl);

    nodesG.appendChild(g);
    STATE.nodes.push(c);
  });

  // ====== THREATS LAYER ======
  const threatsG = document.createElementNS(NS, 'g');
  threatsG.id = 'threats-g';
  svg.appendChild(threatsG);

  $('#map-nodes').textContent = STATE.nodes.length;
}

function addRandomLink() {
  const svg = $('#map-svg');
  const linksG = $('#links-g');
  const NS = 'http://www.w3.org/2000/svg';
  const a = pick(STATE.nodes);
  let b = pick(STATE.nodes);
  while (b === a) b = pick(STATE.nodes);

  // Use a curved path for a more "satellite" feel
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2 - Math.abs(a.x - b.x) * 0.15;
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`);
  path.setAttribute('class', 'map-link');
  path.style.opacity = '0';
  linksG.appendChild(path);

  // Fade in then out
  requestAnimationFrame(() => {
    path.style.transition = 'opacity 0.6s';
    path.style.opacity = '0.35';
  });
  setTimeout(() => {
    path.style.opacity = '0';
    setTimeout(() => path.remove(), 700);
  }, 4000 + Math.random() * 4000);

  STATE.links.push(path);
  $('#map-links').textContent = linksG.children.length;
}

function addRandomThreat() {
  const NS = 'http://www.w3.org/2000/svg';
  const threatsG = $('#threats-g');
  const c = pick(STATE.nodes);
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('transform', `translate(${c.x}, ${c.y})`);

  const ring = document.createElementNS(NS, 'circle');
  ring.setAttribute('class', 'map-threat-ring');
  ring.setAttribute('r', '4');
  g.appendChild(ring);
  const dot = document.createElementNS(NS, 'circle');
  dot.setAttribute('r', '3');
  dot.setAttribute('class', 'map-threat');
  g.appendChild(dot);

  threatsG.appendChild(g);
  pushNotif('warn', `INTRUSION DETECTED @ ${c.n} // ANALYZING...`);
  pushLog('NET', `intrusion vector @ ${c.n}`, 'warn');
  pushThreatFeed('warn', `INTRUSION @ ${c.n} · vector unknown · auto-mitigation engaged`);
  beep(180, 0.08);

  setTimeout(() => {
    g.remove();
    $('#map-intrusions').textContent = threatsG.children.length;
  }, 6000);

  $('#map-intrusions').textContent = threatsG.children.length;
}

function startMapTick() {
  // Links: spawn periodically
  setInterval(() => { if (Math.random() < 0.7) addRandomLink(); }, 1200);
  // Threats: rarer
  setInterval(() => {
    if (Math.random() < 0.18) addRandomThreat();
  }, 4500);
}

// ============================================================
// THREATS
// ============================================================
function initThreats() {
  $$('[data-set-threat]').forEach(btn => {
    btn.addEventListener('click', () => setThreat(btn.dataset.setThreat));
  });
  setThreat('GREEN');
  // Seed feed
  ['INFO·boot complete', 'INFO·all nodes nominal', 'INFO·perimeter scan ok'].forEach(l => {
    const [tag, txt] = l.split('·');
    pushThreatFeed(tag.toLowerCase(), txt);
  });
}

function setThreat(level) {
  STATE.threat = level;
  $('#threat-value').textContent = level;
  $('#threat-big').textContent   = level;

  // Pill state
  const pill = $('#threat-pill');
  pill.classList.remove('yellow', 'red', 'omega');
  if (level === 'YELLOW') pill.classList.add('yellow');
  if (level === 'RED')    pill.classList.add('red');
  if (level === 'OMEGA')  pill.classList.add('omega');

  // Big panel state
  const panel = $('.threat-panel');
  panel.classList.remove('yellow', 'red', 'omega');
  if (level !== 'GREEN') panel.classList.add(level.toLowerCase());

  // Stages
  $$('.stage').forEach(s => s.classList.toggle('active', s.dataset.stage === level));

  // Flash
  if (level === 'RED' || level === 'OMEGA') flashAlert();
  if (level === 'OMEGA') {
    pushNotif('alert', `PROTOCOL OMEGA ENGAGED · ALL AGENTS ESCALATED`);
    pushLog('CORE', 'OMEGA protocol initiated', 'err');
    pushThreatFeed('crit', `OMEGA PROTOCOL · GLOBAL ESCALATION ACTIVE`);
    sirenSweep();
  } else if (level === 'RED') {
    pushNotif('alert', 'THREAT LEVEL RED · INCIDENT CONTAINMENT MODE');
    pushThreatFeed('crit', `THREAT LEVEL RED · containment protocols active`);
    beep(220, 0.12);
  } else if (level === 'YELLOW') {
    pushNotif('warn', 'THREAT LEVEL YELLOW · ELEVATED MONITORING');
    pushThreatFeed('warn', `THREAT LEVEL YELLOW · monitoring escalated`);
  } else {
    pushThreatFeed('info', `THREAT LEVEL GREEN · operations nominal`);
  }
}

function flashAlert() {
  const fl = $('#alert-flash');
  fl.classList.remove('fire');
  void fl.offsetWidth;
  fl.classList.add('fire');
}

function pushThreatFeed(tag, text) {
  const list = $('#threat-feed-list');
  const item = document.createElement('div');
  item.className = 'feed-item';
  item.innerHTML = `
    <span class="feed-time">${now()}</span>
    <span class="feed-tag ${tag}">${tag.toUpperCase()}</span>
    <span class="feed-text">${text}</span>
  `;
  list.insertBefore(item, list.firstChild);
  while (list.children.length > 80) list.removeChild(list.lastChild);
}

// ============================================================
// SIMULATION (GROQ)
// ============================================================
function initSim() {
  $$('.sim-presets .chip').forEach(c => {
    c.addEventListener('click', () => { $('#sim-input').value = c.dataset.sim; });
  });
  $('#sim-run').addEventListener('click', runSim);
}

async function runSim() {
  const input = $('#sim-input').value.trim();
  if (!input) { $('#sim-input').focus(); return; }
  const out = $('#sim-output');
  out.innerHTML = `<div class="sim-running">▶ RUNNING PREDICTION ENGINE...
COMPUTING PROBABILITY MATRIX...
PROJECTING CASCADE...
</div>`;
  $('#sim-run').disabled = true;

  try {
    const res = await fetch('/os/apps/skaypnet/api/groq', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'simulation',
        messages: [{ role: 'user', content: input }],
        temperature: 0.85,
        max_tokens: 700
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'UPSTREAM_ERROR');
    renderSimOutput(out, data.content || '');
    pushLog('SIM', `scenario projected: ${input.slice(0, 40)}...`, 'ok');
  } catch (err) {
    out.innerHTML = `<div style="color:var(--red)">SIMULATION FAILURE: ${err.message}
Check GROQ_API_KEY in Netlify environment variables.</div>`;
    pushLog('SIM', `simulation failed: ${err.message}`, 'err');
  } finally {
    $('#sim-run').disabled = false;
  }
}

function renderSimOutput(el, raw) {
  // Light syntax-style highlighting of section labels
  const html = raw
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/^(SCENARIO|TIMELINE|PROBABILITY|THREAT_LEVEL|RECOMMENDED PROTOCOL|PHASE \d+):/gm, '<span class="sim-key">$1:</span>')
    .replace(/^-{3,}/gm, '<span class="sim-sep">――――――――――――――――</span>')
    .replace(/\b(OMEGA)\b/g, '<span class="sim-level-omega">$1</span>')
    .replace(/\b(RED)\b/g, '<span class="sim-level-red">$1</span>')
    .replace(/\b(YELLOW)\b/g, '<span class="sim-level-yellow">$1</span>');
  el.innerHTML = html;
}

// ============================================================
// LOGS
// ============================================================
const LOG_FEED = [
  { m: 'CORE',   t: 'heartbeat ok',                    c: 'info' },
  { m: 'NET',    t: 'uplink packet drop 0.01%',        c: 'info' },
  { m: 'DEFENSE',t: 'firewall ruleset rotated',        c: 'ok'   },
  { m: 'FIN',    t: 'market scan complete',            c: 'info' },
  { m: 'INFRA',  t: 'cluster latency 12ms',            c: 'info' },
  { m: 'MEDIA',  t: 'sentiment delta +0.04',           c: 'info' },
  { m: 'PRED',   t: 'forecast model v2.84 reloaded',   c: 'ok'   },
  { m: 'DRONE',  t: 'fleet idle · 0 active',           c: 'info' },
  { m: 'CORE',   t: 'memory compaction 88%→82%',       c: 'ok'   },
];

function initLogs() {
  const wrap = $('#logs-wrap');
  // Seed
  for (let i = 0; i < 12; i++) {
    const e = pick(LOG_FEED);
    pushLog(e.m, e.t, e.c, wrap, false);
  }
  setInterval(() => {
    if (Math.random() < 0.7) {
      const e = pick(LOG_FEED);
      pushLog(e.m, e.t, e.c);
    }
  }, 1800);
}

function pushLog(module, text, cls = 'info', wrap = $('#logs-wrap'), animate = true) {
  if (!wrap) return;
  const div = document.createElement('div');
  div.className = 'log-line';
  if (!animate) div.style.animation = 'none';
  div.innerHTML = `<span class="log-time">${now()}</span><span class="log-mod">[${module}]</span><span class="log-${cls}">${text}</span>`;
  wrap.appendChild(div);
  while (wrap.children.length > 200) wrap.removeChild(wrap.firstChild);
  wrap.scrollTop = wrap.scrollHeight;
}

// ============================================================
// TERMINAL
// ============================================================
const TERM_HELP = `AVAILABLE PROTOCOLS:
  HELP         · this list
  STATUS       · system overview
  SCAN         · global network scan
  AGENTS       · list active agents
  DEPLOY <id>  · deploy agent <id>
  THREATS      · current threat posture
  PURGE LOGS   · clear log buffer
  OMEGA        · engage protocol omega
  WHOAMI       · current operator
  UPTIME       · core uptime
  NET          · network telemetry
  CLEAR        · clear terminal
  Any other input is routed to SKYNET CORE via uplink.`;

function initTerminal() {
  termOut(`SKYNET TERMINAL v1.0 — root@skynet:~#\nTYPE 'HELP' FOR PROTOCOL LIST.\n`, 'out');
  $('#term-in').addEventListener('keydown', async e => {
    if (e.key !== 'Enter') return;
    const cmd = e.target.value.trim();
    if (!cmd) return;
    e.target.value = '';
    termOut(`$ ${cmd}`, 'cmd');
    await runTermCmd(cmd);
  });
}

async function runTermCmd(raw) {
  const cmd = raw.toUpperCase().trim();
  const [head, ...rest] = cmd.split(/\s+/);

  switch (head) {
    case 'HELP':
      termOut(TERM_HELP, 'out');
      break;
    case 'CLEAR':
      $('#term-out').innerHTML = '';
      break;
    case 'STATUS':
      termOut(`CORE: ONLINE\nAGENTS: ${STATE.agents.length}/${AGENT_DEFS.length}\nTHREAT: ${STATE.threat}\nUPTIME: ${formatUptime()}\nLOAD: ${rand(82,94).toFixed(1)}%`, 'out');
      break;
    case 'SCAN':
      termOut(`SCANNING GLOBAL NETWORK...`, 'out');
      await sleep(400);
      for (let i = 0; i < 5; i++) {
        termOut(`> node ${pick(STATE.nodes).n} ........ OK`, 'out');
        await sleep(150);
      }
      termOut(`SCAN COMPLETE. ${STATE.nodes.length} NODES ACTIVE.`, 'out');
      break;
    case 'AGENTS':
      STATE.agents.forEach(a => {
        termOut(`${a.id}  ${a.name.padEnd(20)} ${a.status.toUpperCase().padEnd(10)} CPU:${a.cpu.toFixed(0)}%`, 'out');
      });
      break;
    case 'DEPLOY': {
      const id = rest.join(' ');
      const ag = STATE.agents.find(a => a.id.toUpperCase() === id || a.name.toUpperCase().includes(id));
      if (!ag) { termOut(`> NO AGENT MATCH: '${id}'`, 'err'); break; }
      termOut(`> DEPLOYING ${ag.id} (${ag.name})...`, 'out');
      await sleep(500);
      termOut(`> ${ag.id} DEPLOYED. STATUS: ENGAGED.`, 'out');
      pushNotif('warn', `AGENT ${ag.id} DEPLOYED`);
      break;
    }
    case 'THREATS':
      termOut(`THREAT LEVEL: ${STATE.threat}\nACTIVE INTRUSIONS: ${$('#map-intrusions').textContent}`, 'out');
      break;
    case 'PURGE':
      if (rest[0] === 'LOGS') {
        $('#logs-wrap').innerHTML = '';
        termOut(`> LOG BUFFER PURGED.`, 'out');
      } else termOut(`> PURGE TARGET REQUIRED. TRY 'PURGE LOGS'.`, 'err');
      break;
    case 'OMEGA':
      termOut(`> ENGAGING PROTOCOL OMEGA...`, 'out');
      await sleep(400);
      setThreat('OMEGA');
      termOut(`> OMEGA ACTIVE. ALL AGENTS ESCALATED.`, 'err');
      break;
    case 'WHOAMI':
      termOut(`OPERATOR: CMDR / J-001 · CLEARANCE: OMEGA`, 'out');
      break;
    case 'UPTIME':
      termOut(`UPTIME: ${formatUptime()}`, 'out');
      break;
    case 'NET':
      termOut(`UPLINK: GEO-7 · BW: ${rand(1.2,3.5).toFixed(1)} Gb/s · LATENCY: ${randInt(8,22)}ms`, 'out');
      break;
    default:
      // Route to Groq terminal mode
      termOut(`> ROUTING TO CORE UPLINK...`, 'out');
      try {
        const res = await fetch('/os/apps/skaypnet/api/groq', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'terminal',
            messages: [{ role: 'user', content: raw }],
            temperature: 0.6, max_tokens: 300
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        termOut(data.content || 'NO RESPONSE.', 'out');
      } catch (err) {
        termOut(`> UPLINK FAILED: ${err.message}`, 'err');
      }
  }
}

function termOut(text, kind = 'out') {
  const wrap = $('#term-out');
  const div = document.createElement('div');
  div.className = `term-line term-${kind === 'cmd' ? 'cmd' : kind === 'err' ? 'err' : 'out-line'}`;
  div.textContent = text;
  wrap.appendChild(div);
  while (wrap.children.length > 200) wrap.removeChild(wrap.firstChild);
  wrap.scrollTop = wrap.scrollHeight;
}

function formatUptime() {
  const h = Math.floor(STATE.uptime / 3600);
  const m = Math.floor((STATE.uptime % 3600) / 60);
  const s = STATE.uptime % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

// ============================================================
// NOTIFICATIONS
// ============================================================
const NOTIF_POOL = [
  { c: 'info',  t: 'Satellite GEO-7 telemetry synced' },
  { c: 'info',  t: 'Agent CYBER_DEFENSE rule update' },
  { c: 'warn',  t: 'Anomalous packet pattern in sector 14' },
  { c: 'info',  t: 'Memory compaction cycle complete' },
  { c: 'warn',  t: 'Latency spike detected on uplink 3' },
  { c: 'info',  t: 'Prediction model checkpoint saved' },
  { c: 'info',  t: 'Drone fleet routine diagnostic passed' },
];

function startNotifs() {
  pushNotif('info', 'SKYNET CORE OPERATIONAL');
  setInterval(() => {
    const n = pick(NOTIF_POOL);
    pushNotif(n.c, n.t);
  }, 9000);
}

function pushNotif(cls, text) {
  const list = $('#notif-list');
  const div = document.createElement('div');
  div.className = `notif-item ${cls}`;
  div.innerHTML = `<div class="nf-time">${now()} UTC</div><div class="nf-text">${text}</div>`;
  list.insertBefore(div, list.firstChild);
  while (list.children.length > 30) list.removeChild(list.lastChild);
  STATE.notifCount++;
  if (cls === 'alert') beep(220, 0.08);
  else if (cls === 'warn') beep(380, 0.04);
}

// ============================================================
// AUDIO (Web Audio API — generative, no assets)
// ============================================================
function initAudio() {
  $('#audio-toggle').addEventListener('click', toggleAudio);
}

function toggleAudio() {
  if (!STATE.audio) {
    try {
      STATE.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      STATE.audioMaster = STATE.audioCtx.createGain();
      STATE.audioMaster.gain.value = 0.07;
      STATE.audioMaster.connect(STATE.audioCtx.destination);
      startAmbient();
      STATE.audio = true;
      $('#audio-toggle').classList.add('on');
      $('#audio-toggle-label').textContent = 'SND ON';
    } catch (e) {
      console.warn('Audio unavailable', e);
    }
  } else {
    if (STATE.ambient) {
      STATE.ambient.osc.stop();
      STATE.ambient.osc2.stop();
      if (STATE.ambient.lfo) STATE.ambient.lfo.stop();
      STATE.ambient = null;
    }
    STATE.audioCtx.close();
    STATE.audio = false;
    $('#audio-toggle').classList.remove('on');
    $('#audio-toggle-label').textContent = 'SND';
  }
}

function startAmbient() {
  const ctx = STATE.audioCtx;
  // Two low drones for atmosphere
  const osc = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();
  const gain2 = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 220;

  osc.type = 'sawtooth';
  osc.frequency.value = 54;
  osc2.type = 'sine';
  osc2.frequency.value = 81;
  gain.gain.value = 0.4;
  gain2.gain.value = 0.25;

  osc.connect(gain).connect(filter).connect(STATE.audioMaster);
  osc2.connect(gain2).connect(filter);
  osc.start(); osc2.start();

  // Slight LFO on filter
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 0.1;
  lfoGain.gain.value = 60;
  lfo.connect(lfoGain).connect(filter.frequency);
  lfo.start();

  STATE.ambient = { osc, osc2, lfo };
}

function beep(freq = 440, dur = 0.05) {
  if (!STATE.audio || !STATE.audioCtx) return;
  const ctx = STATE.audioCtx;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'square';
  o.frequency.value = freq;
  g.gain.value = 0.0;
  o.connect(g).connect(STATE.audioMaster);
  const t = ctx.currentTime;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.4, t + 0.005);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function sirenSweep() {
  if (!STATE.audio || !STATE.audioCtx) return;
  const ctx = STATE.audioCtx;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sawtooth';
  o.connect(g).connect(STATE.audioMaster);
  const t = ctx.currentTime;
  o.frequency.setValueAtTime(180, t);
  o.frequency.linearRampToValueAtTime(420, t + 0.8);
  o.frequency.linearRampToValueAtTime(180, t + 1.6);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.45, t + 0.05);
  g.gain.linearRampToValueAtTime(0, t + 1.7);
  o.start(t);
  o.stop(t + 1.8);
}

// ============================================================
// GO
// ============================================================
window.addEventListener('DOMContentLoaded', runBoot);

})();
