// =================================================================
// GRAND PRIX LIVE — Client (affichage uniquement)
// -----------------------------------------------------------------
// Le client NE calcule aucun résultat. Il lit l'état public via
// Supabase (RLS), affiche le direct (Realtime), gère l'auth e-mail
// et envoie les paris à la RPC serveur `place_bet`.
// =================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/* =================================================================
   1. CONFIGURATION — À RENSEIGNER (clés PUBLIQUES, protégées par RLS)
   ================================================================= */
const SUPABASE_URL      = "https://dvmupacguoyknlryvwxw.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR2bXVwYWNndW95a25scnl2d3h3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAxNzA1MzksImV4cCI6MjA5NTc0NjUzOX0.bM8i4l2FfTZyIgiNcb7WpnyFg0pka5C31TJe30pS1J8";

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Calendrier (libellés d'affichage uniquement — non sensible).
const CALENDRIER = [
  "GP d'Australie", "GP de Bahreïn", "GP du Japon", "GP de Miami", "GP de Monaco",
  "GP d'Espagne", "GP de Grande-Bretagne", "GP d'Italie", "GP de Singapour", "GP d'Abu Dhabi"
];
const TOTAL_RACES = 10;

/* =================================================================
   2. ÉTAT CLIENT
   ================================================================= */
const state = {
  world: null,
  drivers: [],
  teams: [],
  lastRace: null,
  myBet: null,        // pari sur la saison courante
  session: null,
  profile: null,
  tab: "drivers",
  board: "balance",   // leaderboard : 'balance' (solde) | 'won' (gains cumulés)
  sel: { driver: null, team: null },
  history: [],
  chat: [],
  openHist: null,     // index de course ouvert dans l'historique
  lastNudge: 0
};

/* =================================================================
   3. HELPERS DOM / FORMAT
   ================================================================= */
const $  = (s) => document.querySelector(s);
const el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };
const fmtCote = (c) => Number(c).toFixed(2);
const fmtEuro = (n) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 2 }).format(Number(n));
const SVG_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

function toast(msg, ms = 3200) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add("hidden"), ms);
}

/* =================================================================
   4. CHARGEMENT DES DONNÉES
   ================================================================= */
async function loadWorld() {
  const { data } = await sb.from("world").select("*").eq("id", 1).maybeSingle();
  state.world = data;
}
async function loadGrid() {
  const [{ data: d }, { data: t }] = await Promise.all([
    sb.from("driver").select("*").order("id"),
    sb.from("team").select("*")
  ]);
  state.drivers = d || [];
  state.teams = t || [];
}
async function loadLastRace() {
  if (!state.world) return;
  const { data } = await sb.from("race_result")
    .select("*").eq("season", state.world.season)
    .order("race_no", { ascending: false }).limit(1).maybeSingle();
  state.lastRace = data || null;
}
async function loadMyBet() {
  if (!state.session || !state.world) { state.myBet = null; return; }
  const { data } = await sb.from("bet")
    .select("*").eq("season", state.world.season).maybeSingle();
  state.myBet = data || null;
}
async function loadProfile() {
  if (!state.session) { state.profile = null; return; }
  const { data } = await sb.from("profile").select("*").eq("id", state.session.user.id).maybeSingle();
  state.profile = data || null;
}
async function loadLeaderboard() {
  const col = state.board === "won" ? "total_won" : "balance";
  const { data } = await sb.from("profile").select("display_name,balance,total_won,id")
    .order(col, { ascending: false }).limit(20);
  renderLeaderboard(data || []);
}
async function loadHistory() {
  if (!state.world) { state.history = []; return; }
  const { data } = await sb.from("race_result")
    .select("*").eq("season", state.world.season)
    .order("race_no", { ascending: true });
  state.history = data || [];
}
async function loadChat() {
  const { data } = await sb.from("message")
    .select("*").order("created_at", { ascending: false }).limit(50);
  state.chat = (data || []).reverse();
  renderChat();
}

async function loadAll() {
  await loadWorld();
  await Promise.all([loadGrid(), loadLastRace(), loadHistory(), loadMyBet(), loadProfile(), loadLeaderboard(), loadChat()]);
  renderWallet();
  render();
}

/* =================================================================
   5. RENDU PRINCIPAL
   ================================================================= */
function render() {
  if (!state.world) return;
  const { phase, season, race_no } = state.world;

  // Statut.
  $("#seasonTag").textContent = `Saison ${season}`;
  const pill = $("#phasePill");
  $("#liveDot").classList.toggle("live", phase === "racing");
  pill.className = "phase-pill " + phase;
  pill.textContent = phase === "racing" ? "● En course" : "Paris ouverts";
  $("#progressFill").style.width = phase === "racing" ? `${(race_no / TOTAL_RACES) * 100}%` : "0%";

  // Bascule des panneaux.
  $("#betPanel").classList.toggle("hidden", phase !== "break");
  $("#racePanel").classList.toggle("hidden", phase !== "racing");

  if (phase === "break") renderBetPanel();
  else renderRacePanel();
}

/* ---------- Panneau paris (pause) ---------- */
function renderBetPanel() {
  const hasBet = !!state.myBet;
  $("#betForm").style.display = (state.session && !hasBet) ? "" : "none";
  $("#myBetCard").style.display = hasBet ? "" : "none";

  if (hasBet) {
    const d = state.drivers.find((x) => x.id === state.myBet.driver_id);
    const t = state.teams.find((x) => x.name === state.myBet.team);
    $("#myBetBody").innerHTML = `
      <div class="bet-summary">
        <div class="bet-chip"><div class="lbl">Pilote</div><div class="val">${d ? d.name : "?"}</div>
          <div class="odd num">${d ? fmtCote(d.odds) : ""} · ${fmtEuro(state.myBet.stake)}</div></div>
        <div class="bet-chip"><div class="lbl">Écurie</div><div class="val">${state.myBet.team}</div>
          <div class="odd num">${t ? fmtCote(t.odds) : ""} · ${fmtEuro(state.myBet.stake)}</div></div>
      </div>`;
    return;
  }

  if (!state.session) return; // le formulaire est masqué ; invite à se connecter via le bouton

  // Listes triées par cote croissante (favoris d'abord).
  const drivers = state.drivers.slice().sort((a, b) => a.odds - b.odds);
  const teams = state.teams.slice().sort((a, b) => a.odds - b.odds);
  const lp = $("#driverPicker"), lt = $("#teamPicker");
  lp.innerHTML = ""; lt.innerHTML = "";
  drivers.forEach((d) => lp.appendChild(pickRow("driver", d.id, d.name, d.team, d.color, d.odds)));
  teams.forEach((t) => lt.appendChild(pickRow("team", t.name, t.name, `Cote constructeur`, t.color, t.odds)));
  refreshBetButton();
}

function pickRow(type, id, nom, sous, color, cote) {
  const li = el("li", "pick-row");
  li.dataset.type = type; li.dataset.id = id;
  const dot = el("span", "team-dot"); dot.style.background = color;
  const main = el("div", "pick-main");
  const n = el("div", "pick-name"); n.textContent = nom;
  const s = el("div", "pick-sub"); s.textContent = sous;
  main.append(n, s);
  const odd = el("span", "pick-odd num"); odd.textContent = fmtCote(cote);
  const chk = el("span", "pick-check"); chk.innerHTML = SVG_CHECK;
  li.append(dot, main, odd, chk);
  li.addEventListener("click", () => {
    const list = type === "driver" ? "#driverPicker" : "#teamPicker";
    $(list).querySelectorAll(".pick-row").forEach((r) => r.classList.remove("selected"));
    li.classList.add("selected");
    state.sel[type] = id;
    refreshBetButton();
  });
  return li;
}
function refreshBetButton() {
  $("#placeBetBtn").disabled = !(state.sel.driver !== null && state.sel.team !== null);
}

/* ---------- Vue course (racing) ---------- */
function renderRacePanel() {
  // Récap pari du joueur.
  const box = $("#liveBetSummary");
  if (state.myBet) {
    const d = state.drivers.find((x) => x.id === state.myBet.driver_id);
    const t = state.teams.find((x) => x.name === state.myBet.team);
    box.style.display = "";
    box.innerHTML = `
      <div class="bet-chip"><div class="lbl">Votre pilote</div><div class="val">${d ? d.name : "?"}</div>
        <div class="odd num">${d ? fmtCote(d.odds) : ""}</div></div>
      <div class="bet-chip"><div class="lbl">Votre écurie</div><div class="val">${state.myBet.team}</div>
        <div class="odd num">${t ? fmtCote(t.odds) : ""}</div></div>`;
  } else {
    box.style.display = "none";
  }

  renderLastRace();
  renderStandings();
  renderHistory();
}

/* ---------- Historique des courses (accordéon) ---------- */
function renderHistory() {
  const box = $("#history");
  if (!box) return;
  if (!state.history.length) {
    box.innerHTML = '<div class="hist-empty">Aucune course disputée pour l\'instant.</div>';
    return;
  }
  box.innerHTML = "";
  // Plus récente en haut.
  state.history.slice().reverse().forEach((race) => {
    const cl = race.classification;
    const p1 = cl.find((r) => !r.dnf && r.pos === 1);
    const item = el("div", "hist-item" + (state.openHist === race.race_no ? " open" : ""));

    const head = el("div", "hist-head");
    head.innerHTML = `
      <span class="hist-rno num">${race.race_no}</span>
      <span class="hist-main">
        <span class="hist-name">${race.name}</span>
        <span class="hist-winner">🏆 ${p1 ? p1.name : "—"}</span>
      </span>
      <span class="hist-chev">▶</span>`;
    head.addEventListener("click", () => {
      state.openHist = state.openHist === race.race_no ? null : race.race_no;
      renderHistory();
    });

    const body = el("div", "hist-body");
    let ol = '<ol>';
    cl.forEach((r) => {
      const posCls = !r.dnf && r.pos <= 3 ? `p${r.pos}` : "";
      const right = r.dnf ? '<span class="dnf-tag">DNF</span>'
        : `<span class="res-pts num ${r.points === 0 ? "zero" : ""}">${r.points > 0 ? "+" + r.points : "0"}</span>`;
      ol += `<li class="hist-row">
        <span class="pos ${posCls} num">${r.dnf ? "—" : r.pos}</span>
        <span class="res-name">${r.name}</span>
        <span class="res-team" style="color:${r.color}">${r.team}</span>${right}</li>`;
    });
    ol += "</ol>";
    body.innerHTML = ol;

    item.append(head, body);
    box.appendChild(item);
  });
}

function renderLastRace() {
  const box = $("#raceResult");
  if (!state.lastRace) { box.classList.add("hidden"); return; }
  box.classList.remove("hidden");
  const cl = state.lastRace.classification;
  let html = `<h3>${state.lastRace.name}</h3>
    <div class="rr-sub">Course ${state.lastRace.race_no}/${TOTAL_RACES} · classement complet</div>
    <ol class="result-list">`;
  cl.forEach((r, i) => {
    const posCls = !r.dnf && r.pos <= 3 ? `p${r.pos}` : "";
    const mine = state.myBet && r.driver_id === state.myBet.driver_id;
    const delay = Math.min(i * 0.025, 0.5);
    const right = r.dnf ? '<span class="dnf-tag">DNF</span>'
      : `<span class="res-pts num ${r.points === 0 ? "zero" : ""}">${r.points > 0 ? "+" + r.points : "0"}</span>`;
    html += `<li class="result-row" style="animation-delay:${delay}s">
      <span class="pos ${posCls} num">${r.dnf ? "—" : r.pos}</span>
      <span class="res-name">${r.name}${mine ? ' <span class="you-tag">VOUS</span>' : ""}</span>
      <span class="res-team" style="color:${r.color}">${r.team}</span>
      ${right}</li>`;
  });
  html += "</ol>";
  box.innerHTML = html;
  box.style.animation = "none"; void box.offsetWidth; box.style.animation = "";
}

function renderStandings() {
  const box = $("#standings");
  box.innerHTML = "";
  if (state.tab === "drivers") {
    const rows = state.drivers.slice().sort((a, b) =>
      (b.points - a.points) || (b.wins - a.wins) || a.name.localeCompare(b.name));
    rows.forEach((d, i) => box.appendChild(standRow(
      i + 1, d.color, d.name, d.team, d.points,
      state.myBet && d.id === state.myBet.driver_id)));
  } else {
    const rows = state.teams.slice().sort((a, b) =>
      (b.points - a.points) || a.name.localeCompare(b.name));
    rows.forEach((t, i) => box.appendChild(standRow(
      i + 1, t.color, t.name, "", t.points,
      state.myBet && t.name === state.myBet.team)));
  }
}
function standRow(pos, color, name, sub, pts, mine) {
  const row = el("div", "stand-row" + (mine ? " mine" : ""));
  row.innerHTML = `<span class="stand-pos num">${pos}</span>
    <span class="team-dot" style="background:${color}"></span>
    <span class="stand-name">${name}</span>
    <span class="stand-sub">${sub}</span>
    <span class="stand-pts num">${pts}</span>`;
  return row;
}

function renderLeaderboard(rows) {
  const box = $("#leaderboard");
  box.innerHTML = "";
  if (!rows.length) { box.innerHTML = '<div class="empty">Aucun joueur pour l\'instant.</div>'; return; }
  rows.forEach((p, i) => {
    const mine = state.session && p.id === state.session.user.id;
    const val = state.board === "won" ? p.total_won : p.balance;
    const row = el("div", "stand-row" + (mine ? " mine" : ""));
    row.innerHTML = `<span class="stand-pos num">${i + 1}</span>
      <span class="stand-name">${escapeHtml(p.display_name)}</span>
      <span class="stand-pts num">${fmtEuro(val)}</span>`;
    box.appendChild(row);
  });
}

/* ---------- Chat live ---------- */
function renderChat() {
  const box = $("#chatMessages");
  if (!box) return;
  if (!state.chat || !state.chat.length) {
    box.innerHTML = '<div class="chat-empty">Soyez le premier à écrire 👋</div>';
  } else {
    const myId = state.session ? state.session.user.id : null;
    box.innerHTML = state.chat.map((m) => {
      const me = m.user_id === myId;
      const h = new Date(m.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
      return `<div class="chat-msg"><span class="who ${me ? "me" : ""}">${escapeHtml(m.display_name)}</span>
        <span class="txt">${escapeHtml(m.content)}</span><span class="when num">${h}</span></div>`;
    }).join("");
    box.scrollTop = box.scrollHeight;
  }
  // Verrou de l'input selon connexion.
  $("#chatInputRow").style.display = state.session ? "" : "none";
  $("#chatLocked").style.display = state.session ? "none" : "";
}

async function sendChat() {
  if (!state.session) { openAuth(); return; }
  const input = $("#chatInput");
  const content = input.value.trim();
  if (!content) return;
  input.value = "";
  // user_id et display_name sont fixés par le serveur (trigger) — on n'envoie que le texte.
  const { error } = await sb.from("message").insert({ content });
  if (error) { toast("Message non envoyé."); input.value = content; }
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

function renderWallet() {
  const chip = $("#walletChip"), btn = $("#authBtn");
  if (state.session) {
    chip.classList.remove("hidden");
    $("#walletAmt").textContent = state.profile ? fmtEuro(state.profile.balance) : "—";
    btn.textContent = "Déconnexion";
  } else {
    chip.classList.add("hidden");
    btn.textContent = "Se connecter";
  }
}

/* =================================================================
   6. COMPTE À REBOURS (synchronisé sur next_event_at du serveur)
   ================================================================= */
function tickCountdown() {
  if (!state.world) return;
  const remaining = new Date(state.world.next_event_at).getTime() - Date.now();
  const sec = Math.max(0, Math.floor(remaining / 1000));
  const mm = Math.floor(sec / 60), ss = sec % 60;
  $("#countdown").textContent = `${mm}:${String(ss).padStart(2, "0")}`;

  const { phase, season, race_no } = state.world;
  if (remaining <= 0) {
    $("#statusSub").textContent = "En attente du serveur…";
    nudgeServer(); // déclenche le moteur si personne ne l'a fait (sécurisé côté serveur)
  } else if (phase === "break") {
    $("#statusSub").textContent = `Saison ${season} — placez vos paris avant le départ`;
  } else {
    const next = CALENDRIER[race_no] || "dernière course";
    $("#statusSub").textContent = race_no >= TOTAL_RACES
      ? "Fin de saison imminente" : `Prochaine : ${next} (${race_no + 1}/${TOTAL_RACES})`;
  }
}

// Best-effort : pousse le moteur quand le minuteur expire (le serveur
// reste seul juge ; impossible de fausser un résultat depuis ici).
async function nudgeServer() {
  const now = Date.now();
  if (now - state.lastNudge < 4000) return;
  state.lastNudge = now;
  try { await fetch("/.netlify/functions/gplive-tick", { method: "POST" }); } catch (_) {}
}

// Amorçage à froid : tant que le serveur n'a pas créé le monde, on le réveille.
async function ensureWorld() {
  if (state.world) return;
  state._boot = (state._boot || 0) + 1;
  $("#phasePill").textContent = "Démarrage…";
  $("#countdown").textContent = "…";
  $("#statusSub").textContent = state._boot <= 12
    ? "Initialisation du championnat… (quelques secondes)"
    : "Le serveur ne répond pas. Vérifiez SUPABASE_SERVICE_ROLE_KEY sur Netlify et que schema.sql a été exécuté.";
  await nudgeServer();
  if (state._boot <= 24) setTimeout(async () => { await loadWorld(); if (state.world) await loadAll(); ensureWorld(); }, 4000);
}

/* =================================================================
   7. REALTIME
   ================================================================= */
function subscribeRealtime() {
  sb.channel("gp-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "world" }, async (p) => {
      const prevSeason = state.world ? state.world.season : null;
      const firstBoot = state.world === null;
      state.world = p.new;
      // Premier amorçage (INSERT) → on (re)charge tout.
      if (firstBoot) { await loadAll(); return; }
      // Nouvelle saison → recharge grille, cotes, mon pari, et notifie le règlement.
      if (prevSeason !== null && p.new.season !== prevSeason) {
        await Promise.all([loadGrid(), loadMyBet(), loadProfile(), loadLeaderboard()]);
        state.lastRace = null;
        state.history = [];
        state.openHist = null;
        state.sel = { driver: null, team: null };
        annoncerReglement(prevSeason);
        renderWallet();
      }
      render();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "race_result" }, async (p) => {
      state.lastRace = p.new;
      if (state.world && p.new.season === state.world.season) state.history.push(p.new);
      await loadGrid(); // points mis à jour
      render();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "message" }, (p) => {
      state.chat.push(p.new);
      if (state.chat.length > 80) state.chat.shift();
      renderChat();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "profile" }, async () => {
      await Promise.all([loadProfile(), loadLeaderboard()]);
      renderWallet();
    })
    .subscribe();
}

// Notifie le joueur du résultat de son pari réglé (saison précédente).
async function annoncerReglement(season) {
  if (!state.session) return;
  const { data } = await sb.from("bet").select("*")
    .eq("season", season).eq("settled", true).maybeSingle();
  if (!data) return;
  if (data.payout > 0) toast(`🏆 Pari gagné ! +${fmtEuro(data.payout)}`);
  else toast("Pari de la saison perdu. Nouvelle saison, nouvelle chance !");
}

/* =================================================================
   8. PARIS
   ================================================================= */
async function placeBet() {
  if (!state.session) { openAuth(); return; }
  const stake = Math.max(1, parseInt($("#stakeInput").value, 10) || 100);
  $("#placeBetBtn").disabled = true;
  $("#betError").textContent = "";

  const { error } = await sb.rpc("place_bet", {
    p_driver_id: state.sel.driver, p_team: state.sel.team, p_stake: stake
  });

  if (error) {
    $("#placeBetBtn").disabled = false;
    $("#betError").textContent = messageErreurPari(error.message);
    return;
  }
  await Promise.all([loadMyBet(), loadProfile(), loadLeaderboard()]);
  renderWallet();
  render();
  toast("Pari enregistré. Bonne chance !");
}

function messageErreurPari(msg = "") {
  if (msg.includes("BETTING_CLOSED"))      return "Les paris sont fermés (course en cours).";
  if (msg.includes("ALREADY_BET"))         return "Vous avez déjà parié cette saison.";
  if (msg.includes("INSUFFICIENT_FUNDS"))  return "Solde insuffisant pour cette mise.";
  if (msg.includes("AUTH_REQUIRED"))       return "Connectez-vous pour parier.";
  return "Impossible d'enregistrer le pari. Réessayez.";
}

/* =================================================================
   9. AUTHENTIFICATION (e-mail + mot de passe)
   ================================================================= */
let authMode = "login"; // 'login' | 'signup'

function openAuth() { $("#authModal").classList.remove("hidden"); setAuthMode("login"); }
function closeAuth() { $("#authModal").classList.add("hidden"); $("#authError").textContent = ""; }

function setAuthMode(mode) {
  authMode = mode;
  const signup = mode === "signup";
  $("#authTitle").textContent = signup ? "Créer un compte" : "Connexion";
  $("#authSub").textContent = signup
    ? "Inscrivez-vous pour parier et grimper au classement."
    : "Connectez-vous pour parier et entrer dans le classement.";
  $("#nameField").style.display = signup ? "" : "none";
  $("#authSubmit").textContent = signup ? "Créer mon compte" : "Se connecter";
  $("#switchText").textContent = signup ? "Déjà inscrit ?" : "Pas encore de compte ?";
  $("#switchLink").textContent = signup ? "Se connecter" : "Créer un compte";
  $("#authError").textContent = "";
  $("#passInput").autocomplete = signup ? "new-password" : "current-password";
}

async function submitAuth() {
  const email = $("#emailInput").value.trim();
  const pass = $("#passInput").value;
  const err = $("#authError");
  err.textContent = "";
  if (!email || !pass) { err.textContent = "E-mail et mot de passe requis."; return; }
  $("#authSubmit").disabled = true;

  try {
    if (authMode === "signup") {
      const name = ($("#nameInput").value.trim()) || email.split("@")[0];
      const { data, error } = await sb.auth.signUp({
        email, password: pass, options: { data: { display_name: name } }
      });
      if (error) throw error;
      if (!data.session) { // confirmation e-mail activée sur le projet
        err.style.color = "var(--ink-2)";
        err.textContent = "Compte créé. Vérifiez vos e-mails pour confirmer, puis connectez-vous.";
        $("#authSubmit").disabled = false;
        return;
      }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password: pass });
      if (error) throw error;
    }
    closeAuth();
  } catch (e) {
    err.style.color = "var(--red)";
    err.textContent = traduireAuth(e.message || "");
  } finally {
    $("#authSubmit").disabled = false;
  }
}

function traduireAuth(m) {
  if (/invalid login credentials/i.test(m)) return "Identifiants invalides.";
  if (/already registered/i.test(m))        return "Cet e-mail est déjà utilisé.";
  if (/password/i.test(m) && /6/.test(m))   return "Mot de passe : 6 caractères minimum.";
  if (/email/i.test(m) && /valid/i.test(m)) return "Adresse e-mail invalide.";
  return "Erreur d'authentification. Réessayez.";
}

/* =================================================================
   10. INITIALISATION & ÉVÉNEMENTS
   ================================================================= */
function bindEvents() {
  $("#authBtn").addEventListener("click", async () => {
    if (state.session) await sb.auth.signOut();
    else openAuth();
  });
  $("#authClose").addEventListener("click", closeAuth);
  $("#authModal").addEventListener("click", (e) => { if (e.target.id === "authModal") closeAuth(); });
  $("#switchLink").addEventListener("click", (e) => { e.preventDefault(); setAuthMode(authMode === "login" ? "signup" : "login"); });
  $("#authSubmit").addEventListener("click", submitAuth);
  $("#passInput").addEventListener("keydown", (e) => { if (e.key === "Enter") submitAuth(); });
  $("#placeBetBtn").addEventListener("click", placeBet);

  // Onglets de classement (pilotes / constructeurs).
  document.querySelectorAll("#racePanel .seg-btn").forEach((b) =>
    b.addEventListener("click", () => {
      document.querySelectorAll("#racePanel .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.tab = b.dataset.tab;
      renderStandings();
    }));

  // Bascule leaderboard : solde / gains cumulés.
  document.querySelectorAll("#boardSwitch .seg-btn").forEach((b) =>
    b.addEventListener("click", async () => {
      document.querySelectorAll("#boardSwitch .seg-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.board = b.dataset.board;
      await loadLeaderboard();
    }));

  // Chat.
  $("#chatSend").addEventListener("click", sendChat);
  $("#chatInput").addEventListener("keydown", (e) => { if (e.key === "Enter") sendChat(); });
}

async function init() {
  if (SUPABASE_URL.includes("VOTRE-PROJET")) {
    $("#statusSub").textContent = "⚠️ Configurez SUPABASE_URL et SUPABASE_ANON_KEY dans app.js.";
    return;
  }
  bindEvents();

  // Session courante + réactions aux changements d'auth.
  const { data: { session } } = await sb.auth.getSession();
  state.session = session;
  sb.auth.onAuthStateChange(async (_event, s) => {
    state.session = s;
    await Promise.all([loadProfile(), loadMyBet()]);
    renderWallet();
    renderChat();
    render();
  });

  await loadAll();
  subscribeRealtime();
  tickCountdown();
  setInterval(tickCountdown, 1000);
  ensureWorld(); // si la table world est vide, réveille le serveur jusqu'à init

  // Filet de sécurité : si l'onglet revient au premier plan, on resynchronise.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadAll(); });
}

init();
