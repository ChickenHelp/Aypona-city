// Shared helpers for the serverless functions.
// Keeps the answer (city + coords) opaque to the client between rounds.

import crypto from 'node:crypto';

// Use a secret to sign tokens. In production set ROUND_TOKEN_SECRET in the
// Netlify env vars; the dev fallback is fine for local play.
const SECRET = process.env.ROUND_TOKEN_SECRET || 'street-snap-dev-secret-change-me';

function b64urlEncode(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function b64urlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(b64, 'base64').toString('utf8');
}

export function signRoundToken(payload) {
  const body = b64urlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', SECRET)
    .update(body)
    .digest('base64')
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${body}.${sig}`;
}

export function verifyRoundToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = crypto
    .createHmac('sha256', SECRET)
    .update(body)
    .digest('base64')
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  // constant-time compare
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(b64urlDecode(body));
  } catch {
    return null;
  }
}

// Great-circle distance in kilometres.
export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// GeoGuessr-style exponential decay. 5000 pts max, halves roughly every 1500 km.
export function scoreFromDistance(km) {
  const max = 5000;
  const decay = 1500;
  const raw = max * Math.exp(-km / decay);
  return Math.max(0, Math.round(raw));
}

// Verdict label based on distance.
export function verdictForDistance(km) {
  if (km < 25) return 'Bullseye';
  if (km < 100) return 'Sharp';
  if (km < 400) return 'Close';
  if (km < 1500) return 'Continent right';
  if (km < 4000) return 'Hemisphere';
  return 'Way off';
}

export function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(body),
  };
}
