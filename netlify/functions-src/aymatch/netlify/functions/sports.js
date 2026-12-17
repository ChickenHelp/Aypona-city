// netlify/functions/sports.js
// Proxy TheSportsDB. Clé gratuite "123" par défaut, surchargeable via THESPORTSDB_KEY (premium = vrai livescore v2).

const KEY = process.env.THESPORTSDB_KEY || "123";
const V1 = `https://www.thesportsdb.com/api/v1/json/${KEY}`;

const json = (status, body) => ({
  statusCode: status,
  headers: {
    "Content-Type": "application/json",
    "Cache-Control": "public, max-age=30",
  },
  body: JSON.stringify(body),
});

async function get(url) {
  const r = await fetch(url, { headers: { "User-Agent": "AyMatch/1.0" } });
  if (!r.ok) throw new Error(`upstream ${r.status}`);
  return r.json();
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

// Un évènement est "en direct" si daté aujourd'hui, l'heure de coup d'envoi est passée
// (< 2h30) et pas de score final marqué progress = "Match Finished".
function liveStatus(ev) {
  const t = todayStr();
  const finished = (ev.strStatus || "").toLowerCase();
  if (finished.includes("finished") || finished.includes("ft")) return "fini";
  if (ev.dateEvent !== t) return ev.dateEvent < t ? "fini" : "avenir";
  if (!ev.strTimestamp && !ev.strTime) return "avenir";
  const ts = ev.strTimestamp
    ? new Date(ev.strTimestamp).getTime()
    : new Date(`${ev.dateEvent}T${(ev.strTime || "00:00:00").slice(0, 8)}Z`).getTime();
  const now = Date.now();
  const diff = (now - ts) / 60000; // minutes depuis coup d'envoi
  if (diff >= 0 && diff <= 150) return "direct";
  if (diff > 150) return "fini";
  return "avenir";
}

function normalize(ev) {
  return {
    id: ev.idEvent,
    league: ev.strLeague,
    home: ev.strHomeTeam,
    away: ev.strAwayTeam,
    homeBadge: ev.strHomeTeamBadge || null,
    awayBadge: ev.strAwayTeamBadge || null,
    hs: ev.intHomeScore,
    as: ev.intAwayScore,
    date: ev.dateEvent,
    time: (ev.strTime || "").slice(0, 5),
    timestamp: ev.strTimestamp || null,
    venue: ev.strVenue || null,
    round: ev.intRound || null,
    status: liveStatus(ev),
  };
}

exports.handler = async (event) => {
  try {
    const p = event.queryStringParameters || {};
    const action = p.action || "matches";

    // --- Matchs d'une ligue : passés (résultats/live) + à venir ---
    if (action === "matches") {
      const id = p.league || "4328";
      const [past, next] = await Promise.all([
        get(`${V1}/eventspastleague.php?id=${id}`).catch(() => ({ events: [] })),
        get(`${V1}/eventsnextleague.php?id=${id}`).catch(() => ({ events: [] })),
      ]);
      const all = [...(past.events || []), ...(next.events || [])]
        .map(normalize)
        .filter((e) => e.home && e.away);

      const order = { direct: 0, avenir: 1, fini: 2 };
      all.sort((a, b) => {
        if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
        return (a.timestamp || a.date).localeCompare(b.timestamp || b.date);
      });
      return json(200, { matches: all.slice(0, 40) });
    }

    // --- Classement ---
    if (action === "table") {
      const id = p.league || "4328";
      const season = p.season || `${new Date().getFullYear() - 1}-${new Date().getFullYear()}`;
      const data = await get(`${V1}/lookuptable.php?l=${id}&s=${encodeURIComponent(season)}`);
      const table = (data.table || []).map((t) => ({
        rank: t.intRank,
        team: t.strTeam,
        badge: t.strBadge || null,
        played: t.intPlayed,
        win: t.intWin,
        draw: t.intDraw,
        loss: t.intLoss,
        gf: t.intGoalsFor,
        ga: t.intGoalsAgainst,
        gd: t.intGoalDifference,
        pts: t.intPoints,
      }));
      return json(200, { table });
    }

    return json(400, { error: "action inconnue" });
  } catch (e) {
    return json(502, { error: e.message });
  }
};
