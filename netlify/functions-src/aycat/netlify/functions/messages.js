import { getStore } from "@netlify/blobs";

const MAX = 300; // messages gardés par salon

export default async (req) => {
  const store = getStore("aycat-aycat-rooms");
  const url = new URL(req.url);

  if (req.method === "GET") {
    const room = (url.searchParams.get("room") || "").toUpperCase();
    if (!room) return json({ error: "room manquant" }, 400);
    const data = (await store.get(room, { type: "json" })) || { messages: [], famName: "" };
    return json(data);
  }

  if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const room = (body.room || "").toUpperCase();
    const msg = body.message;
    if (!room || !msg || !msg.text) return json({ error: "données invalides" }, 400);

    const data = (await store.get(room, { type: "json" })) || { messages: [], famName: "" };

    // nom de famille au premier message système de création
    if (msg.sys && !data.famName) {
      const m = /« (.+) »/.exec(msg.text);
      if (m) data.famName = m[1];
    }

    // garde-fou longueur
    msg.text = String(msg.text).slice(0, 2000);
    data.messages.push(msg);
    if (data.messages.length > MAX) data.messages = data.messages.slice(-MAX);

    await store.setJSON(room, data);
    return json({ ok: true });
  }

  return json({ error: "méthode non supportée" }, 405);
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
