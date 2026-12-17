// ─── INGEST ENDPOINT · Netlify Blobs ─────────────────────────────────────────
// Endpoint appelé par Aypona (ou scripts externes) pour pousser des données
// dans Datamax. Protégé par un token partagé (DATAMAX_INGEST_TOKEN).
//
// Équivalent à POST /api/:store mais avec un seul endpoint fixe et un routage
// interne via `kind` → store. Pratique pour Aypona (une seule URL à configurer).
//
// Usage côté Aypona :
//
//   await fetch(DATAMAX_URL + "/.netlify/functions/ingest", {
//     method:  "POST",
//     headers: {
//       "Content-Type":    "application/json",
//       "x-datamax-token": DATAMAX_INGEST_TOKEN,
//     },
//     body: JSON.stringify({
//       kind: "race_report",
//       payload: { event_id: 105, pilot_id: 1, position: 10, points: 61, best_lap: "1:38.068" },
//     }),
//   });
//
// Supporte aussi un batch : { kind: "race_report", payloads: [ {...}, {...} ] }

import { getStore } from "@netlify/blobs";

const TOKEN = process.env.DATAMAX_INGEST_TOKEN;

const KIND_TO_STORE = {
  race_report: "race_reports",
  ranking:     "rankings",
  setup:       "setups",
  telemetry:   "telemetry",
  stock:       "stock_items",
  event:       "events",
  blog_post:   "blog_posts",
  pilot:       "pilots",
  season:      "seasons",
};

const nextId = () => `${Date.now()}${Math.floor(Math.random() * 1000).toString().padStart(3, "0")}`;

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json" },
});

async function writeAudit(tableName, recordId, payload, actor) {
  try {
    const store = getStore("aydatamax-audit_log");
    const id = nextId();
    await store.setJSON(id, {
      id, table_name: tableName, record_id: recordId,
      action: "INSERT", actor: actor || "aypona-ingest",
      payload, created_at: new Date().toISOString(),
    });
  } catch (_) { /* ignore */ }
}

async function insertOne(storeName, payload, actor) {
  const store = getStore(storeName);
  const id = payload.id || nextId();
  const record = {
    ...payload,
    id,
    created_at: payload.created_at || new Date().toISOString(),
  };
  await store.setJSON(String(id), record);
  writeAudit(storeName, id, payload, actor);
  return record;
}

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  if (!TOKEN) return json(500, { error: "Server misconfigured" });
  if (req.headers.get("x-datamax-token") !== TOKEN) {
    return json(401, { error: "Unauthorized" });
  }

  let body;
  try { body = await req.json(); }
  catch { return json(400, { error: "Invalid JSON" }); }

  const { kind, payload, payloads, actor } = body;
  if (!kind)                     return json(400, { error: "Missing kind" });
  const storeName = KIND_TO_STORE[kind];
  if (!storeName)                return json(400, { error: `Unknown kind: ${kind}` });
  if (!payload && !payloads)     return json(400, { error: "Missing payload or payloads" });

  try {
    if (Array.isArray(payloads)) {
      const results = [];
      for (const p of payloads) results.push(await insertOne(storeName, p, actor));
      return json(200, { ok: true, count: results.length, records: results });
    }
    const record = await insertOne(storeName, payload, actor);
    return json(200, { ok: true, id: record.id, record });
  } catch (e) {
    console.error("[ingest]", e);
    return json(500, { error: "Ingest failed", detail: String(e) });
  }
};

export const config = { path: "/ingest" };
