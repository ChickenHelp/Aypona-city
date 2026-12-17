import { getStore } from "@netlify/blobs";

// Modèle de données stocké par utilisateur :
// {
//   checkins: { "YYYY-MM-DD": { sleep, energy, soreness, stress, restHR, recovery } },
//   sessions: [ { id, date, type, duration, rpe, load, note } ],
//   updatedAt
// }

const EMPTY = { checkins: {}, sessions: [], updatedAt: null };

const cleanUser = (u) =>
  (u || "default").toString().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "default";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "content-type",
    },
  });

export default async (req) => {
  if (req.method === "OPTIONS") return json({ ok: true });

  const url = new URL(req.url);
  const store = getStore("aycycle-aycycle");

  if (req.method === "GET") {
    const user = cleanUser(url.searchParams.get("user"));
    const data = (await store.get(`user:${user}`, { type: "json" })) || EMPTY;
    return json({ ok: true, user, data });
  }

  if (req.method === "POST") {
    let body;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "JSON invalide" }, 400);
    }
    const user = cleanUser(body.user);
    const data = {
      checkins: body.data?.checkins || {},
      sessions: Array.isArray(body.data?.sessions) ? body.data.sessions : [],
      updatedAt: new Date().toISOString(),
    };
    await store.setJSON(`user:${user}`, data);
    return json({ ok: true, user, data });
  }

  return json({ ok: false, error: "Méthode non supportée" }, 405);
};

export const config = { path: "/api/data" };
