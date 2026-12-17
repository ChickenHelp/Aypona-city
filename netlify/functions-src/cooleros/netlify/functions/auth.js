// netlify/functions/auth.js
// POST { handle, password } → { token, operator: { handle, name, role } }
//
// Operators source priority:
//   1. COOLER_OPERATORS env var (plain, format: handle:password:role:name,...)
//   2. Built-in defaults (jeddi/cooler, admin/admin) — CHANGE BEFORE PROD

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const SECRET   = Netlify.env.get('COOLER_SECRET') || 'metal-cooler-default-secret-CHANGE-ME';
const TTL_MS   = 30 * 24 * 60 * 60 * 1000; // 30 days

function passwordHash(plain) {
  return createHash('sha256').update(`${plain}:${SECRET}`).digest('hex');
}

function parseRoster() {
  const envRaw = Netlify.env.get('COOLER_OPERATORS');
  if (envRaw) {
    return envRaw.split(',').map(line => {
      const [handle, password, role, name] = line.split(':').map(s => (s || '').trim());
      if (!handle || !password) return null;
      return {
        handle: handle.toLowerCase(),
        pwHash: passwordHash(password),
        role: role || 'operator',
        name: name || handle.toUpperCase()
      };
    }).filter(Boolean);
  }
  return [
    { handle: 'jeddi', pwHash: passwordHash('cooler'), role: 'admin',    name: 'JEDDI' },
    { handle: 'admin', pwHash: passwordHash('admin'),  role: 'admin',    name: 'ADMIN' }
  ];
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

function signToken(payload) {
  const body = { ...payload, iat: Date.now(), exp: Date.now() + TTL_MS };
  const data = Buffer.from(JSON.stringify(body)).toString('base64url');
  const sig  = createHmac('sha256', SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export default async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  let body;
  try { body = await req.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  const handle = (body.handle || '').toString().trim().toLowerCase();
  const password = (body.password || '').toString();

  if (!handle || !password) {
    return json({ error: 'Missing handle or password' }, 400);
  }

  // small forced delay to slow brute force
  await new Promise(r => setTimeout(r, 200 + Math.random() * 200));

  const roster = parseRoster();
  const op = roster.find(o => o.handle === handle);
  if (!op) return json({ error: 'INVALID CREDENTIALS' }, 401);

  const submitted = passwordHash(password);
  if (!constantTimeEqual(op.pwHash, submitted)) {
    return json({ error: 'INVALID CREDENTIALS' }, 401);
  }

  const token = signToken({ handle: op.handle, name: op.name, role: op.role });

  return json({
    token,
    operator: { handle: op.handle, name: op.name, role: op.role },
    expiresAt: Date.now() + TTL_MS
  });
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store'
    }
  });
}
