// netlify/functions/save.js
// Validates Netlify Identity JWT (auto-populated in context.clientContext.user)
// Stores one save per user in Netlify Blobs, keyed by user.sub

import { getStore } from "@netlify/blobs";

const json = (statusCode, payload) => ({
  statusCode,
  headers: {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  },
  body: JSON.stringify(payload)
});

export const handler = async (event, context) => {
  const user = context.clientContext && context.clientContext.user;
  if (!user) return json(401, { error: "Not authenticated" });

  const store = getStore("retroquest-retro-quest-saves");
  const key = `save_${user.sub}`;

  try {
    if (event.httpMethod === "GET") {
      const data = await store.get(key, { type: "json" });
      return json(200, {
        save: data || null,
        user: { email: user.email, sub: user.sub }
      });
    }

    if (event.httpMethod === "POST") {
      let body;
      try { body = JSON.parse(event.body || "{}"); }
      catch { return json(400, { error: "Invalid JSON" }); }
      if (!body.save || typeof body.save !== "object") {
        return json(400, { error: "Missing save object" });
      }
      // Sanity cap to avoid abuse: 64KB save max
      const serialized = JSON.stringify(body.save);
      if (serialized.length > 65536) {
        return json(413, { error: "Save too large" });
      }
      await store.setJSON(key, body.save);
      return json(200, { ok: true, savedAt: Date.now(), bytes: serialized.length });
    }

    if (event.httpMethod === "DELETE") {
      await store.delete(key);
      return json(200, { ok: true });
    }

    return json(405, { error: "Method not allowed" });
  } catch (err) {
    console.error("save fn error:", err);
    return json(500, { error: "Internal error", detail: String(err.message || err) });
  }
};
