// netlify/functions/bank.mjs
// ─────────────────────────────────────────────────────────────────────────
// BANQUE AYPONA — proxy transactionnel + back-office (Netlify Blobs).
//
// Stockage (store "aypona-bank") :
//   config.json          → taux / frais / prix / soldes de départ
//   op/<id>.json         → solde opérateur (écriture CONDITIONNELLE via etag)
//   cred/<id>.json       → auth opérateur { tokenHash, ... }
//   imp/<hash>.json      → jeton d'impersonation temporaire { id, exp }
//   log/<id>/<ts>-<r>.json → JOURNAL append-only (1 blob par transaction)
//
// AUTH  Opérateur : X-Aypona-Operator + Authorization: Bearer <token|impToken>
//       Admin     : Authorization: Bearer <AYPONA_ADMIN_TOKEN>  ({action:"admin"})
// ─────────────────────────────────────────────────────────────────────────
import { getStore } from "@netlify/blobs";
import { randomInt, randomBytes, createHash, createHmac, timingSafeEqual } from "node:crypto";

const STORE_NAME = "aypona-bank";

const num = (v, d) => (v != null && v !== "" && !isNaN(+v) ? +v : d);
const ENV = {
  rate: num(process.env.AY_RATE, 10),
  feePct: num(process.env.AY_FEE_PCT, 0),
  bluesn0wPrice: num(process.env.AY_BLUESN0W_PRICE, 500),
  start: {
    wallet: num(process.env.AY_START_WALLET, 2000),
    account: num(process.env.AY_START_ACCOUNT, 0),
    credits: num(process.env.AY_START_CREDITS, 0),
  },
};

const sha = (s) => createHash("sha256").update(String(s)).digest("hex");
const genToken = () => randomBytes(24).toString("base64url");
const numOr = (v, d) => (v != null && v !== "" && isFinite(+v) ? +v : d);
const clampInt = (v) => Math.max(0, Math.floor(numOr(v, 0)));
const isAmount = (v) => Number.isInteger(v) && v >= 1 && v <= 1e12;
const idOk = (s) => /^[A-Za-z0-9_.-]{2,40}$/.test(s);
function parseJSON(s, d) { try { return s ? JSON.parse(s) : d; } catch { return d; } }
function safeEqual(a, b) {
  const A = Buffer.from(String(a)), B = Buffer.from(String(b));
  if (A.length !== B.length) return false;
  try { return timingSafeEqual(A, B); } catch { return false; }
}

// ---- JWT HS256 (vérification) — partagé avec Aypona OS via AYPONA_JWT_SECRET ----
function b64uToBuf(s) {
  s = String(s).replace(/-/g, "+").replace(/_/g, "/");
  s += "=".repeat((4 - (s.length % 4)) % 4);
  return Buffer.from(s, "base64");
}
function verifyJWT(token, secret) {
  const parts = String(token).split(".");
  if (parts.length !== 3) return null;
  const [h, p, s] = parts;
  const expected = createHmac("sha256", secret).update(h + "." + p).digest();
  const got = b64uToBuf(s);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  let header, payload;
  try { header = JSON.parse(b64uToBuf(h).toString("utf8")); payload = JSON.parse(b64uToBuf(p).toString("utf8")); }
  catch { return null; }
  if (!header || header.alg !== "HS256") return null;
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp && now > payload.exp) return null;
  if (payload.nbf && now < payload.nbf) return null;
  return payload;
}

function cors(origin) {
  const allow = (process.env.AYPONA_ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  const h = { "Vary": "Origin" };
  if (origin && (allow.includes("*") || allow.includes(origin))) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-Aypona-Operator, X-Aypona-Token";
    h["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    h["Access-Control-Max-Age"] = "86400";
  }
  return h;
}
const json = (body, status = 200, origin) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors(origin) } });

function genCode() {
  const CS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const blk = () => Array.from({ length: 4 }, () => CS[randomInt(CS.length)]).join("");
  return `BLU-${blk()}-${blk()}`;
}

async function getConfig(store) {
  const def = { rate: ENV.rate, feePct: ENV.feePct, bluesn0wPrice: ENV.bluesn0wPrice, start: { ...ENV.start } };
  const s = await store.get("config.json", { type: "json" }).catch(() => null);
  if (!s) return def;
  return { ...def, ...s, start: { ...def.start, ...(s.start || {}) } };
}
function defaultState(conf) {
  return {
    wallet: conf.start.wallet, account: conf.start.account, credits: conf.start.credits,
    bluesn0wCode: null, status: "active", v: 1, createdAt: Date.now(), updatedAt: Date.now(),
  };
}
const balanceOf = (s) => ({ wallet: s.wallet, account: s.account, credits: s.credits });

// ---- JOURNAL : 1 blob par entrée (append-only, sans contention) ----
async function logTx(store, id, entry) {
  if (!entry) return;
  const ts = entry.ts || Date.now();
  const key = `log/${id}/${ts}-${randomBytes(3).toString("hex")}.json`;
  await store.setJSON(key, entry).catch(() => {});
}

// ---- écriture CONDITIONNELLE avec retry (optimistic concurrency) ----
// apply(state|null) → { value, result } | { skip:true, state, result } | { error, status, state? }
async function mutate(store, key, apply, tries = 6) {
  for (let i = 0; i < tries; i++) {
    const cur = await store.getWithMetadata(key, { type: "json" }).catch(() => null);
    const etag = cur && cur.etag;
    const out = await apply(cur ? cur.data : null);
    if (out.error) return out;
    if (out.skip) return { value: out.state, result: out.result, skipped: true };
    const opts = etag ? { onlyIfMatch: etag } : { onlyIfNew: true };
    const w = await store.setJSON(key, out.value, opts).catch(() => ({ modified: false }));
    if (w && w.modified) return { value: out.value, result: out.result };
    // modified:false → un autre écrivain est passé : on relit et on réessaie
  }
  return { error: "conflict", status: 409 };
}

// ---- auth ----
function bearer(req) {
  const a = req.headers.get("authorization") || "";
  return a.startsWith("Bearer ") ? a.slice(7).trim() : (req.headers.get("x-aypona-token") || "").trim();
}
function isAdmin(req) {
  const t = process.env.AYPONA_ADMIN_TOKEN;
  return !!t && safeEqual(t, bearer(req));
}
async function resolveOperator(req, store) {
  if (process.env.AYPONA_DEV_OPEN === "1") return { id: (req.headers.get("x-aypona-operator") || "dev").trim() };
  const token = bearer(req);
  if (!token) return null;

  // 1) JWT signé (SSO Aypona OS) — l'identité vient de "sub"
  const secret = process.env.AYPONA_JWT_SECRET;
  if (secret) {
    const p = verifyJWT(token, secret);
    if (p && idOk(String(p.sub || ""))) return { id: String(p.sub), via: "jwt", name: p.name };
  }

  // 2) compat : token long-lived (env map / cred Blobs) — nécessite l'en-tête operator
  const id = (req.headers.get("x-aypona-operator") || "").trim();
  if (id) {
    const map = parseJSON(process.env.AYPONA_OPERATORS, {});
    if (map[id] && safeEqual(map[id], token)) return { id };
    const cred = await store.get(`cred/${id}.json`, { type: "json" }).catch(() => null);
    if (cred && cred.tokenHash && safeEqual(cred.tokenHash, sha(token))) return { id };
  }

  // 3) jeton d'impersonation (console admin)
  const imp = await store.get(`imp/${sha(token)}.json`, { type: "json" }).catch(() => null);
  if (imp && imp.id && imp.exp > Date.now()) return { id: imp.id, impersonated: true };

  return null;
}

// ---- back-office ----
async function handleAdmin(cmd, body, store, origin) {
  switch (cmd) {
    case "config.get":
      return json({ ok: true, config: await getConfig(store) }, 200, origin);

    case "config.set": {
      const cur = await getConfig(store);
      const next = {
        rate: Math.max(0.0001, numOr(body.rate, cur.rate)),
        feePct: Math.min(100, Math.max(0, numOr(body.feePct, cur.feePct))),
        bluesn0wPrice: Math.max(0, clampInt(numOr(body.bluesn0wPrice, cur.bluesn0wPrice))),
        start: {
          wallet: clampInt(numOr(body.start?.wallet, cur.start.wallet)),
          account: clampInt(numOr(body.start?.account, cur.start.account)),
          credits: clampInt(numOr(body.start?.credits, cur.start.credits)),
        },
      };
      await store.setJSON("config.json", next);
      return json({ ok: true, config: next }, 200, origin);
    }

    case "list": {
      const { blobs } = await store.list({ prefix: "op/" });
      const accounts = [];
      for (const b of blobs) {
        const id = b.key.slice(3).replace(/\.json$/, "");
        const st = await store.get(b.key, { type: "json" }).catch(() => null);
        const cred = await store.get(`cred/${id}.json`, { type: "json" }).catch(() => null);
        accounts.push({
          id, wallet: st?.wallet ?? 0, account: st?.account ?? 0, credits: st?.credits ?? 0,
          status: st?.status || "active", bluesn0w: !!st?.bluesn0wCode, managed: !!cred,
          label: cred?.label || null, createdAt: st?.createdAt || cred?.createdAt || null, updatedAt: st?.updatedAt || null,
        });
      }
      accounts.sort((a, b) => (a.id < b.id ? -1 : 1));
      return json({ ok: true, accounts }, 200, origin);
    }

    case "create": {
      const id = String(body.id || "").trim();
      if (!idOk(id)) return json({ ok: false, error: "bad_id" }, 400, origin);
      const conf = await getConfig(store);
      const st = {
        wallet: clampInt(numOr(body.wallet, conf.start.wallet)),
        account: clampInt(numOr(body.account, conf.start.account)),
        credits: clampInt(numOr(body.credits, conf.start.credits)),
        bluesn0wCode: null, status: "active", v: 1, createdAt: Date.now(), updatedAt: Date.now(),
      };
      const w = await store.setJSON(`op/${id}.json`, st, { onlyIfNew: true }); // atomique
      if (!w.modified) return json({ ok: false, error: "already_exists" }, 409, origin);
      const token = body.token ? String(body.token) : genToken();
      await store.setJSON(`cred/${id}.json`, { id, tokenHash: sha(token), role: "operator", label: body.label || null, createdAt: Date.now() });
      await logTx(store, id, { ts: st.createdAt, type: "create", balance: balanceOf(st), by: "admin" });
      return json({ ok: true, id, token, state: st }, 200, origin);
    }

    case "setBalance": {
      const id = String(body.id || "").trim();
      const res = await mutate(store, `op/${id}.json`, async (st) => {
        if (!st) return { error: "not_found", status: 404 };
        if (body.wallet != null) st.wallet = clampInt(body.wallet);
        if (body.account != null) st.account = clampInt(body.account);
        if (body.credits != null) st.credits = clampInt(body.credits);
        st.updatedAt = Date.now();
        return { value: st, result: { logEntry: { ts: st.updatedAt, type: "admin.setBalance", balance: balanceOf(st), by: "admin" } } };
      });
      if (res.error) return json({ ok: false, error: res.error }, res.status || 400, origin);
      await logTx(store, id, res.result.logEntry);
      return json({ ok: true, id, state: res.value }, 200, origin);
    }

    case "close":
    case "reopen": {
      const id = String(body.id || "").trim();
      const res = await mutate(store, `op/${id}.json`, async (st) => {
        if (!st) return { error: "not_found", status: 404 };
        st.status = cmd === "close" ? "closed" : "active";
        st.updatedAt = Date.now();
        return { value: st, result: { logEntry: { ts: st.updatedAt, type: "admin." + cmd, balance: balanceOf(st), by: "admin" } } };
      });
      if (res.error) return json({ ok: false, error: res.error }, res.status || 400, origin);
      await logTx(store, id, res.result.logEntry);
      return json({ ok: true, id, state: res.value }, 200, origin);
    }

    case "resetToken": {
      const id = String(body.id || "").trim();
      const cred = await store.get(`cred/${id}.json`, { type: "json" }).catch(() => null);
      if (!cred) return json({ ok: false, error: "not_managed" }, 404, origin);
      const token = genToken();
      cred.tokenHash = sha(token); cred.updatedAt = Date.now();
      await store.setJSON(`cred/${id}.json`, cred);
      return json({ ok: true, id, token }, 200, origin);
    }

    case "impersonate": {
      const id = String(body.id || "").trim();
      const st = await store.get(`op/${id}.json`, { type: "json" }).catch(() => null);
      if (!st) return json({ ok: false, error: "not_found" }, 404, origin);
      const ttl = Math.min(86400, Math.max(60, Math.floor(numOr(body.ttl, 3600))));
      const token = genToken();
      await store.setJSON(`imp/${sha(token)}.json`, { id, exp: Date.now() + ttl * 1000 });
      return json({ ok: true, id, token, ttl }, 200, origin);
    }

    case "log": {
      const id = String(body.id || "").trim();
      const limit = Math.min(200, Math.max(1, Math.floor(numOr(body.limit, 50))));
      const keys = [];
      for await (const page of store.list({ prefix: `log/${id}/`, paginate: true }))
        for (const b of page.blobs) keys.push(b.key);
      keys.sort((a, b) => (a < b ? 1 : -1)); // récent d'abord
      const entries = [];
      for (const k of keys.slice(0, limit)) {
        const e = await store.get(k, { type: "json" }).catch(() => null);
        if (e) entries.push(e);
      }
      return json({ ok: true, id, entries, total: keys.length }, 200, origin);
    }

    case "logAll": {
      const limit = Math.min(1000, Math.max(1, Math.floor(numOr(body.limit, 300))));
      const opf = body.op ? String(body.op).trim() : null;
      const since = body.since != null ? +body.since : null;
      const until = body.until != null ? +body.until : null;
      const meta = [];
      for await (const page of store.list({ prefix: "log/", paginate: true })) {
        for (const b of page.blobs) {
          const rest = b.key.slice(4);            // après "log/"
          const slash = rest.indexOf("/");
          if (slash < 0) continue;
          const id = rest.slice(0, slash);
          const ts = parseInt(rest.slice(slash + 1), 10) || 0;  // ts = préfixe du nom de fichier
          if (opf && id !== opf) continue;
          if (since != null && ts < since) continue;
          if (until != null && ts > until) continue;
          meta.push({ key: b.key, id, ts });
        }
      }
      meta.sort((a, b) => b.ts - a.ts);
      const truncated = meta.length > limit;
      const entries = [];
      for (const m of meta.slice(0, limit)) {
        const e = await store.get(m.key, { type: "json" }).catch(() => null);
        if (e) { e.op = m.id; entries.push(e); }
      }
      return json({ ok: true, entries, total: meta.length, returned: entries.length, truncated }, 200, origin);
    }

    case "delete": {
      const id = String(body.id || "").trim();
      await store.delete(`op/${id}.json`).catch(() => {});
      await store.delete(`cred/${id}.json`).catch(() => {});
      for await (const page of store.list({ prefix: `log/${id}/`, paginate: true }))
        for (const b of page.blobs) await store.delete(b.key).catch(() => {});
      return json({ ok: true, id, deleted: true }, 200, origin);
    }

    default:
      return json({ ok: false, error: "unknown_cmd" }, 400, origin);
  }
}

// ---- handler ----
export default async (req) => {
  const origin = req.headers.get("origin") || "";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "GET" && req.method !== "POST")
    return json({ ok: false, error: "method_not_allowed" }, 405, origin);

  const store = getStore(STORE_NAME);

  let action = "state", cmd = "", amount = 0, body = {};
  if (req.method === "POST") {
    body = await req.json().catch(() => ({}));
    action = String(body.action || "state"); cmd = String(body.cmd || ""); amount = body.amount;
  }

  if (action === "admin") {
    if (!isAdmin(req)) return json({ ok: false, error: "forbidden" }, 403, origin);
    return handleAdmin(cmd, body, store, origin);
  }

  const op = await resolveOperator(req, store);
  if (!op) return json({ ok: false, error: "unauthorized" }, 401, origin);

  const conf = await getConfig(store);
  const key = `op/${op.id}.json`;
  const cfgOut = { rate: conf.rate, feePct: conf.feePct, bluesn0wPrice: conf.bluesn0wPrice };

  if (action === "state") {
    const state = (await store.get(key, { type: "json" }).catch(() => null)) || defaultState(conf);
    return json({ ok: true, state, config: cfgOut }, 200, origin);
  }

  const by = op.impersonated ? "impersonate" : "operator";
  const apply = async (state) => {
    if (!state) state = defaultState(conf);
    if (state.status === "closed") return { error: "account_closed", status: 403, state };
    let code, charged = false, amt = null;

    if (action === "convert") {
      if (!isAmount(amount)) return { error: "bad_amount", status: 400, state };
      if (amount > state.wallet) return { error: "insufficient_wallet", status: 400, state };
      const credits = Math.floor(amount * conf.rate * (1 - conf.feePct / 100));
      state.wallet -= amount; state.credits += credits; amt = amount;
    } else if (action === "deposit") {
      if (!isAmount(amount)) return { error: "bad_amount", status: 400, state };
      if (amount > state.wallet) return { error: "insufficient_wallet", status: 400, state };
      state.wallet -= amount; state.account += amount; amt = amount;
    } else if (action === "withdraw") {
      if (!isAmount(amount)) return { error: "bad_amount", status: 400, state };
      if (amount > state.account) return { error: "insufficient_account", status: 400, state };
      state.account -= amount; state.wallet += amount; amt = amount;
    } else if (action === "buyBluesn0w") {
      if (state.bluesn0wCode) // déjà acheté → pas d'écriture, pas de log
        return { skip: true, state, result: { code: state.bluesn0wCode, charged: false, logEntry: null } };
      if (state.credits < conf.bluesn0wPrice) return { error: "insufficient_credits", status: 400, state };
      state.credits -= conf.bluesn0wPrice; state.bluesn0wCode = genCode();
      code = state.bluesn0wCode; charged = true; amt = conf.bluesn0wPrice;
    } else {
      return { error: "unknown_action", status: 400, state };
    }

    state.updatedAt = Date.now();
    const logEntry = { ts: state.updatedAt, type: action, amount: amt, balance: balanceOf(state), by };
    if (charged) logEntry.code = code;
    return { value: state, result: { code, charged, logEntry } };
  };

  const res = await mutate(store, key, apply);
  if (res.error) return json({ ok: false, error: res.error, state: res.state }, res.status || 400, origin);
  if (res.result.logEntry) await logTx(store, op.id, res.result.logEntry);
  return json({ ok: true, state: res.value, code: res.result.code, charged: res.result.charged, config: cfgOut }, 200, origin);
};

export const config = { path: "/api/bank" };
