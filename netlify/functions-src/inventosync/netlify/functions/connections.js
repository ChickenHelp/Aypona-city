import { getConfig, setConfig, appendLog } from '../../lib/store.js';
import { ok, fail, preflight } from '../../lib/http.js';

// In production, gate POST behind a Netlify Identity / IP allowlist.
// For this template we trust the deploy URL — add your own auth.
export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return preflight();

  if (event.httpMethod === 'GET') {
    const conf = await getConfig();
    // Mask secrets in the read response
    const masked = mask(conf);
    return ok({ connections: masked });
  }

  if (event.httpMethod === 'POST') {
    let body;
    try { body = JSON.parse(event.body || '{}'); } catch { return fail('invalid json'); }
    const current = await getConfig();
    // Re-merge: if a token field is empty, keep the one already on disk (UI sends placeholders)
    const merged = mergePreservingSecrets(current, body);
    await setConfig(merged);
    await appendLog({ level: 'info', msg: 'connections · configuration saved' });
    return ok({ connections: mask(merged) });
  }

  return fail('method not allowed', 405);
};

const SECRET_KEYS = ['deliveryToken', 'mgmtToken', 'apiToken', 'botToken'];

function mask(conf) {
  const out = JSON.parse(JSON.stringify(conf || {}));
  for (const group of Object.values(out)) {
    if (!group || typeof group !== 'object') continue;
    for (const k of SECRET_KEYS) {
      if (group[k]) group[k] = '••••••' + String(group[k]).slice(-4);
    }
  }
  return out;
}

function mergePreservingSecrets(prev, next) {
  const out = { ...prev, ...next };
  for (const groupName of Object.keys(out)) {
    const g = out[groupName];
    if (!g || typeof g !== 'object') continue;
    const prevG = prev[groupName] || {};
    for (const k of SECRET_KEYS) {
      if (g[k] && String(g[k]).startsWith('••••••')) g[k] = prevG[k];
    }
  }
  return out;
}
