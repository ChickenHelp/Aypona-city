// =================================================================
// GRAND PRIX LIVE — Moteur de jeu (Netlify Scheduled Function)
// -----------------------------------------------------------------
// S'exécute toutes les minutes (cron). Avance le monde selon le
// planning stocké en base : 1 course / 2 min, pause 5 min entre
// saisons. TOUTE la logique sensible vit ici (service role) :
// génération des saisons, cotes Monte-Carlo, simulation + DNF,
// règlement des paris. Le client ne calcule jamais rien.
// =================================================================

import { createClient } from "@supabase/supabase-js";

// ---------- Paramètres du jeu ----------
const TOTAL_RACES      = 10;     // courses par saison
const RACE_INTERVAL_S  = 120;    // 2 minutes entre deux courses
const SEASON_BREAK_S   = 300;    // 5 minutes de pause (fenêtre de paris)
const POINTS           = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const EXP_PERF         = 2.4;    // concentration de l'avantage des favoris
const P_DNF            = 0.07;   // probabilité d'abandon par course/pilote
const MC_SEASONS       = 2500;   // simulations Monte-Carlo pour les cotes
const MARGE_BOOK       = 0.07;   // marge bookmaker
const COTE_MIN         = 1.05;
const COTE_MAX         = 99.0;
const SEASON_VARIANCE  = 8;      // amplitude de variation de la hiérarchie entre saisons
                                 // (↑ = saisons plus imprévisibles, outsiders favorisés plus souvent)

const CALENDRIER = [
  "GP d'Australie", "GP de Bahreïn", "GP du Japon", "GP de Miami", "GP de Monaco",
  "GP d'Espagne", "GP de Grande-Bretagne", "GP d'Italie", "GP de Singapour", "GP d'Abu Dhabi"
];

// ---------- Grille 2026 (réelle) ----------
// [nom écurie, force de base, couleur]
const TEAMS = [
  ["McLaren",       96, "#ff8000"],
  ["Ferrari",       90, "#e8002d"],
  ["Red Bull",      89, "#1e2a78"],
  ["Mercedes",      88, "#00a19c"],
  ["Williams",      76, "#1e90ff"],
  ["Aston Martin",  72, "#00665e"],
  ["Racing Bulls",  70, "#2b4c8c"],
  ["Alpine",        66, "#ff2d8b"],
  ["Haas",          65, "#8e1d2d"],
  ["Audi",          62, "#4a4a4f"],
  ["Cadillac",      55, "#b8860b"]
];

// [nom pilote, index écurie, bonus talent]
const DRIVERS = [
  ["Lando Norris",        0,  5], ["Oscar Piastri",       0,  5],
  ["Charles Leclerc",     1,  4], ["Lewis Hamilton",      1,  4],
  ["Max Verstappen",      2,  6], ["Isack Hadjar",        2,  0],
  ["George Russell",      3,  4], ["Kimi Antonelli",      3,  2],
  ["Alex Albon",          4,  2], ["Carlos Sainz",        4,  2],
  ["Fernando Alonso",     5,  4], ["Lance Stroll",        5,  0],
  ["Liam Lawson",         6,  0], ["Arvid Lindblad",      6, -1],
  ["Pierre Gasly",        7,  1], ["Franco Colapinto",    7,  0],
  ["Esteban Ocon",        8,  1], ["Oliver Bearman",      8,  1],
  ["Nico Hülkenberg",     9,  1], ["Gabriel Bortoleto",   9,  0],
  ["Sergio Pérez",       10,  2], ["Valtteri Bottas",    10,  1]
];

// =================================================================
// Helpers aléatoires
// =================================================================
function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// =================================================================
// Simulation d'une course (Plackett–Luce + DNF)
// Renvoie un classement [{driver_id, pos, points, dnf}]
// =================================================================
function simulerCourse(strengths) {
  const n = strengths.length;
  const dnf = strengths.map(() => Math.random() < P_DNF);

  // Finishers triés par clé pondérée (favoris devant, surprises possibles).
  const finishers = [];
  for (let i = 0; i < n; i++) {
    if (!dnf[i]) {
      const key = -Math.log(Math.random()) / Math.pow(strengths[i], EXP_PERF);
      finishers.push({ id: i, key });
    }
  }
  finishers.sort((a, b) => a.key - b.key);

  // Les abandons sont classés en fond de grille (ordre aléatoire).
  const abandons = [];
  for (let i = 0; i < n; i++) if (dnf[i]) abandons.push(i);
  for (let i = abandons.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [abandons[i], abandons[j]] = [abandons[j], abandons[i]];
  }

  const classement = [];
  finishers.forEach((f, idx) => {
    const pos = idx + 1;
    classement.push({ driver_id: f.id, pos, points: pos <= 10 ? POINTS[pos - 1] : 0, dnf: false });
  });
  abandons.forEach((id, idx) => {
    classement.push({ driver_id: id, pos: finishers.length + idx + 1, points: 0, dnf: true });
  });
  return classement;
}

// =================================================================
// Cotes par Monte-Carlo (même moteur => cohérence parfaite)
// =================================================================
function calculerCotes(strengths, teamOf, nbTeams) {
  const nbDrivers = strengths.length;
  const titresD = new Array(nbDrivers).fill(0);
  const titresT = new Array(nbTeams).fill(0);

  for (let s = 0; s < MC_SEASONS; s++) {
    const ptsD = new Array(nbDrivers).fill(0);
    const ptsT = new Array(nbTeams).fill(0);
    for (let c = 0; c < TOTAL_RACES; c++) {
      const cl = simulerCourse(strengths);
      for (const row of cl) {
        ptsD[row.driver_id] += row.points;
        ptsT[teamOf[row.driver_id]] += row.points;
      }
    }
    let cd = 0;
    for (let i = 1; i < nbDrivers; i++)
      if (ptsD[i] > ptsD[cd] || (ptsD[i] === ptsD[cd] && strengths[i] > strengths[cd])) cd = i;
    titresD[cd]++;
    let ct = 0;
    for (let i = 1; i < nbTeams; i++) if (ptsT[i] > ptsT[ct]) ct = i;
    titresT[ct]++;
  }

  const versCote = (w) => {
    const prob = (w + 1) / (MC_SEASONS + 2);              // lissage de Laplace
    const cote = (1 / prob) * (1 - MARGE_BOOK);           // marge bookmaker
    return Math.round(Math.min(COTE_MAX, Math.max(COTE_MIN, cote)) * 100) / 100;
  };
  return { cotesD: titresD.map(versCote), cotesT: titresT.map(versCote) };
}

// =================================================================
// Génération d'une nouvelle saison (forces + cotes)
// =================================================================
function genererSaison() {
  const teamNoise = TEAMS.map(() => gauss() * SEASON_VARIANCE);  // variation inter-saison
  const strengths = DRIVERS.map(([_, ti, skill]) =>
    Math.max(20, TEAMS[ti][1] + teamNoise[ti] + skill + gauss() * 2)
  );
  const teamOf = DRIVERS.map((d) => d[1]);
  const { cotesD, cotesT } = calculerCotes(strengths, teamOf, TEAMS.length);
  return { strengths, cotesD, cotesT };
}

// =================================================================
// Détermination des champions (règle simple : points, puis victoires,
// puis force — départage interne au moteur)
// =================================================================
function championPilote(drivers, strengthsById) {
  return drivers.slice().sort((a, b) =>
    (b.points - a.points) || (b.wins - a.wins) ||
    (strengthsById[b.id] - strengthsById[a.id])
  )[0];
}
function championEcurie(teams) {
  return teams.slice().sort((a, b) => (b.points - a.points) || (a.name < b.name ? -1 : 1))[0];
}

// =================================================================
// Accès Supabase (service role : bypass RLS — clé SECRÈTE serveur)
// =================================================================
function sbClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Variables SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY manquantes");
  return createClient(url, key, { auth: { persistSession: false } });
}

const nowPlus = (sec) => new Date(Date.now() + sec * 1000).toISOString();

// Écrit en base une nouvelle saison (drivers/team réinitialisés + cotes + secrets).
async function appliquerNouvelleSaison(sb, season) {
  const { strengths, cotesD, cotesT } = genererSaison();

  // Écuries : reset points + nouvelles cotes.
  for (let ti = 0; ti < TEAMS.length; ti++) {
    const [name, , color] = TEAMS[ti];
    await sb.from("team").upsert({
      name, color, odds: cotesT[ti], points: 0, finishes: {}
    });
  }
  // Pilotes : reset points + nouvelles cotes + secret force.
  for (let id = 0; id < DRIVERS.length; id++) {
    const [name, ti] = DRIVERS[id];
    const [teamName, , color] = TEAMS[ti];
    await sb.from("driver").upsert({
      id, name, team: teamName, color, odds: cotesD[id], points: 0, wins: 0, finishes: {}
    });
    await sb.from("driver_secret").upsert({ driver_id: id, strength: strengths[id] });
  }
}

// Lit l'état de jeu (drivers + secrets) pour simuler une course.
async function chargerEtat(sb) {
  const [{ data: drivers }, { data: teams }, { data: secrets }] = await Promise.all([
    sb.from("driver").select("*").order("id"),
    sb.from("team").select("*"),
    sb.from("driver_secret").select("*")
  ]);
  const strengthsById = {};
  secrets.forEach((s) => (strengthsById[s.driver_id] = Number(s.strength)));
  return { drivers, teams, strengthsById };
}

// Joue une course « pour de vrai » et met à jour points/classements.
async function jouerCourse(sb, world) {
  const { drivers, teams, strengthsById } = await chargerEtat(sb);
  const strengths = drivers.map((d) => strengthsById[d.id]);
  const teamByDriver = {};
  drivers.forEach((d) => (teamByDriver[d.id] = d.team));

  const classement = simulerCourse(strengths);
  const raceNo = world.race_no + 1;

  // Agrège points + count-back par pilote et par écurie.
  const dMap = Object.fromEntries(drivers.map((d) => [d.id, d]));
  const tMap = Object.fromEntries(teams.map((t) => [t.name, t]));
  const detail = [];

  for (const row of classement) {
    const d = dMap[row.driver_id];
    const t = tMap[d.team];
    d.points += row.points;
    d.finishes[row.pos] = (d.finishes[row.pos] || 0) + 1;
    if (row.pos === 1) d.wins += 1;
    t.points += row.points;
    t.finishes[row.pos] = (t.finishes[row.pos] || 0) + 1;
    detail.push({
      pos: row.pos, driver_id: d.id, name: d.name,
      team: d.team, color: d.color, points: row.points, dnf: row.dnf
    });
  }

  // Persiste les classements mis à jour.
  for (const d of drivers) {
    await sb.from("driver").update({ points: d.points, wins: d.wins, finishes: d.finishes }).eq("id", d.id);
  }
  for (const t of teams) {
    await sb.from("team").update({ points: t.points, finishes: t.finishes }).eq("name", t.name);
  }
  // Publie le résultat (déclenche le realtime côté clients).
  await sb.from("race_result").insert({
    season: world.season, race_no: raceNo, name: CALENDRIER[raceNo - 1], classification: detail
  });

  return raceNo;
}

// Règle tous les paris d'une saison terminée et crédite les soldes.
async function reglerParis(sb, season) {
  const { drivers, teams, strengthsById } = await chargerEtat(sb);
  const champD = championPilote(drivers, strengthsById);
  const champT = championEcurie(teams);

  const { data: paris } = await sb.from("bet")
    .select("*").eq("season", season).eq("settled", false);
  if (!paris) return;

  const driverOdds = Object.fromEntries(drivers.map((d) => [d.id, Number(d.odds)]));
  const teamOdds = Object.fromEntries(teams.map((t) => [t.name, Number(t.odds)]));

  for (const b of paris) {
    const wonD = b.driver_id === champD.id;
    const wonT = b.team === champT.name;
    const payout =
      (wonD ? Number(b.stake) * driverOdds[b.driver_id] : 0) +
      (wonT ? Number(b.stake) * teamOdds[b.team] : 0);

    await sb.from("bet").update({
      settled: true, payout, won_driver: wonD, won_team: wonT
    }).eq("id", b.id);

    if (payout > 0) {
      const { data: prof } = await sb.from("profile").select("balance,total_won").eq("id", b.user_id).single();
      if (prof) {
        await sb.from("profile").update({
          balance: Number(prof.balance) + payout,
          total_won: Number(prof.total_won) + payout   // gains cumulés (jamais débités)
        }).eq("id", b.user_id);
      }
    }
  }
}

// =================================================================
// Boucle principale (un « tick »)
// =================================================================
export default async function handler() {
  const sb = sbClient();

  // 1) Charge ou initialise le monde.
  let { data: world } = await sb.from("world").select("*").eq("id", 1).maybeSingle();
  if (!world) {
    await appliquerNouvelleSaison(sb, 1);
    const ins = await sb.from("world").insert({
      id: 1, season: 1, race_no: 0, phase: "break", next_event_at: nowPlus(SEASON_BREAK_S)
    }).select().single();
    return resp(200, { init: true, world: ins.data });
  }

  // 2) Pas encore l'heure ? On sort.
  if (new Date(world.next_event_at).getTime() > Date.now()) {
    return resp(200, { idle: true, phase: world.phase, next: world.next_event_at });
  }

  // 3) Verrou optimiste : un seul tick traite l'événement.
  const staleIso = nowPlus(-60); // un verrou de +60s est considéré « bloqué »
  const claim = await sb.from("world")
    .update({ busy: true, busy_since: new Date().toISOString() })
    .eq("id", 1)
    .lte("next_event_at", new Date().toISOString())
    .or(`busy.eq.false,busy_since.lt.${staleIso}`)
    .select();
  if (!claim.data || claim.data.length === 0) {
    return resp(200, { skipped: "déjà en cours de traitement" });
  }

  try {
    let { season, race_no, phase } = world;

    // La pause est terminée → on démarre la saison.
    if (phase === "break") { phase = "racing"; race_no = 0; }

    // On joue la prochaine course.
    race_no = await jouerCourse(sb, { season, race_no, phase });

    let next_event_at;
    if (race_no >= TOTAL_RACES) {
      // Saison terminée → règlement, puis génération de la saison suivante.
      await reglerParis(sb, season);
      season += 1;
      await appliquerNouvelleSaison(sb, season);
      race_no = 0;
      phase = "break";
      next_event_at = nowPlus(SEASON_BREAK_S);
    } else {
      next_event_at = nowPlus(RACE_INTERVAL_S);
    }

    await sb.from("world").update({
      season, race_no, phase, next_event_at,
      busy: false, busy_since: null, updated_at: new Date().toISOString()
    }).eq("id", 1);

    return resp(200, { ok: true, season, race_no, phase, next_event_at });
  } catch (err) {
    // Libère le verrou en cas d'erreur.
    await sb.from("world").update({ busy: false, busy_since: null }).eq("id", 1);
    return resp(500, { error: String(err && err.message ? err.message : err) });
  }
}

function resp(statusCode, body) {
  return { statusCode, body: JSON.stringify(body) };
}

// ---------- Planification (Netlify) ----------
// Exécuté chaque minute ; le moteur n'agit que si next_event_at est atteint.
export const config = { schedule: "* * * * *" };
