// AyFly — proxy OpenSky Network (évite CORS + limites navigateur)
// Anonyme par défaut. Auth OAuth2 si OPENSKY_CLIENT_ID / OPENSKY_CLIENT_SECRET
// sont définis dans Netlify > Site settings > Environment variables.

const TOKEN_URL =
  "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token";
const STATES_URL = "https://opensky-network.org/api/states/all";

let tokenCache = { token: null, exp: 0 };

async function getToken() {
  const id = process.env.OPENSKY_CLIENT_ID;
  const secret = process.env.OPENSKY_CLIENT_SECRET;
  if (!id || !secret) return null; // accès anonyme
  if (tokenCache.token && Date.now() < tokenCache.exp - 60000) return tokenCache.token;
  try {
    const r = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: id,
        client_secret: secret,
      }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    tokenCache = { token: j.access_token, exp: Date.now() + (j.expires_in || 1800) * 1000 };
    return tokenCache.token;
  } catch {
    return null;
  }
}

function json(statusCode, body, cacheSec) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": cacheSec ? `public, max-age=${cacheSec}` : "no-store",
    },
    body: JSON.stringify(body),
  };
}

exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  const params = new URLSearchParams();
  ["lamin", "lomin", "lamax", "lomax"].forEach((k) => {
    if (q[k] != null && q[k] !== "") params.set(k, q[k]);
  });
  const url = STATES_URL + (params.toString() ? `?${params}` : "");

  try {
    const token = await getToken();
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    // --- mode trajectoire : /tracks/all?icao24=... ---
    if (q.icao24) {
      const turl = `https://opensky-network.org/api/tracks/all?icao24=${encodeURIComponent(q.icao24)}&time=0`;
      const tr = await fetch(turl, { headers });
      if (!tr.ok) return json(tr.status, { error: "track_unavailable", status: tr.status });
      const td = await tr.json();
      const path = Array.isArray(td.path)
        ? td.path
            .filter((p) => p[1] != null && p[2] != null)
            .map((p) => ({ t: p[0], lat: p[1], lon: p[2], alt: p[3], hdg: p[4], gnd: p[5] }))
        : [];
      return json(200, { icao24: td.icao24, callsign: (td.callsign || "").trim(), track: path }, 8);
    }

    // --- mode états : /states/all (bbox) ---
    const r = await fetch(url, { headers });
    if (r.status === 429) {
      return json(429, {
        error: "rate_limited",
        message: "Limite OpenSky atteinte. Réessayez dans un instant (ou ajoutez vos clés OAuth2).",
      });
    }
    if (!r.ok) return json(r.status, { error: "upstream", status: r.status });

    const data = await r.json();
    const states = Array.isArray(data.states) ? data.states : [];
    const flights = states
      .filter((s) => s[5] != null && s[6] != null)
      .map((s) => ({
        icao: s[0],
        cs: (s[1] || "").trim(),
        country: s[2],
        lon: s[5],
        lat: s[6],
        alt: s[13] != null ? s[13] : s[7], // géo sinon baro
        vel: s[9], // m/s
        hdg: s[10], // cap °
        gnd: s[8], // au sol
        vr: s[11], // vitesse verticale m/s
        sq: s[14], // squawk
      }));

    return json(200, { time: data.time, count: flights.length, auth: !!token, flights }, 10);
  } catch (e) {
    return json(502, { error: "fetch_failed", message: String(e) });
  }
};
