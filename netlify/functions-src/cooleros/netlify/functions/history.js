// netlify/functions/history.js
// Bearer-authenticated CRUD on operator's persisted session data.
//
// GET    /.netlify/functions/history          → full operator data blob
// POST   /.netlify/functions/history          → upsert messages / assimilated / currentAgent
// DELETE /.netlify/functions/history?part=msg → clear messages (part=all clears everything)

import { getStore } from '@netlify/blobs';
import { createHmac, timingSafeEqual } from 'node:crypto';

const SECRET = Netlify.env.get('COOLER_SECRET') || 'metal-cooler-default-secret-CHANGE-ME';
const STORE_NAME = 'cooler-history';
const MAX_MESSAGES = 200;   // cap stored history (per operator)
const MAX_FRAGMENTS = 24;   // cap assimilated fragments
const MAX_FRAG_LEN  = 12000;

/* ---------------- auth helpers (mirrors auth.js) ---------------- */

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ba = Buffer.from(a), bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

function verifyToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expected = createHmac('sha256', SECRET).update(data).digest('base64url');
  if (!constantTimeEqual(sig, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString());
    if (!payload || !payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch { return null; }
}

function getBearer(req) {
  const h = req.headers.get('authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1].trim() : null;
}

/* ---------------- blob helpers ---------------- */

function key(handle) { return `operator:${handle}`; }

async function loadData(handle) {
  const store = getStore(STORE_NAME);
  try {
    const data = await store.get(key(handle), { type: 'json' });
    return data || { messages: [], assimilated: [], currentAgent: 'core', meta: {} };
  } catch {
    return { messages: [], assimilated: [], currentAgent: 'core', meta: {} };
  }
}

async function saveData(handle, data) {
  const store = getStore(STORE_NAME);
  const safe = {
    messages:     Array.isArray(data.messages)     ? data.messages.slice(-MAX_MESSAGES) : [],
    assimilated:  Array.isArray(data.assimilated)  ? data.assimilated
                    .map(f => typeof f === 'string' ? f.slice(0, MAX_FRAG_LEN) : '')
                    .filter(Boolean).slice(-MAX_FRAGMENTS) : [],
    currentAgent: typeof data.currentAgent === 'string' ? data.currentAgent : 'core',
    meta: {
      ...(data.meta || {}),
      lastUpdate: Date.now(),
      messageCount: Array.isArray(data.messages) ? data.messages.length : 0
    }
  };
  await store.setJSON(key(handle), safe);
  return safe;
}

async function deleteData(handle) {
  const store = getStore(STORE_NAME);
  await store.delete(key(handle));
}

/* ---------------- handler ---------------- */

export default async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: corsHeaders()
    });
  }

  const tok = getBearer(req);
  const payload = verifyToken(tok);
  if (!payload) return json({ error: 'UNAUTHORIZED' }, 401);

  const handle = payload.handle;
  if (!handle) return json({ error: 'INVALID TOKEN PAYLOAD' }, 401);

  try {
    if (req.method === 'GET') {
      const data = await loadData(handle);
      return json({ operator: { handle, name: payload.name, role: payload.role }, data });
    }

    if (req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const saved = await saveData(handle, body);
      return json({ ok: true, data: saved });
    }

    if (req.method === 'DELETE') {
      const url = new URL(req.url);
      const part = url.searchParams.get('part') || 'all';

      if (part === 'all') {
        await deleteData(handle);
        return json({ ok: true, cleared: 'all' });
      }
      if (part === 'messages') {
        const cur = await loadData(handle);
        cur.messages = [];
        await saveData(handle, cur);
        return json({ ok: true, cleared: 'messages' });
      }
      if (part === 'assimilated') {
        const cur = await loadData(handle);
        cur.assimilated = [];
        await saveData(handle, cur);
        return json({ ok: true, cleared: 'assimilated' });
      }
      return json({ error: 'Unknown part' }, 400);
    }

    return json({ error: 'Method not allowed' }, 405);
  } catch (err) {
    return json({ error: 'Internal failure', detail: err.message }, 500);
  }
};

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  };
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      ...corsHeaders(),
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });
}
