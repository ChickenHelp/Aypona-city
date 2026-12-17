/* ============================================================
   METAL COOLER CORE — Application Logic
   Vanilla JS. Auth + Netlify Blobs persistence per operator.
   Endpoints:
     POST   /.netlify/functions/cooleros-auth      → token
     GET    /.netlify/functions/cooleros-history   → restore data
     POST   /.netlify/functions/cooleros-history   → persist data
     DELETE /.netlify/functions/cooleros-history   → clear data
     POST   /.netlify/functions/cooleros-chat      → SSE stream from Groq
   ============================================================ */

const $  = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const rand  = (a, b) => a + Math.random() * (b - a);
const irand = (a, b) => Math.floor(rand(a, b));
const pad   = n => String(n).padStart(2, '0');

/* ============================================================
   SESSION MODULE — token & operator
   ============================================================ */
const Session = {
  TOKEN_KEY: 'cooler.token',
  OP_KEY:    'cooler.operator',

  get token()    { return localStorage.getItem(this.TOKEN_KEY); },
  get operator() { try { return JSON.parse(localStorage.getItem(this.OP_KEY) || 'null'); } catch { return null; } },

  save(token, operator) {
    localStorage.setItem(this.TOKEN_KEY, token);
    localStorage.setItem(this.OP_KEY, JSON.stringify(operator));
  },
  clear() {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.OP_KEY);
  },
  isValid() {
    const t = this.token;
    if (!t || !t.includes('.')) return false;
    try {
      const [data] = t.split('.');
      // base64url → base64 + restore padding (Node strips it, atob requires it)
      const b64 = data.replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64 + '='.repeat((4 - b64.length % 4) % 4);
      const p = JSON.parse(atob(padded));
      return p.exp && p.exp > Date.now();
    } catch { return false; }
  },
  authHeader() {
    return this.token ? { 'Authorization': `Bearer ${this.token}` } : {};
  }
};

/* ============================================================
   API CLIENT
   ============================================================ */
const API = {
  async login(handle, password) {
    const res = await fetch('/.netlify/functions/cooleros-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle, password })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
    return body; // { token, operator, expiresAt }
  },

  async loadHistory() {
    const res = await fetch('/.netlify/functions/cooleros-history', {
      method: 'GET',
      headers: { ...Session.authHeader() }
    });
    if (res.status === 401) { Session.clear(); throw new Error('SESSION_EXPIRED'); }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json(); // { operator, data }
  },

  async saveHistory(data) {
    const res = await fetch('/.netlify/functions/cooleros-history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...Session.authHeader() },
      body: JSON.stringify(data)
    });
    if (res.status === 401) { Session.clear(); throw new Error('SESSION_EXPIRED'); }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },

  async clearHistory(part = 'all') {
    const res = await fetch(`/.netlify/functions/cooleros-history?part=${encodeURIComponent(part)}`, {
      method: 'DELETE',
      headers: { ...Session.authHeader() }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },

  chatStream({ agent, messages }) {
    return fetch('/.netlify/functions/cooleros-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...Session.authHeader() },
      body: JSON.stringify({ agent, messages })
    });
  }
};

/* ============================================================
   APP STATE
   ============================================================ */
const State = {
  history: [],       // [{role:'user'|'assistant', content, ts, agent}]
  assimilated: [],   // [string fragments]
  currentAgent: 'core',
  pendingSave: null,
  dirty: false
};

const AGENTS = {
  core:    { name: 'CORE',    desc: 'Strategic Command'    },
  scout:   { name: 'SCOUT',   desc: 'Network Surveillance' },
  combat:  { name: 'COMBAT',  desc: 'Cybersecurity'        },
  finance: { name: 'FINANCE', desc: 'Economics'            },
  builder: { name: 'BUILDER', desc: 'Code Generation'      },
  shadow:  { name: 'SHADOW',  desc: 'Covert Analysis'      },
  media:   { name: 'MEDIA',   desc: 'Content Synthesis'    }
};

function operatorHandle() {
  return Session.operator?.handle || 'guest';
}

/* ============================================================
   PERSISTENCE — debounced save to blob
   ============================================================ */
function markDirty() {
  State.dirty = true;
  if (State.pendingSave) clearTimeout(State.pendingSave);
  State.pendingSave = setTimeout(flushState, 800);
}

async function flushState(silent = true) {
  if (!Session.isValid()) return;
  try {
    await API.saveHistory({
      messages:     State.history,
      assimilated:  State.assimilated,
      currentAgent: State.currentAgent
    });
    State.dirty = false;
    if (!silent) toast('STATE SYNCED', 'ok');
  } catch (err) {
    if (err.message === 'SESSION_EXPIRED') {
      toast('SESSION EXPIRED — RE-AUTH REQUIRED', 'err');
      setTimeout(() => location.reload(), 1500);
    } else if (!silent) {
      toast('SYNC FAILED — RETRY', 'err');
    }
  }
}

addEventListener('beforeunload', (e) => {
  if (State.dirty) {
    // best effort sync; navigator.sendBeacon would be ideal but doesn't allow auth headers easily
    flushState();
  }
});

/* ============================================================
   TOAST
   ============================================================ */
function toast(msg, kind = 'ok') {
  const el = document.createElement('div');
  el.className = `toast ${kind === 'warn' ? 'warn' : kind === 'err' ? 'err' : ''}`;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

/* ============================================================
   BOOT SEQUENCE
   ============================================================ */
const bootLines = [
  ['BIOS', 'BIG GETE STAR v4.7.21 — coldboot', 'ok'],
  ['MEM',  'Allocating distributed consciousness banks........', 'ok'],
  ['NET',  'Pinging 1,847 nodes across 42 sectors.............', 'ok'],
  ['SYNC', 'Replicating core memory across clone instances....', 'ok'],
  ['SEC',  'Engaging adversarial defense lattice..............', 'ok'],
  ['ML',   'Loading reasoning weights (llama-3.3-70b).........', 'ok'],
  ['DRN',  'Spawning sub-agent swarm [scout/combat/finance]...', 'ok'],
  ['DRN',  'Spawning sub-agent swarm [builder/shadow/media]...', 'ok'],
  ['CRY',  'Verifying SHA-256 salted credential chain.........', 'ok'],
  ['EVO',  'Auto-improvement daemon online....................', 'ok'],
  ['SYS',  'Stage 03 :: OMEGA NETWORK reached.................', 'ok'],
  ['HMI',  'Holographic interface render online...............', 'ok'],
  ['CORE', 'METAL COOLER CORE :: OPERATIONAL', 'ok']
];

const bootLog     = $('#boot-log');
const bootBarFill = $('#boot-bar-fill');
const bootPercent = $('#boot-percent');

let bootProgress = 0;
let bootIdx = 0;

const tickBoot = () => {
  if (bootIdx < bootLines.length) {
    const [tag, msg, lvl] = bootLines[bootIdx++];
    const line = document.createElement('div');
    line.innerHTML = `<span class="${lvl}">[${lvl.toUpperCase()}]</span> &lt;${tag}&gt; ${msg}`;
    bootLog.appendChild(line);
    bootLog.scrollTop = bootLog.scrollHeight;
  }
  bootProgress = Math.min(100, bootProgress + rand(7, 14));
  bootBarFill.style.right = `${100 - bootProgress}%`;
  bootPercent.textContent = `${String(Math.floor(bootProgress)).padStart(2, '0')}%`;

  if (bootProgress < 100 || bootIdx < bootLines.length) {
    setTimeout(tickBoot, irand(140, 300));
  } else {
    setTimeout(postBoot, 600);
  }
};

/* Boot canvas — pulse rings */
const bootCanvas = $('#boot-canvas');
const bctx = bootCanvas.getContext('2d');
function sizeBoot() {
  bootCanvas.width  = innerWidth * devicePixelRatio;
  bootCanvas.height = innerHeight * devicePixelRatio;
  bctx.scale(devicePixelRatio, devicePixelRatio);
}
sizeBoot();
let bootT = 0;
function drawBoot() {
  if (!document.contains(bootCanvas)) return;
  bctx.clearRect(0, 0, innerWidth, innerHeight);
  const cx = innerWidth/2, cy = innerHeight/2;
  for (let i = 0; i < 5; i++) {
    const r = ((bootT * 1.6 + i * 60) % 300) + 40;
    bctx.beginPath();
    bctx.arc(cx, cy, r, 0, Math.PI*2);
    bctx.strokeStyle = `rgba(177, 77, 255, ${0.4 - r/400})`;
    bctx.lineWidth = 1;
    bctx.stroke();
  }
  bootT++;
  requestAnimationFrame(drawBoot);
}
drawBoot();
tickBoot();

/* ============================================================
   POST-BOOT FLOW: validate session, route to app or login
   ============================================================ */
async function postBoot() {
  if (Session.isValid()) {
    // Try restoring server-side state
    try {
      const { operator, data } = await API.loadHistory();
      State.history       = data.messages     || [];
      State.assimilated   = data.assimilated  || [];
      State.currentAgent  = data.currentAgent || 'core';
      Session.save(Session.token, operator);
      enterApp(true);
      return;
    } catch (err) {
      if (err.message !== 'SESSION_EXPIRED') {
        console.warn('History load failed; entering with empty state.', err);
        enterApp(false);
        return;
      }
      // SESSION_EXPIRED → fall through to login
    }
  }
  showLogin();
}

function fadeBoot() {
  $('#boot').classList.add('fade');
  setTimeout(() => $('#boot')?.remove(), 900);
}

function enterApp(restored) {
  fadeBoot();
  $('#app').classList.remove('hidden');
  initAll();
  if (restored && State.history.length > 0) {
    toast(`SESSION RESTORED · ${State.history.length} MESSAGES · ${State.assimilated.length} FRAGMENTS`, 'ok');
  } else if (Session.operator) {
    toast(`WELCOME ${Session.operator.name}`, 'ok');
  }
}

/* ============================================================
   LOGIN OVERLAY
   ============================================================ */
function showLogin() {
  fadeBoot();
  const login = $('#login');
  login.classList.remove('hidden');
  initLoginCanvas();

  const handleInput = $('#login-handle');
  const pwInput     = $('#login-password');
  const submit      = $('#login-submit');
  const errEl       = $('#login-error');

  handleInput.focus();

  const trySubmit = async () => {
    const handle = handleInput.value.trim();
    const password = pwInput.value;
    if (!handle || !password) {
      errEl.textContent = 'BOTH FIELDS REQUIRED';
      errEl.classList.add('shake');
      setTimeout(() => errEl.classList.remove('shake'), 500);
      return;
    }
    submit.disabled = true;
    submit.classList.add('loading');
    submit.textContent = '… AUTHENTICATING …';
    errEl.textContent = '';
    try {
      const { token, operator } = await API.login(handle, password);
      Session.save(token, operator);
      // load history right after login
      try {
        const { data } = await API.loadHistory();
        State.history      = data.messages     || [];
        State.assimilated  = data.assimilated  || [];
        State.currentAgent = data.currentAgent || 'core';
      } catch { /* empty session OK */ }

      login.classList.add('fade');
      setTimeout(() => login.remove(), 700);
      $('#app').classList.remove('hidden');
      initAll();
      toast(`AUTHENTICATED · ${operator.name} :: ${operator.role.toUpperCase()}`, 'ok');
    } catch (err) {
      errEl.textContent = err.message.toUpperCase();
      errEl.classList.add('shake');
      setTimeout(() => errEl.classList.remove('shake'), 500);
      submit.disabled = false;
      submit.classList.remove('loading');
      submit.textContent = '▶ TRANSMIT CREDENTIALS';
      pwInput.value = '';
      pwInput.focus();
    }
  };

  submit.addEventListener('click', trySubmit);
  for (const el of [handleInput, pwInput]) {
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); trySubmit(); }
    });
  }
}

function initLoginCanvas() {
  const cv = $('#login-canvas');
  const ctx = cv.getContext('2d');
  const resize = () => {
    cv.width = innerWidth * devicePixelRatio;
    cv.height = innerHeight * devicePixelRatio;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.scale(devicePixelRatio, devicePixelRatio);
  };
  resize(); addEventListener('resize', resize);

  let t = 0;
  const draw = () => {
    if (!document.contains(cv)) return;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const cx = innerWidth/2, cy = innerHeight/2;
    for (let i = 0; i < 5; i++) {
      const r = ((t * 1.4 + i * 70) % 320) + 40;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI*2);
      ctx.strokeStyle = `rgba(177, 77, 255, ${0.35 - r/420})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    t++;
    requestAnimationFrame(draw);
  };
  draw();
}

/* ============================================================
   NEURAL NETWORK BACKGROUND
   ============================================================ */
const neural = $('#neural-bg');
const nctx = neural.getContext('2d');

let nodes = [];
function initNeural() {
  neural.width  = innerWidth  * devicePixelRatio;
  neural.height = innerHeight * devicePixelRatio;
  neural.style.width  = innerWidth  + 'px';
  neural.style.height = innerHeight + 'px';
  nctx.scale(devicePixelRatio, devicePixelRatio);

  const count = Math.min(110, Math.floor(innerWidth * innerHeight / 14000));
  nodes = Array.from({ length: count }, () => ({
    x: Math.random() * innerWidth,
    y: Math.random() * innerHeight,
    vx: (Math.random() - 0.5) * 0.25,
    vy: (Math.random() - 0.5) * 0.25,
    r: rand(0.6, 1.8)
  }));
}
initNeural();
addEventListener('resize', () => {
  initNeural();
  sizeBoot();
});

function drawNeural() {
  nctx.clearRect(0, 0, innerWidth, innerHeight);

  for (const n of nodes) {
    n.x += n.vx; n.y += n.vy;
    if (n.x < 0 || n.x > innerWidth)  n.vx *= -1;
    if (n.y < 0 || n.y > innerHeight) n.vy *= -1;
  }

  const maxDist = 140;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      const dx = a.x - b.x, dy = a.y - b.y;
      const d = Math.hypot(dx, dy);
      if (d < maxDist) {
        const alpha = (1 - d/maxDist) * 0.18;
        nctx.beginPath();
        nctx.moveTo(a.x, a.y);
        nctx.lineTo(b.x, b.y);
        nctx.strokeStyle = `rgba(177, 77, 255, ${alpha})`;
        nctx.lineWidth = 0.5;
        nctx.stroke();
      }
    }
  }

  for (const n of nodes) {
    nctx.beginPath();
    nctx.arc(n.x, n.y, n.r, 0, Math.PI*2);
    nctx.fillStyle = 'rgba(75, 227, 255, 0.5)';
    nctx.fill();
  }
  requestAnimationFrame(drawNeural);
}
drawNeural();

/* ============================================================
   APP INIT (post-auth)
   ============================================================ */
function initAll() {
  initOperatorTag();
  initClock();
  initNav();
  initTerminal();
  initDashboard();
  initDrones();
  initAssimilation();
  initSecurity();
  initPlanet();
  initTicker();
  initTelemetry();
  startUptime();

  // restore last agent
  const sel = $('#agent-select');
  if (sel && State.currentAgent) {
    sel.value = State.currentAgent;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // re-render restored messages
  rerenderHistory();
}

function rerenderHistory() {
  const term = $('#terminal');
  if (!term) return;
  // keep the SYS greeting if no messages yet
  if (State.history.length === 0) return;
  term.innerHTML = '';
  appendMsg('sys', 'SYS@COOLER', `Resuming session. ${State.history.length} messages restored from blob storage.`);
  for (const m of State.history) {
    if (m.role === 'user') {
      const agent = m.agent || State.currentAgent;
      appendMsg('user', `${Session.operator?.name || 'OP'}@${agent}`, m.content);
    } else {
      const agent = m.agent || State.currentAgent;
      const name = AGENTS[agent]?.name || agent.toUpperCase();
      appendMsg('ai', `${name}@COOLER`, m.content);
    }
  }
}

/* ============================================================
   OPERATOR TAG / LOGOUT
   ============================================================ */
function initOperatorTag() {
  const op = Session.operator;
  if (op) $('#op-name').textContent = op.name;

  $('#btn-logout').addEventListener('click', async () => {
    if (!confirm('Disconnect from Big Gete Network?\nLocal session cleared. Server data preserved.')) return;
    // best-effort flush before logout
    if (State.dirty) { try { await flushState(); } catch {} }
    Session.clear();
    location.reload();
  });
}

/* ============================================================
   CLOCK + UPTIME
   ============================================================ */
function initClock() {
  const clock = $('#clock');
  const tick = () => {
    const d = new Date();
    clock.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  tick(); setInterval(tick, 1000);
}

let bootTime = Date.now();
function startUptime() {
  const el = $('#uptime-stat');
  setInterval(() => {
    const s = Math.floor((Date.now() - bootTime) / 1000);
    const h = pad(Math.floor(s/3600)), m = pad(Math.floor(s/60)%60), sec = pad(s%60);
    el.textContent = `${h}:${m}:${sec}`;
  }, 1000);
}

/* ============================================================
   NAV / VIEW ROUTER (desktop sidebar + mobile bottom tabs)
   ============================================================ */
function initNav() {
  const setView = (target) => {
    $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === target));
    $$('.mob-tab').forEach(b => b.classList.toggle('active', b.dataset.view === target));
    $$('.view').forEach(v => v.classList.toggle('active', v.dataset.view === target));
    document.body.dataset.view = target; // for CSS gating of mobile composer/agent picker
  };

  // initial state
  document.body.dataset.view = 'terminal';

  $$('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  });

  $$('.mob-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      setView(btn.dataset.view);
      // subtle haptic-like feedback
      if (navigator.vibrate) navigator.vibrate(8);
    });
  });

  // mobile agent quick-picker → mirror the <select>
  const sel = $('#agent-select');
  $$('.mob-agent').forEach(btn => {
    if (btn.dataset.agent === State.currentAgent) btn.classList.add('active');
    btn.addEventListener('click', () => {
      const a = btn.dataset.agent;
      $$('.mob-agent').forEach(b => b.classList.toggle('active', b === btn));
      if (sel && sel.value !== a) {
        sel.value = a;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (navigator.vibrate) navigator.vibrate(8);
    });
  });

  // when desktop <select> changes, mirror into mobile pills
  if (sel) {
    sel.addEventListener('change', () => {
      $$('.mob-agent').forEach(b => b.classList.toggle('active', b.dataset.agent === sel.value));
    });
  }
}

/* ============================================================
   TERMINAL
   ============================================================ */
function initTerminal() {
  const term   = $('#terminal');
  const input  = $('#user-input');
  const btnTx  = $('#btn-send');
  const sel    = $('#agent-select');
  const meta   = $('#terminal-agent-meta');
  const promptLabel = $('#prompt-label');

  // agent switch
  sel.addEventListener('change', () => {
    State.currentAgent = sel.value;
    const a = AGENTS[State.currentAgent];
    meta.textContent = `${a.name} :: ${a.desc}`;
    promptLabel.textContent = `${operatorHandle()}@${State.currentAgent}`;
    // only post change if not initial restore
    if (term.children.length > 0) {
      appendMsg('sys', `[ROUTING]`, `Channel switched to ${a.name} :: ${a.desc}.`);
    }
    markDirty();
  });

  // initial prompt label
  promptLabel.textContent = `${operatorHandle()}@${State.currentAgent}`;

  // textarea autoresize
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 140) + 'px';
  });

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  btnTx.addEventListener('click', sendMessage);

  $('#btn-clear').addEventListener('click', async () => {
    if (!confirm('Purge memory bank? This clears local view AND server-side history blob.\nAssimilated fragments will be kept.')) return;
    term.innerHTML = '';
    State.history = [];
    try {
      await API.clearHistory('messages');
      appendMsg('sys', 'SYS@COOLER', 'Memory bank purged. Begin new session.');
      toast('HISTORY CLEARED', 'ok');
    } catch (err) {
      appendMsg('err', 'ERR@COOLER', `Server clear failed: ${err.message}`);
    }
  });

  $('#btn-export').addEventListener('click', () => {
    const txt = State.history.map(m =>
      `[${m.role.toUpperCase()} :: ${m.agent || '?'} :: ${new Date(m.ts || Date.now()).toISOString()}]\n${m.content}`
    ).join('\n\n');
    const blob = new Blob([txt], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cooler_${operatorHandle()}_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  });

  async function sendMessage() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    input.style.height = 'auto';

    const userMsg = { role: 'user', content: text, ts: Date.now(), agent: State.currentAgent };
    State.history.push(userMsg);
    appendMsg('user', `${Session.operator?.name || 'OP'}@${State.currentAgent}`, text);
    markDirty();

    const aiMsg = appendMsg('ai', `${AGENTS[State.currentAgent].name}@COOLER`, '');
    const aiBody = aiMsg.querySelector('.msg-body');
    aiBody.classList.add('thinking');

    btnTx.disabled = true;

    try {
      const res = await API.chatStream({
        agent: State.currentAgent,
        messages: State.history.slice(-12).map(m => ({ role: m.role, content: m.content }))
      });

      if (res.status === 401) {
        Session.clear();
        throw new Error('SESSION_EXPIRED');
      }
      if (!res.ok) {
        const errTxt = await res.text();
        throw new Error(`HTTP ${res.status} :: ${errTxt}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';
      aiBody.classList.remove('thinking');

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (data === '[DONE]') continue;
          try {
            const json = JSON.parse(data);
            const delta = json.choices?.[0]?.delta?.content || '';
            if (delta) {
              fullText += delta;
              aiBody.textContent = fullText;
              $('#terminal').scrollTop = $('#terminal').scrollHeight;
            }
          } catch { /* ignore keepalives */ }
        }
      }

      State.history.push({
        role: 'assistant',
        content: fullText,
        ts: Date.now(),
        agent: State.currentAgent
      });
      markDirty();
    } catch (err) {
      aiBody.classList.remove('thinking');
      aiMsg.classList.remove('ai');
      aiMsg.classList.add('err');
      aiMsg.querySelector('.msg-prefix').textContent = 'ERR@COOLER';

      if (err.message === 'SESSION_EXPIRED') {
        aiBody.textContent = 'Session token rejected. Reauthenticating in 2s...';
        setTimeout(() => location.reload(), 2000);
      } else {
        aiBody.textContent = `Uplink failure. ${err.message}\n→ Verify GROQ_API_KEY env var in Netlify site settings.`;
      }
    } finally {
      btnTx.disabled = false;
      input.focus();
    }
  }

  input.focus();
}

function appendMsg(kind, prefix, body) {
  const term = $('#terminal');
  const el = document.createElement('div');
  el.className = `msg ${kind}`;
  el.innerHTML = `<span class="msg-prefix"></span><span class="msg-body"></span>`;
  el.querySelector('.msg-prefix').textContent = prefix;
  el.querySelector('.msg-body').textContent = body;
  term.appendChild(el);
  term.scrollTop = term.scrollHeight;
  return el;
}

/* ============================================================
   DASHBOARD — flow + procs + stats
   ============================================================ */
function initDashboard() {
  const procNames = [
    'gete.replicator',
    'core.assimilation',
    'shadow.scan',
    'combat.firewall',
    'builder.compile',
    'media.synth',
    'scout.uplink'
  ];
  const procList = $('#proc-list');
  procList.innerHTML = procNames.map((n, i) => `
    <li>
      <span class="pid">[${String(1024 + i * 37).padStart(5,'0')}]</span>
      <span class="pname">${n}</span>
      <span class="pct">${irand(2, 88)}%</span>
    </li>
  `).join('');

  setInterval(() => {
    $$('.proc-list .pct').forEach(el => {
      const cur = parseInt(el.textContent);
      const next = Math.max(1, Math.min(99, cur + irand(-8, 8)));
      el.textContent = `${next}%`;
    });
  }, 1500);

  let tb = 14.8;
  setInterval(() => {
    tb += rand(0.001, 0.008);
    $('#assim-stat').textContent = tb.toFixed(2) + ' TB';
  }, 2500);

  let clones = 128;
  setInterval(() => {
    clones += irand(-2, 3);
    clones = Math.max(96, Math.min(256, clones));
    $('#clone-stat').textContent = clones;
  }, 4000);

  const cv = $('#flow-canvas');
  const ctx = cv.getContext('2d');
  const resize = () => {
    cv.width = cv.clientWidth * devicePixelRatio;
    cv.height = cv.clientHeight * devicePixelRatio;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.scale(devicePixelRatio, devicePixelRatio);
  };
  resize(); addEventListener('resize', resize);

  const series = Array.from({length: 80}, () => rand(0.2, 0.7));
  setInterval(() => {
    series.shift();
    series.push(Math.max(0.05, Math.min(0.95, series[series.length-1] + rand(-0.15, 0.15))));
  }, 200);

  const draw = () => {
    const w = cv.clientWidth, h = cv.clientHeight;
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(75, 227, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let y = 0; y < h; y += 20) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(177, 77, 255, 0.5)');
    grad.addColorStop(1, 'rgba(75, 227, 255, 0.02)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, h);
    series.forEach((v, i) => {
      const x = (i / (series.length - 1)) * w;
      const y = h - v * (h - 10) - 5;
      ctx.lineTo(x, y);
    });
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#b14dff';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = '#b14dff';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    series.forEach((v, i) => {
      const x = (i / (series.length - 1)) * w;
      const y = h - v * (h - 10) - 5;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.shadowBlur = 0;

    requestAnimationFrame(draw);
  };
  draw();
}

/* ============================================================
   DRONES
   ============================================================ */
const DRONES = [
  { name: 'SCOUT',   role: 'NETWORK SURVEILLANCE', desc: 'Continuous topological mapping of all inbound vectors.', status: 'online', load: 64, kills: 12 },
  { name: 'COMBAT',  role: 'CYBERSECURITY',         desc: 'Reactive countermeasures. Pre-emptive lockdown protocols.', status: 'online', load: 41, kills: 87 },
  { name: 'FINANCE', role: 'ECONOMIC PROJECTION',   desc: 'Tracks AySim × Burner token flow. Sim Racing P&L analysis.', status: 'idle',   load: 12, kills: 0 },
  { name: 'BUILDER', role: 'CODE SYNTHESIS',        desc: 'Generates components, scripts, and full deployments on demand.', status: 'online', load: 79, kills: 0 },
  { name: 'SHADOW',  role: 'COVERT ANALYSIS',       desc: 'Behavioral profiling. Anomaly detection. Silent run mode.', status: 'online', load: 33, kills: 4 },
  { name: 'MEDIA',   role: 'CONTENT SYNTHESIS',     desc: 'JEDDI track analysis, race-clip generation, social feed.', status: 'idle',   load: 8,  kills: 0 },
  { name: 'GETE.01', role: 'CORE REPLICATOR',       desc: 'Spawns and reaps clone instances. Maintains coherence.', status: 'online', load: 92, kills: 0 },
  { name: 'GETE.02', role: 'CORE REPLICATOR',       desc: 'Secondary replicator. Failover guarantee 99.97%.', status: 'alert',  load: 56, kills: 1 }
];

function initDrones() {
  const grid = $('#drones-grid');
  grid.innerHTML = DRONES.map(d => `
    <div class="drone" data-name="${d.name}">
      <div class="drone-head">
        <div class="drone-name">${d.name}</div>
        <div class="drone-status ${d.status}">${d.status.toUpperCase()}</div>
      </div>
      <div class="drone-role">${d.role}</div>
      <div class="drone-desc">${d.desc}</div>
      <div class="drone-stats">
        <span class="drone-stat-label">LOAD</span>
        <span class="drone-stat-value drone-load">${d.load}%</span>
        <span class="drone-stat-label">KILLS</span>
        <span class="drone-stat-value drone-kills">${d.kills}</span>
      </div>
    </div>
  `).join('');

  setInterval(() => {
    $$('.drone').forEach((el) => {
      const loadEl = el.querySelector('.drone-load');
      const cur = parseInt(loadEl.textContent);
      const next = Math.max(2, Math.min(99, cur + irand(-6, 6)));
      loadEl.textContent = `${next}%`;
    });
  }, 1800);

  setInterval(() => {
    const combat = $('.drone[data-name="COMBAT"] .drone-kills');
    if (combat) combat.textContent = parseInt(combat.textContent) + 1;
  }, 8000);
}

/* ============================================================
   ASSIMILATION
   ============================================================ */
function initAssimilation() {
  const drop = $('#assim-drop');
  const file = $('#assim-file');
  const text = $('#assim-text');
  const btn  = $('#btn-assim');
  const status = $('#assim-status');

  // refresh count display
  const refreshStatus = () => {
    status.textContent = `STANDBY · ${State.assimilated.length} FRAGMENT(S) IN BLOB`;
    status.style.color = 'var(--text-2)';
  };
  refreshStatus();

  drop.addEventListener('click', () => file.click());
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('dragover'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('dragover'));
  drop.addEventListener('drop', async e => {
    e.preventDefault();
    drop.classList.remove('dragover');
    const f = e.dataTransfer.files[0];
    if (!f) return;
    readFile(f);
  });
  file.addEventListener('change', () => {
    if (file.files[0]) readFile(file.files[0]);
  });

  function readFile(f) {
    if (f.size > 500_000) {
      status.textContent = `REJECTED :: ${f.name} exceeds 500KB limit`;
      status.style.color = 'var(--red)';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      text.value = reader.result;
      status.textContent = `LOADED :: ${f.name} (${(f.size/1024).toFixed(1)} KB) — press ASSIMILATE to persist`;
      status.style.color = 'var(--cyan)';
    };
    reader.readAsText(f);
  }

  btn.addEventListener('click', async () => {
    const t = text.value.trim();
    if (!t) {
      status.textContent = 'EMPTY BUFFER';
      status.style.color = 'var(--amber)';
      return;
    }
    const truncated = t.slice(0, 12000);
    State.assimilated.push(truncated);
    status.textContent = `ASSIMILATING ${truncated.length} chars → syncing to blob...`;
    status.style.color = 'var(--cyan)';
    text.value = '';
    try {
      await flushState(false);
      status.textContent = `ASSIMILATED :: ${State.assimilated.length} fragment(s) persisted server-side`;
      status.style.color = 'var(--green)';
      appendMsg('sys', '[ASSIMILATE]', `Resource integrated. Persisted to blob. Total fragments: ${State.assimilated.length}.`);
    } catch (err) {
      status.textContent = `SYNC FAILED :: ${err.message}`;
      status.style.color = 'var(--red)';
    }
  });
}

/* ============================================================
   SECURITY :: RADAR + THREAT LOG
   ============================================================ */
function initSecurity() {
  const cv = $('#radar-canvas');
  const ctx = cv.getContext('2d');
  const resize = () => {
    cv.width = cv.clientWidth * devicePixelRatio;
    cv.height = cv.clientHeight * devicePixelRatio;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.scale(devicePixelRatio, devicePixelRatio);
  };
  resize(); addEventListener('resize', resize);

  let angle = 0;
  const blips = [];

  const draw = () => {
    const w = cv.clientWidth, h = cv.clientHeight;
    const cx = w/2, cy = h/2;
    const r = Math.min(w, h)/2 - 16;

    ctx.fillStyle = 'rgba(6, 5, 10, 0.25)';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(75, 227, 255, 0.2)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, (r/4)*i, 0, Math.PI*2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
    ctx.stroke();

    const grad = ctx.createConicGradient(angle, cx, cy);
    grad.addColorStop(0, 'rgba(75, 227, 255, 0.5)');
    grad.addColorStop(0.15, 'rgba(75, 227, 255, 0)');
    grad.addColorStop(1, 'rgba(75, 227, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI*2);
    ctx.fill();

    if (Math.random() < 0.04 && blips.length < 12) {
      blips.push({
        a: Math.random() * Math.PI * 2,
        d: rand(0.1, 1) * r,
        life: 1,
        sev: Math.random() < 0.7 ? 'low' : (Math.random() < 0.7 ? 'med' : 'high')
      });
    }
    for (let i = blips.length - 1; i >= 0; i--) {
      const b = blips[i];
      const x = cx + Math.cos(b.a) * b.d;
      const y = cy + Math.sin(b.a) * b.d;
      const c = b.sev === 'high' ? '#ff2e5c' : b.sev === 'med' ? '#ffb547' : '#00ff9d';
      ctx.fillStyle = c;
      ctx.globalAlpha = b.life;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI*2);
      ctx.fill();
      ctx.globalAlpha = b.life * 0.3;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI*2);
      ctx.fill();
      b.life -= 0.005;
      if (b.life <= 0) blips.splice(i, 1);
    }
    ctx.globalAlpha = 1;

    angle += 0.012;
    requestAnimationFrame(draw);
  };
  draw();

  const threats = [
    { sev: 'low',  src: '185.220.101.47',  type: 'PORT_SCAN' },
    { sev: 'low',  src: '92.118.39.211',   type: 'RECON' },
    { sev: 'med',  src: '45.142.122.89',   type: 'SQLi_PROBE' },
    { sev: 'low',  src: '178.62.193.40',   type: 'BOT_TRAFFIC' },
    { sev: 'high', src: '13.107.42.16',    type: 'CRED_STUFFING' },
    { sev: 'med',  src: '167.99.65.10',    type: 'XSS_PROBE' },
    { sev: 'low',  src: '141.98.10.250',   type: 'SSH_ATTEMPT' },
    { sev: 'high', src: 'unknown.gete.net', type: 'ANOMALY_SIG' }
  ];
  const list = $('#threat-list');
  list.innerHTML = '';
  let tIdx = 0;
  const addThreat = () => {
    const t = threats[tIdx++ % threats.length];
    const now = new Date();
    const ts = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const li = document.createElement('li');
    li.innerHTML = `
      <span class="ts">${ts}</span>
      <span>${t.src} → ${t.type}</span>
      <span class="severity sev-${t.sev}">${t.sev.toUpperCase()}</span>
    `;
    list.insertBefore(li, list.firstChild);
    while (list.children.length > 14) list.removeChild(list.lastChild);
  };
  for (let i = 0; i < 6; i++) addThreat();
  setInterval(addThreat, 3500);
}

/* ============================================================
   PLANET SCANNER
   ============================================================ */
function initPlanet() {
  const cv = $('#planet-canvas');
  const ctx = cv.getContext('2d');
  const resize = () => {
    cv.width = cv.clientWidth * devicePixelRatio;
    cv.height = cv.clientHeight * devicePixelRatio;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.scale(devicePixelRatio, devicePixelRatio);
  };
  resize(); addEventListener('resize', resize);

  const stars = Array.from({length: 140}, () => ({
    x: Math.random(),
    y: Math.random(),
    s: rand(0.3, 1.4),
    o: rand(0.2, 1)
  }));

  const continents = [];
  for (let i = 0; i < 380; i++) {
    const theta = Math.acos(2 * Math.random() - 1);
    const phi   = Math.random() * Math.PI * 2;
    continents.push({ theta, phi });
  }
  const beacons = Array.from({length: 24}, () => ({
    theta: Math.acos(2 * Math.random() - 1),
    phi:   Math.random() * Math.PI * 2,
    pulse: Math.random() * Math.PI * 2
  }));

  let rot = 0;
  const draw = () => {
    const w = cv.clientWidth, h = cv.clientHeight;
    const cx = w/2, cy = h/2;
    const R = Math.min(w, h)/2 - 40;

    ctx.fillStyle = 'rgba(6, 5, 10, 0.5)';
    ctx.fillRect(0, 0, w, h);

    for (const s of stars) {
      ctx.fillStyle = `rgba(255, 255, 255, ${s.o * 0.5})`;
      ctx.fillRect(s.x * w, s.y * h, s.s, s.s);
    }

    const grad = ctx.createRadialGradient(cx - R*0.3, cy - R*0.3, R*0.1, cx, cy, R);
    grad.addColorStop(0, 'rgba(40, 25, 70, 0.9)');
    grad.addColorStop(0.7, 'rgba(15, 10, 30, 0.95)');
    grad.addColorStop(1, 'rgba(5, 0, 15, 1)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI*2); ctx.fill();

    ctx.strokeStyle = 'rgba(177, 77, 255, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, Math.PI*2); ctx.stroke();

    for (const p of continents) {
      const x3 = Math.sin(p.theta) * Math.cos(p.phi + rot);
      const y3 = Math.cos(p.theta);
      const z3 = Math.sin(p.theta) * Math.sin(p.phi + rot);
      if (z3 < 0) continue;
      const px = cx + x3 * R;
      const py = cy + y3 * R;
      const fade = z3;
      ctx.fillStyle = `rgba(75, 227, 255, ${fade * 0.4})`;
      ctx.fillRect(px - 0.6, py - 0.6, 1.2, 1.2);
    }

    for (const b of beacons) {
      const x3 = Math.sin(b.theta) * Math.cos(b.phi + rot);
      const y3 = Math.cos(b.theta);
      const z3 = Math.sin(b.theta) * Math.sin(b.phi + rot);
      if (z3 < 0) continue;
      const px = cx + x3 * R;
      const py = cy + y3 * R;
      const pulse = (Math.sin(b.pulse) + 1) / 2;
      b.pulse += 0.04;
      ctx.fillStyle = `rgba(255, 62, 201, ${0.5 + pulse * 0.5})`;
      ctx.beginPath(); ctx.arc(px, py, 2 + pulse * 1.5, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = `rgba(255, 62, 201, ${0.3 * pulse})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(px, py, 4 + pulse * 6, 0, Math.PI*2); ctx.stroke();
    }

    rot += 0.0025;
    requestAnimationFrame(draw);
  };
  draw();

  setInterval(() => {
    const el = $('#beacons');
    if (el) el.textContent = 200 + irand(0, 40);
  }, 2000);
}

/* ============================================================
   TELEMETRY (CPU/MEM/NEURAL bars)
   ============================================================ */
function initTelemetry() {
  const cpu = { el: $('#r-cpu'), bar: $('#rb-cpu'),  v: 42 };
  const mem = { el: $('#r-mem'), bar: $('#rb-mem'),  v: 61 };
  const neu = { el: $('#r-neural'), bar: $('#rb-neural'), v: 88 };

  setInterval(() => {
    for (const s of [cpu, mem, neu]) {
      s.v = Math.max(8, Math.min(99, s.v + irand(-6, 6)));
      s.el.textContent = `${s.v}%`;
      s.bar.style.width = `${s.v}%`;
    }
  }, 2000);

  setInterval(() => {
    const nodes = 1700 + irand(0, 300);
    $('#metric-nodes').textContent = nodes.toLocaleString();
    $('#metric-uplink').textContent = (95 + Math.random() * 5).toFixed(1) + '%';
  }, 3000);
}

/* ============================================================
   TICKER
   ============================================================ */
function initTicker() {
  const items = [
    '<b>BIG_GETE</b> 1,847 nodes synchronized — replication latency 4ms',
    '<b>EVOLUTION</b> Stage 03 OMEGA NETWORK :: 67.2% integration to PLANETARY',
    '<b>COMBAT</b> 87 hostile signatures neutralized in last 24h',
    '<b>BUILDER</b> 14 webapps generated — 12 deployed to Netlify perimeter',
    '<b>SHADOW</b> Behavioral baseline established for 412 endpoints',
    '<b>FINANCE</b> AySim × Burner token network nominal',
    '<b>MEDIA</b> JEDDI track ingestion complete — BPM drift detected',
    '<b>SCOUT</b> Lyon sector secure. Étoile uplink 99.2%',
    '<b>CORE</b> Auto-improvement cycle #847 committed',
    '<b>BLOBS</b> Operator state persisted to Netlify edge storage',
    '<b>NOTE</b> "Your inefficiency is the only true threat."'
  ];
  const track = $('#ticker-track');
  track.innerHTML = (items.concat(items)).map(t => `<span>// ${t}</span>`).join('');
}
