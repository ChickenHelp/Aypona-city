/* ============================================================
   Aycycle — suivi entraînement & récupération
   Vanilla JS · Netlify Functions + Blobs · fallback localStorage
   ============================================================ */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- Utilitaires date ---------- */
const todayKey = () => new Date().toISOString().slice(0, 10);
const dateKey = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const frShortDay = (d) => ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"][d.getDay()];
const frDate = (key) => {
  const d = new Date(key + "T00:00:00");
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
};

/* ---------- Identité utilisateur (compatible SSO Aypona OS) ---------- */
function getUserId() {
  const p = new URLSearchParams(location.search);
  const fromUrl = p.get("user") || p.get("uid");
  if (fromUrl) { localStorage.setItem("aycycle_uid", fromUrl); return fromUrl; }
  let id = localStorage.getItem("aycycle_uid");
  if (!id) { id = "ay_" + Math.random().toString(36).slice(2, 10); localStorage.setItem("aycycle_uid", id); }
  return id;
}
const USER = getUserId();
const LS_KEY = "aycycle_data_" + USER;

/* ---------- Types de séance ---------- */
const SESSION_TYPES = [
  { id: "running",  label: "Course",       icon: "🏃", color: "var(--orange)" },
  { id: "cycling",  label: "Vélo",         icon: "🚴", color: "var(--green)" },
  { id: "strength", label: "Muscu",        icon: "🏋", color: "var(--red)" },
  { id: "hiit",     label: "HIIT",         icon: "🔥", color: "var(--pink)" },
  { id: "swim",     label: "Natation",     icon: "🏊", color: "var(--teal)" },
  { id: "mobility", label: "Mobilité",     icon: "🧘", color: "var(--purple)" },
  { id: "team",     label: "Sport co.",    icon: "⚽", color: "var(--blue)" },
  { id: "other",    label: "Autre",        icon: "•",  color: "var(--text-3)" },
];
const typeOf = (id) => SESSION_TYPES.find((t) => t.id === id) || SESSION_TYPES.at(-1);

/* ============================================================
   STATE + DATA LAYER
   ============================================================ */
let state = { checkins: {}, sessions: [], updatedAt: null };
let online = false;

async function loadData() {
  // 1) cache local immédiat
  try {
    const cached = JSON.parse(localStorage.getItem(LS_KEY));
    if (cached) state = normalize(cached);
  } catch {}
  // 2) tentative serveur (source de vérité)
  try {
    const r = await fetch(`/os/apps/aycycle/api/data?user=${encodeURIComponent(USER)}`);
    if (r.ok) {
      const j = await r.json();
      if (j.ok) {
        const server = normalize(j.data);
        // on garde le plus récent
        if (!state.updatedAt || (server.updatedAt && server.updatedAt >= state.updatedAt)
            || (server.sessions.length >= state.sessions.length)) {
          state = server;
        }
        online = true;
        localStorage.setItem(LS_KEY, JSON.stringify(state));
      }
    }
  } catch { online = false; }
}

function normalize(d) {
  return {
    checkins: d?.checkins || {},
    sessions: Array.isArray(d?.sessions) ? d.sessions : [],
    updatedAt: d?.updatedAt || null,
  };
}

async function persist() {
  state.updatedAt = new Date().toISOString();
  localStorage.setItem(LS_KEY, JSON.stringify(state));
  try {
    const r = await fetch("/os/apps/aycycle/api/data", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ user: USER, data: state }),
    });
    online = r.ok;
  } catch { online = false; }
  renderSync();
}

/* ============================================================
   CALCULS SPORTIFS
   ============================================================ */

// Score de récupération 0-100 (sommeil, énergie, courbatures, stress, FC repos)
function recoveryScore(c) {
  if (!c) return null;
  const sleep = clamp01((c.sleep ?? 7) / 8) * 100;            // 8h = optimal
  const energy = ((c.energy ?? 3) / 5) * 100;                  // 1-5
  const sore = ((6 - (c.soreness ?? 3)) / 5) * 100;            // inversé
  const stress = ((6 - (c.stress ?? 3)) / 5) * 100;            // inversé
  let score = 0.30 * sleep + 0.25 * energy + 0.25 * sore + 0.20 * stress;
  // pénalité FC de repos élevée vs ligne de base perso (si dispo)
  if (c.restHR) {
    const base = restBaseline();
    if (base) score -= clamp(((c.restHR - base) / base) * 100, -8, 18);
  }
  return Math.round(clamp(score, 0, 100));
}
function restBaseline() {
  const hrs = Object.values(state.checkins).map((c) => c.restHR).filter(Boolean);
  if (hrs.length < 3) return null;
  return hrs.reduce((a, b) => a + b, 0) / hrs.length;
}
function recoveryState(s) {
  if (s == null) return { label: "Aucune donnée", color: "var(--text-3)", advice: "Fais ton check-in du jour pour estimer ta forme." };
  if (s >= 80) return { label: "Optimal", color: "var(--green)", advice: "Corps frais — feu vert pour une séance intense." };
  if (s >= 60) return { label: "Bon", color: "var(--teal)", advice: "Bonne forme, entraînement normal possible." };
  if (s >= 40) return { label: "Modéré", color: "var(--yellow)", advice: "Privilégie une charge modérée, soigne ta récup." };
  return { label: "Faible", color: "var(--red)", advice: "Repos ou récup active recommandés aujourd'hui." };
}

// Charge sRPE (Foster) : durée(min) × RPE
const sessionLoad = (s) => Math.round((s.duration || 0) * (s.rpe || 0));

function loadOnDate(key) {
  return state.sessions.filter((s) => s.date === key).reduce((a, s) => a + sessionLoad(s), 0);
}
// Charge aiguë : total 7 derniers jours
function acuteLoad(ref = new Date()) {
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += loadOnDate(dateKey(addDays(ref, -i)));
  return sum;
}
// Charge chronique : moyenne hebdo sur 28 jours
function chronicLoad(ref = new Date()) {
  let sum = 0;
  for (let i = 0; i < 28; i++) sum += loadOnDate(dateKey(addDays(ref, -i)));
  return Math.round(sum / 4);
}
// ACWR = aiguë / chronique
function acwr(ref = new Date()) {
  const c = chronicLoad(ref);
  if (!c) return null;
  return acuteLoad(ref) / c;
}
function acwrState(r) {
  if (r == null) return { label: "—", color: "var(--text-3)", advice: "Pas assez d'historique (28 j) pour le ratio." };
  if (r < 0.8) return { label: "Sous-charge", color: "var(--blue)", advice: "Charge basse vs habitude — tu peux pousser un peu." };
  if (r <= 1.3) return { label: "Zone optimale", color: "var(--green)", advice: "Ratio idéal : progression sûre, risque bas." };
  if (r <= 1.5) return { label: "Vigilance", color: "var(--yellow)", advice: "Charge en hausse — surveille la récup." };
  return { label: "Risque élevé", color: "var(--red)", advice: "Pic de charge : risque de blessure accru, lève le pied." };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const clamp01 = (v) => clamp(v, 0, 1);

/* ============================================================
   COMPOSANTS SVG
   ============================================================ */
function ring(pct, color, size = 104, stroke = 12) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - clamp01(pct / 100));
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg)">
    <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--fill)" stroke-width="${stroke}"/>
    <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
      stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}"
      style="transition:stroke-dashoffset .9s cubic-bezier(.4,0,.2,1)"/>
  </svg>`;
}

function lineChart(points, color, { fill = true, h = 150 } = {}) {
  const w = 320, pad = 8;
  if (!points.length) return `<div class="empty"><p>Pas encore de données</p></div>`;
  const vals = points.map((p) => p.v);
  const max = Math.max(...vals, 1), min = Math.min(...vals, 0);
  const span = max - min || 1;
  const x = (i) => pad + (i * (w - pad * 2)) / Math.max(points.length - 1, 1);
  const y = (v) => h - pad - ((v - min) / span) * (h - pad * 2);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length-1).toFixed(1)},${h-pad} L${x(0).toFixed(1)},${h-pad} Z`;
  const dots = points.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="3" fill="${color}"/>`).join("");
  const labels = points.map((p, i) =>
    (i % Math.ceil(points.length / 6) === 0 || i === points.length - 1)
    ? `<text x="${x(i).toFixed(1)}" y="${h-1}" font-size="9" fill="var(--text-3)" text-anchor="middle">${p.l}</text>` : "").join("");
  return `<svg class="chart" viewBox="0 0 ${w} ${h+12}" preserveAspectRatio="none">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${color}" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    ${fill ? `<path d="${area}" fill="url(#g)"/>` : ""}
    <path d="${line}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    ${dots}${labels}
  </svg>`;
}

/* ============================================================
   RENDU DES VUES
   ============================================================ */
const VIEWS = { today: renderToday, load: renderLoad, recovery: renderRecovery, journal: renderJournal };
const TITLES = { today: "Aujourd'hui", load: "Charge", recovery: "Récupération", journal: "Journal" };
let currentTab = "today";

function renderAll() { VIEWS[currentTab](); renderSync(); }

/* ---------- AUJOURD'HUI ---------- */
function renderToday() {
  const el = $('[data-view="today"]');
  const c = state.checkins[todayKey()];
  const score = recoveryScore(c);
  const st = recoveryState(score);
  const todays = state.sessions.filter((s) => s.date === todayKey());
  const todayLoad = todays.reduce((a, s) => a + sessionLoad(s), 0);
  const r = acwr();

  el.innerHTML = `
    <div class="card">
      <div class="card-h"><span class="lbl">Forme du jour</span><span class="sub">${frDate(todayKey())}</span></div>
      <div class="hero">
        <div class="ring-wrap">
          ${ring(score ?? 0, st.color)}
          <div class="ring-center">
            <div class="big" style="color:${st.color}">${score ?? "—"}</div>
            <div class="small">/ 100</div>
          </div>
        </div>
        <div class="hero-meta">
          <div class="state" style="color:${st.color}">${st.label}</div>
          <p>${st.advice}</p>
        </div>
      </div>
    </div>

    <div class="grid2">
      <div class="card stat">
        <span class="lbl" style="color:var(--text-3)">Charge du jour</span>
        <div class="v" style="margin-top:6px">${todayLoad}<small> AU</small></div>
        <div class="k">${todays.length} séance${todays.length > 1 ? "s" : ""}</div>
      </div>
      <div class="card stat">
        <span class="lbl" style="color:var(--text-3)">Ratio A:C</span>
        <div class="v" style="margin-top:6px;color:${acwrState(r).color}">${r ? r.toFixed(2) : "—"}</div>
        <div class="k">${acwrState(r).label}</div>
      </div>
    </div>

    ${c ? metricBreakdown(c) : ""}

    <div class="section-label">Séances du jour</div>
    ${todays.length ? `<div class="card"><div class="log-list">${todays.map(logItem).join("")}</div></div>`
      : `<div class="card empty"><div class="e-ico">🏅</div><p>Aucune séance enregistrée.<br>Appuie sur + pour en ajouter une.</p></div>`}
  `;
  bindDeletes(el);
}

function metricBreakdown(c) {
  const rows = [
    { k: "Sommeil",     v: `${c.sleep ?? "—"} h`,  pct: clamp01((c.sleep ?? 0) / 9) * 100, color: "var(--indigo)", ico: "🌙" },
    { k: "Énergie",     v: `${c.energy ?? "—"}/5`, pct: ((c.energy ?? 0) / 5) * 100,       color: "var(--orange)", ico: "⚡" },
    { k: "Courbatures", v: `${c.soreness ?? "—"}/5`, pct: ((6 - (c.soreness ?? 3)) / 5) * 100, color: "var(--red)", ico: "💪" },
    { k: "Stress",      v: `${c.stress ?? "—"}/5`, pct: ((6 - (c.stress ?? 3)) / 5) * 100, color: "var(--teal)", ico: "🧠" },
  ];
  if (c.restHR) rows.push({ k: "FC repos", v: `${c.restHR} bpm`, pct: 100 - clamp(((c.restHR - 45) / 40) * 100, 0, 100), color: "var(--pink)", ico: "❤" });
  return `<div class="card">
    <div class="card-h"><span class="lbl">Détail du check-in</span></div>
    <div class="metrics">
      ${rows.map((r) => `<div class="metric">
        <div class="ico" style="background:${r.color}">${r.ico}</div>
        <div class="body">
          <div class="top"><span>${r.k}</span><b>${r.v}</b></div>
          <div class="bar"><span style="width:${r.pct.toFixed(0)}%;background:${r.color}"></span></div>
        </div>
      </div>`).join("")}
    </div>
  </div>`;
}

/* ---------- CHARGE ---------- */
function renderLoad() {
  const el = $('[data-view="load"]');
  const r = acwr();
  const st = acwrState(r);
  const acute = acuteLoad(), chronic = chronicLoad();

  // 7 derniers jours (microcycle)
  const week = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(new Date(), -i);
    week.push({ d, key: dateKey(d), load: loadOnDate(dateKey(d)) });
  }
  const maxW = Math.max(...week.map((w) => w.load), 1);
  const weekTotal = week.reduce((a, w) => a + w.load, 0);
  const todayK = todayKey();

  el.innerHTML = `
    <div class="card">
      <div class="card-h"><span class="lbl">Ratio charge aiguë : chronique</span></div>
      <div class="card-title" style="color:${st.color}">${r ? r.toFixed(2) : "—"} · ${st.label}</div>
      <div class="gauge-track">
        <div class="knob" style="left:${r ? clamp((r / 2) * 100, 2, 98) : 0}%"></div>
      </div>
      <div class="gauge-legend"><span>0.8</span><span>1.0</span><span>1.3</span><span>1.5+</span></div>
      <p class="sub" style="margin-top:10px">${st.advice}</p>
    </div>

    <div class="grid2">
      <div class="card stat">
        <span class="lbl" style="color:var(--text-3)">Aiguë · 7 j</span>
        <div class="v" style="margin-top:6px">${acute}<small> AU</small></div>
        <div class="k">charge récente</div>
      </div>
      <div class="card stat">
        <span class="lbl" style="color:var(--text-3)">Chronique · 28 j</span>
        <div class="v" style="margin-top:6px">${chronic}<small> AU</small></div>
        <div class="k">moy. hebdo</div>
      </div>
    </div>

    <div class="card">
      <div class="card-h">
        <span class="lbl">Microcycle · 7 jours</span>
        <span class="sub">${weekTotal} AU</span>
      </div>
      <div class="weekbars">
        ${week.map((w) => `<div class="col ${w.key === todayK ? "today" : ""}">
          <div class="bk" style="height:${(w.load / maxW * 100).toFixed(0)}%;background:${w.key === todayK ? "var(--blue)" : "var(--teal)"}"></div>
          <div class="day">${frShortDay(w.d)}</div>
        </div>`).join("")}
      </div>
    </div>

    <div class="card">
      <div class="card-h"><span class="lbl">Charge quotidienne · 14 j</span></div>
      ${lineChart(last14Load(), "var(--blue)")}
    </div>

    <div class="card sub" style="line-height:1.5">
      <b style="color:var(--text)">À propos</b><br>
      La charge est calculée en méthode <b>sRPE</b> (Foster) : durée × RPE en unités arbitraires (AU).
      Le ratio A:C compare ta charge des 7 derniers jours à ta moyenne sur 28 jours.
      La zone <b>0.8–1.3</b> reflète une progression sûre.
    </div>
  `;
}
function last14Load() {
  const pts = [];
  for (let i = 13; i >= 0; i--) {
    const d = addDays(new Date(), -i);
    pts.push({ v: loadOnDate(dateKey(d)), l: `${d.getDate()}/${d.getMonth() + 1}` });
  }
  return pts;
}

/* ---------- RÉCUP ---------- */
function renderRecovery() {
  const el = $('[data-view="recovery"]');
  const keys = Object.keys(state.checkins).sort();
  const pts = keys.slice(-14).map((k) => {
    const d = new Date(k + "T00:00:00");
    return { v: recoveryScore(state.checkins[k]) ?? 0, l: `${d.getDate()}/${d.getMonth() + 1}` };
  });
  const avg = pts.length ? Math.round(pts.reduce((a, p) => a + p.v, 0) / pts.length) : null;
  const base = restBaseline();

  const sleepPts = keys.slice(-14).map((k) => {
    const d = new Date(k + "T00:00:00");
    return { v: state.checkins[k].sleep ?? 0, l: `${d.getDate()}/${d.getMonth() + 1}` };
  });
  const avgSleep = sleepPts.length ? (sleepPts.reduce((a, p) => a + p.v, 0) / sleepPts.length) : null;

  el.innerHTML = `
    <div class="grid2">
      <div class="card stat">
        <span class="lbl" style="color:var(--text-3)">Récup moy. · 14 j</span>
        <div class="v" style="margin-top:6px">${avg ?? "—"}<small> /100</small></div>
        <div class="k">${pts.length} check-in</div>
      </div>
      <div class="card stat">
        <span class="lbl" style="color:var(--text-3)">FC repos base</span>
        <div class="v" style="margin-top:6px">${base ? Math.round(base) : "—"}<small> bpm</small></div>
        <div class="k">${base ? "ligne de base" : "≥ 3 mesures"}</div>
      </div>
    </div>

    <div class="card">
      <div class="card-h"><span class="lbl">Score de récupération · 14 j</span></div>
      ${lineChart(pts, "var(--green)")}
    </div>

    <div class="card">
      <div class="card-h">
        <span class="lbl">Sommeil · 14 j</span>
        <span class="sub">${avgSleep ? avgSleep.toFixed(1) + " h moy." : ""}</span>
      </div>
      ${lineChart(sleepPts, "var(--indigo)")}
    </div>

    ${keys.length ? "" : `<div class="card empty"><div class="e-ico">🌙</div><p>Fais ton premier check-in<br>pour suivre ta récupération.</p></div>`}
  `;
}

/* ---------- JOURNAL ---------- */
function renderJournal() {
  const el = $('[data-view="journal"]');
  const byDate = {};
  state.sessions.forEach((s) => { (byDate[s.date] ||= []).push(s); });
  // ajoute les jours avec check-in seul
  Object.keys(state.checkins).forEach((k) => { byDate[k] ||= []; });
  const days = Object.keys(byDate).sort().reverse();

  if (!days.length) {
    el.innerHTML = `<div class="card empty"><div class="e-ico">≡</div><p>Ton journal est vide.<br>Ajoute une séance ou un check-in avec +.</p></div>`;
    return;
  }

  el.innerHTML = days.map((k) => {
    const sess = byDate[k];
    const c = state.checkins[k];
    const score = recoveryScore(c);
    const dayLoad = sess.reduce((a, s) => a + sessionLoad(s), 0);
    return `<div class="log-day">
      <div class="section-label" style="display:flex;justify-content:space-between">
        <span>${frDate(k)}</span>
        <span>${dayLoad ? dayLoad + " AU" : ""}${score != null ? (dayLoad ? " · " : "") + "récup " + score : ""}</span>
      </div>
      <div class="card"><div class="log-list">
        ${sess.length ? sess.map(logItem).join("") : `<div class="log-item"><div class="ico" style="background:var(--green)">✓</div><div class="info"><div class="t">Check-in récupération</div><div class="s">Score ${score}/100</div></div></div>`}
      </div></div>
    </div>`;
  }).join("");
  bindDeletes(el);
}

function logItem(s) {
  const t = typeOf(s.type);
  return `<div class="log-item" data-id="${s.id}">
    <div class="ico" style="background:${t.color}">${t.icon}</div>
    <div class="info">
      <div class="t">${t.label}</div>
      <div class="s">${s.duration} min · RPE ${s.rpe}${s.note ? " · " + escapeHtml(s.note) : ""}</div>
    </div>
    <div class="load">${sessionLoad(s)}</div>
    <button class="del" data-del="${s.id}" aria-label="Supprimer">✕</button>
  </div>`;
}
function bindDeletes(scope) {
  $$("[data-del]", scope).forEach((b) => b.onclick = async () => {
    const id = b.dataset.del;
    state.sessions = state.sessions.filter((s) => s.id !== id);
    await persist();
    renderAll();
    toast("Séance supprimée");
  });
}
const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* ---------- Sync indicator ---------- */
function renderSync() {
  let host = $("#viewTitle");
  host.textContent = TITLES[currentTab];
}

/* ============================================================
   SHEET DE SAISIE
   ============================================================ */
let sheetMode = "session";
let draft = {};

function openSheet(mode = "session") {
  sheetMode = mode;
  draft = mode === "session"
    ? { type: "running", duration: 45, rpe: 6, note: "" }
    : { sleep: 7.5, energy: 3, soreness: 3, stress: 3, restHR: "" };
  $$(".seg").forEach((s) => s.classList.toggle("is-active", s.dataset.form === mode));
  renderSheet();
  const sheet = $("#sheet");
  sheet.hidden = false;
}
function closeSheet() { $("#sheet").hidden = true; }

function renderSheet() {
  const body = $("#sheetBody");
  body.innerHTML = sheetMode === "session" ? sessionForm() : checkinForm();
  bindSheet();
}

function sessionForm() {
  return `
    <div class="field">
      <label>Type de séance</label>
      <div class="chips" id="typeChips">
        ${SESSION_TYPES.map((t) => `<button class="chip ${t.id === draft.type ? "on" : ""}" data-type="${t.id}">${t.icon} ${t.label}</button>`).join("")}
      </div>
    </div>
    <div class="field">
      <label>Durée <span class="range-val" id="durVal">${draft.duration} min</span></label>
      <input type="range" id="dur" min="5" max="240" step="5" value="${draft.duration}">
    </div>
    <div class="field">
      <label>Intensité perçue (RPE)</label>
      <div class="scale" id="rpe">
        ${[...Array(10)].map((_, i) => `<button data-rpe="${i+1}" class="${i+1 === draft.rpe ? "on" : ""}">${i+1}</button>`).join("")}
      </div>
      <div class="scale-help"><span>Très léger</span><span>Maximal</span></div>
    </div>
    <div class="field">
      <label>Note (optionnel)</label>
      <textarea id="note" placeholder="Ressenti, contenu de séance…">${draft.note || ""}</textarea>
    </div>
    <div class="field sub" style="text-align:center;margin:-6px 0 14px">
      Charge estimée : <b style="color:var(--text)">${draft.duration * draft.rpe} AU</b>
    </div>
    <button class="btn-primary" id="save">Enregistrer la séance</button>
    <button class="btn-ghost" id="cancel">Annuler</button>
  `;
}

function checkinForm() {
  const scale = (key, lo, hi) => `<div class="scale" data-scale="${key}">
      ${[1,2,3,4,5].map((n) => `<button data-val="${n}" class="${n === draft[key] ? "on" : ""}">${n}</button>`).join("")}
    </div><div class="scale-help"><span>${lo}</span><span>${hi}</span></div>`;
  return `
    <div class="field">
      <label>Sommeil <span class="range-val" id="slpVal">${draft.sleep} h</span></label>
      <input type="range" id="sleep" min="0" max="12" step="0.5" value="${draft.sleep}">
    </div>
    <div class="field"><label>Énergie</label>${scale("energy", "Épuisé", "En forme")}</div>
    <div class="field"><label>Courbatures</label>${scale("soreness", "Aucune", "Intenses")}</div>
    <div class="field"><label>Stress</label>${scale("stress", "Détendu", "Stressé")}</div>
    <div class="field">
      <label>FC au repos (optionnel)</label>
      <input type="number" id="restHR" inputmode="numeric" placeholder="ex. 52" value="${draft.restHR || ""}">
    </div>
    <div class="field sub" style="text-align:center;margin:-6px 0 14px">
      Score estimé : <b style="color:var(--text)" id="previewScore">${recoveryScore(draft) ?? "—"}/100</b>
    </div>
    <button class="btn-primary" id="save">Enregistrer le check-in</button>
    <button class="btn-ghost" id="cancel">Annuler</button>
  `;
}

function bindSheet() {
  $("#cancel") && ($("#cancel").onclick = closeSheet);

  if (sheetMode === "session") {
    $$("#typeChips .chip").forEach((c) => c.onclick = () => {
      draft.type = c.dataset.type;
      $$("#typeChips .chip").forEach((x) => x.classList.toggle("on", x === c));
    });
    const dur = $("#dur");
    dur.oninput = () => { draft.duration = +dur.value; $("#durVal").textContent = draft.duration + " min"; updateSessionPreview(); };
    $$("#rpe button").forEach((b) => b.onclick = () => {
      draft.rpe = +b.dataset.rpe;
      $$("#rpe button").forEach((x) => x.classList.toggle("on", x === b));
      updateSessionPreview();
    });
    $("#note").oninput = (e) => draft.note = e.target.value;
    $("#save").onclick = saveSession;
  } else {
    const slp = $("#sleep");
    slp.oninput = () => { draft.sleep = +slp.value; $("#slpVal").textContent = draft.sleep + " h"; updateCheckinPreview(); };
    $$("[data-scale]").forEach((sc) => {
      const key = sc.dataset.scale;
      $$("button", sc).forEach((b) => b.onclick = () => {
        draft[key] = +b.dataset.val;
        $$("button", sc).forEach((x) => x.classList.toggle("on", x === b));
        updateCheckinPreview();
      });
    });
    $("#restHR").oninput = (e) => { draft.restHR = e.target.value ? +e.target.value : ""; updateCheckinPreview(); };
    $("#save").onclick = saveCheckin;
  }
}
function updateSessionPreview() {
  const host = $(".sheet-body .field.sub b");
  if (host) host.textContent = (draft.duration * draft.rpe) + " AU";
}
function updateCheckinPreview() {
  const host = $("#previewScore");
  if (host) host.textContent = (recoveryScore(draft) ?? "—") + "/100";
}

async function saveSession() {
  const s = {
    id: "s_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    date: todayKey(),
    type: draft.type, duration: draft.duration, rpe: draft.rpe,
    load: draft.duration * draft.rpe, note: (draft.note || "").trim().slice(0, 140),
  };
  state.sessions.push(s);
  await persist();
  closeSheet();
  renderAll();
  toast("Séance enregistrée 💪");
}
async function saveCheckin() {
  state.checkins[todayKey()] = {
    sleep: draft.sleep, energy: draft.energy, soreness: draft.soreness,
    stress: draft.stress, restHR: draft.restHR || null,
    recovery: recoveryScore(draft),
  };
  await persist();
  closeSheet();
  renderAll();
  toast("Check-in enregistré ✓");
}

/* ============================================================
   TOAST
   ============================================================ */
let toastT;
function toast(msg) {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg;
  requestAnimationFrame(() => t.classList.add("show"));
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove("show"), 1900);
}

/* ============================================================
   THÈME
   ============================================================ */
function initTheme() {
  const saved = localStorage.getItem("aycycle_theme");
  if (saved) document.documentElement.setAttribute("data-theme", saved);
  $("#themeToggle").onclick = () => {
    const cur = document.documentElement.getAttribute("data-theme")
      || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("aycycle_theme", next);
  };
}

/* ============================================================
   NAVIGATION
   ============================================================ */
function switchTab(tab) {
  currentTab = tab;
  $$(".view").forEach((v) => v.hidden = v.dataset.view !== tab);
  $$(".tab").forEach((t) => t.classList.toggle("is-active", t.dataset.tab === tab));
  $("#main").scrollTop = 0;
  window.scrollTo(0, 0);
  renderAll();
}

function bindUI() {
  $$(".tab").forEach((t) => t.onclick = () => switchTab(t.dataset.tab));
  $("#fab").onclick = () => openSheet("session");
  $(".sheet-backdrop").onclick = closeSheet;
  $$(".seg").forEach((s) => s.onclick = () => openSheet(s.dataset.form));
  initTheme();
}

/* ============================================================
   BOOT
   ============================================================ */
async function boot() {
  bindUI();
  await loadData();
  switchTab("today");
  // service worker (PWA)
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}
boot();
