// ─── DATAMAX API · Netlify Blobs ────────────────────────────────────────────
// Wrapper REST sur @netlify/blobs. Chaque table = un store.
//
// Routes (via splat /api/* dans netlify.toml) :
//
//   GET    /api/:store                     → liste tous les enregistrements
//   GET    /api/:store/:id                 → récupère un enregistrement
//   POST   /api/:store                     → insère (écriture protégée par token)
//   PUT    /api/:store/:id                 → met à jour
//   DELETE /api/:store/:id                 → supprime
//   GET    /api/_health                    → ping
//
// Filtres de liste via query params : ?series_code=f3-dallara&from=2026-01-01
// Match exact sur les champs top-level, + range `from`/`to` sur created_at.
//
// Auth : token bearer dans header `x-datamax-token` pour tout ce qui écrit.
// Les GET sont ouverts (ou tu peux gater tout derrière le token si besoin).

import { getStore } from "@netlify/blobs";

const WRITE_TOKEN = process.env.DATAMAX_INGEST_TOKEN;
const REQUIRE_READ_TOKEN = process.env.DATAMAX_REQUIRE_READ_TOKEN === "true";

// Liste blanche des stores accessibles (protège contre tentative d'injection)
const ALLOWED_STORES = new Set([
  "pilots", "seasons", "events", "race_reports", "rankings",
  "setups", "telemetry", "stock_items", "blog_posts",
  "export_jobs", "audit_log", "_meta",
]);

// ── Helpers ────────────────────────────────────────────────────────────────
const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, x-datamax-token",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  },
});

const err = (status, msg, detail) => json(status, { error: msg, detail });

// ID generator : timestamp-based, lexicographically sortable, collision-safe
const nextId = () => `${Date.now()}${Math.floor(Math.random() * 1000).toString().padStart(3, "0")}`;

// Vérifie le token d'écriture
const checkWriteToken = (req) => {
  if (!WRITE_TOKEN) return "Server misconfigured: DATAMAX_INGEST_TOKEN missing";
  const t = req.headers.get("x-datamax-token");
  if (t !== WRITE_TOKEN) return "Unauthorized";
  return null;
};

// Parse URL path : /api/race_reports/12345 → { store: "race_reports", id: "12345" }
function parsePath(url) {
  const u = new URL(url);
  const parts = u.pathname.replace(/^\/+|\/+$/g, "").split("/");
  // Soit ["api", store, ...], soit [".netlify", "functions", "api", store, ...]
  let i = parts.findIndex(p => p === "api");
  if (i === -1) return { store: null, id: null };
  const store = parts[i + 1] || null;
  const id    = parts[i + 2] || null;
  return { store, id };
}

// Filtre d'une liste de records selon les query params
function applyFilters(records, searchParams) {
  const from = searchParams.get("from");
  const to   = searchParams.get("to");
  const limit = parseInt(searchParams.get("limit") || "0", 10);

  let out = records.filter(r => {
    for (const [k, v] of searchParams) {
      if (["from", "to", "limit", "order"].includes(k)) continue;
      if (r[k] === undefined) continue;
      if (String(r[k]) !== v) return false;
    }
    if (from && r.created_at && r.created_at < from) return false;
    if (to   && r.created_at && r.created_at > to)   return false;
    return true;
  });

  const order = searchParams.get("order");   // ex. "-created_at" pour DESC
  if (order) {
    const desc = order.startsWith("-");
    const key  = desc ? order.slice(1) : order;
    out.sort((a, b) => (a[key] > b[key] ? 1 : -1) * (desc ? -1 : 1));
  }

  if (limit > 0) out = out.slice(0, limit);
  return out;
}

// Liste tous les records d'un store
async function listStore(storeName) {
  const store = getStore(storeName);
  const { blobs } = await store.list();
  const records = await Promise.all(
    blobs.map(b => store.get(b.key, { type: "json" }))
  );
  return records.filter(Boolean);
}

// Écrit une ligne d'audit (best effort, n'échoue jamais le call principal)
async function writeAudit(tableName, recordId, action, payload, actor = "api") {
  try {
    const store = getStore("aydatamax-audit_log");
    const id = nextId();
    await store.setJSON(id, {
      id, table_name: tableName, record_id: recordId,
      action, actor, payload, created_at: new Date().toISOString(),
    });
  } catch (_) { /* ignore */ }
}

// ── Handler principal ──────────────────────────────────────────────────────
export default async (req) => {
  if (req.method === "OPTIONS") return json(200, {});

  const { store: storeName, id } = parsePath(req.url);
  const searchParams = new URL(req.url).searchParams;

  // Health check
  if (storeName === "_health") return json(200, { ok: true, ts: Date.now() });

  if (!storeName)                    return err(400, "Missing store name");
  if (!ALLOWED_STORES.has(storeName)) return err(400, `Unknown store: ${storeName}`);

  // Lecture optionnellement gatée
  if (REQUIRE_READ_TOKEN && req.method === "GET") {
    if (req.headers.get("x-datamax-token") !== WRITE_TOKEN) return err(401, "Unauthorized");
  }

  try {
    const store = getStore(storeName);

    // ── GET list
    if (req.method === "GET" && !id) {
      const all = await listStore(storeName);
      return json(200, applyFilters(all, searchParams));
    }

    // ── GET one
    if (req.method === "GET" && id) {
      const data = await store.get(id, { type: "json" });
      if (!data) return err(404, "Not found");
      return json(200, data);
    }

    // ── Mutations → token obligatoire
    const tokenErr = checkWriteToken(req);
    if (tokenErr) return err(401, tokenErr);

    if (req.method === "POST" && !id) {
      let body;
      try { body = await req.json(); } catch { return err(400, "Invalid JSON"); }
      const newId = body.id || nextId();
      const record = {
        ...body,
        id: newId,
        created_at: body.created_at || new Date().toISOString(),
      };
      await store.setJSON(String(newId), record);
      writeAudit(storeName, newId, "INSERT", body);
      return json(201, record);
    }

    if (req.method === "PUT" && id) {
      let body;
      try { body = await req.json(); } catch { return err(400, "Invalid JSON"); }
      const current = await store.get(id, { type: "json" });
      if (!current) return err(404, "Not found");
      const updated = { ...current, ...body, id, updated_at: new Date().toISOString() };
      await store.setJSON(id, updated);
      writeAudit(storeName, id, "UPDATE", body);
      return json(200, updated);
    }

    if (req.method === "DELETE" && id) {
      const current = await store.get(id, { type: "json" });
      if (!current) return err(404, "Not found");
      await store.delete(id);
      writeAudit(storeName, id, "DELETE", { deleted: current });
      return json(200, { ok: true, id });
    }

    return err(405, "Method not allowed");
  } catch (e) {
    console.error("[api]", e);
    return err(500, "Internal error", String(e));
  }
};

export const config = { path: "/api/*" };
