// ============================================================
// Netlify Function — API iMessage Aypona V3.1
// ============================================================
// API moderne Netlify : signature (req: Request) => Response
// Routing : POST /.netlify/functions/api  body { action, ... }
// ============================================================

import { getStore } from '@netlify/blobs';
import { createHash, randomBytes } from 'node:crypto';

// =====================================================================
// Helpers HTTP — RETOUR D'UN VRAI Response (web standard), PAS Lambda !
// =====================================================================

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const newId  = (prefix = '') => prefix + Date.now().toString(36) + randomBytes(4).toString('hex');
const normPseudo = (p) => String(p || '').trim().toLowerCase();

// =====================================================================
// Stores Netlify Blobs
// =====================================================================
// Note : on N'UTILISE PAS consistency: 'strong' au niveau du store
// (ça force tous les reads à passer par l'API Netlify, plus lent).
// On préfère le mode par défaut (eventual, propagation < 60s) qui est
// largement suffisant pour notre cas, et qui marche sans config.
function stores() {
  return {
    users:    getStore('aymessage-users'),
    sessions: getStore('aymessage-sessions'),
    messages: getStore('aymessage-messages'),
  };
}

const convIdOf = (a, b) => [a, b].sort().join('::');

// =====================================================================
// Auth helper
// =====================================================================
async function getUserFromAuth(req) {
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return null;
  const { sessions, users } = stores();
  const sess = await sessions.get(token, { type: 'json' });
  if (!sess) return null;
  const user = await users.get(sess.pseudo, { type: 'json' });
  if (!user) return null;
  return user;
}

// =====================================================================
// Validation
// =====================================================================
function validatePseudo(p) {
  if (!p || typeof p !== 'string') return 'Pseudo manquant';
  const trimmed = p.trim();
  if (trimmed.length < 2)  return 'Pseudo trop court (min 2)';
  if (trimmed.length > 20) return 'Pseudo trop long (max 20)';
  if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) return 'Pseudo : lettres, chiffres, _ et - uniquement';
  return null;
}
function validateCode(c) {
  if (!c || typeof c !== 'string') return 'Code manquant';
  if (!/^\d{6}$/.test(c)) return 'Le code doit contenir 6 chiffres';
  return null;
}

// =====================================================================
// HANDLER PRINCIPAL — signature moderne Netlify
// =====================================================================
export default async (req) => {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse(405, { error: 'Méthode non autorisée' });
  }

  // Lecture du body — protégée
  let body = {};
  try {
    const text = await req.text();
    body = text ? JSON.parse(text) : {};
  } catch (e) {
    return jsonResponse(400, { error: 'JSON invalide' });
  }

  const action = body.action;
  if (!action) return jsonResponse(400, { error: 'Action manquante' });

  try {
    switch (action) {
      case 'register': return await register(body);
      case 'login':    return await login(body);
      case 'me':       return await whoami(req);
      case 'users':    return await listUsers(req);
      case 'send':     return await sendMessage(req, body);
      case 'inbox':    return await getInbox(req);
      case 'poll':     return await pollMessages(req, body);
      case 'delete':   return await deleteMessage(req, body);
      case 'react':    return await reactMessage(req, body);
      case 'read':     return await markRead(req, body);
      default:         return jsonResponse(400, { error: 'Action inconnue: ' + action });
    }
  } catch (err) {
    // Log détaillé côté Netlify
    console.error(`[api] action=${action} error:`, err);
    return jsonResponse(500, {
      error: 'Erreur serveur',
      detail: String(err && err.message || err),
    });
  }
};

// =====================================================================
// register : crée un compte avec un code à 6 chiffres
// =====================================================================
async function register({ pseudo }) {
  const errP = validatePseudo(pseudo);
  if (errP) return jsonResponse(400, { error: errP });

  const { users, sessions } = stores();
  const key = normPseudo(pseudo);

  const existing = await users.get(key, { type: 'json' });
  if (existing) return jsonResponse(409, { error: 'Ce pseudo est déjà pris' });

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const user = {
    pseudo: pseudo.trim(),
    pseudoLower: key,
    codeHash: sha256(code),
    createdAt: Date.now(),
  };
  await users.setJSON(key, user);

  const token = newId('s_');
  await sessions.setJSON(token, { pseudo: key, createdAt: Date.now() });

  return jsonResponse(200, {
    ok: true,
    pseudo: user.pseudo,
    code,
    token,
  });
}

// =====================================================================
// login
// =====================================================================
async function login({ pseudo, code }) {
  const errP = validatePseudo(pseudo);
  if (errP) return jsonResponse(400, { error: errP });
  const errC = validateCode(code);
  if (errC) return jsonResponse(400, { error: errC });

  const { users, sessions } = stores();
  const key = normPseudo(pseudo);
  const user = await users.get(key, { type: 'json' });
  if (!user) return jsonResponse(401, { error: 'Pseudo ou code invalide' });
  if (user.codeHash !== sha256(code)) return jsonResponse(401, { error: 'Pseudo ou code invalide' });

  const token = newId('s_');
  await sessions.setJSON(token, { pseudo: key, createdAt: Date.now() });

  return jsonResponse(200, { ok: true, pseudo: user.pseudo, token });
}

// =====================================================================
// me
// =====================================================================
async function whoami(req) {
  const user = await getUserFromAuth(req);
  if (!user) return jsonResponse(401, { error: 'Non authentifié' });
  return jsonResponse(200, { pseudo: user.pseudo });
}

// =====================================================================
// users — annuaire
// =====================================================================
async function listUsers(req) {
  const me = await getUserFromAuth(req);
  if (!me) return jsonResponse(401, { error: 'Non authentifié' });
  const { users } = stores();
  const { blobs } = await users.list();
  const all = await Promise.all(blobs.map(b => users.get(b.key, { type: 'json' })));
  const list = all
    .filter(u => u && u.pseudoLower !== me.pseudoLower)
    .map(u => ({ pseudo: u.pseudo, createdAt: u.createdAt }))
    .sort((a, b) => a.pseudo.localeCompare(b.pseudo));
  return jsonResponse(200, { users: list });
}

// =====================================================================
// send
// =====================================================================
async function sendMessage(req, { to, text }) {
  const me = await getUserFromAuth(req);
  if (!me) return jsonResponse(401, { error: 'Non authentifié' });
  if (!to || typeof to !== 'string') return jsonResponse(400, { error: 'Destinataire manquant' });
  if (!text || typeof text !== 'string' || !text.trim()) return jsonResponse(400, { error: 'Message vide' });
  if (text.length > 4000) return jsonResponse(400, { error: 'Message trop long' });

  const { users, messages } = stores();
  const toKey = normPseudo(to);
  const recipient = await users.get(toKey, { type: 'json' });
  if (!recipient) return jsonResponse(404, { error: 'Destinataire introuvable' });
  if (toKey === me.pseudoLower) return jsonResponse(400, { error: "Tu ne peux pas t'envoyer un message à toi-même" });

  const cId = convIdOf(me.pseudoLower, toKey);
  const list = (await messages.get(cId, { type: 'json' })) || [];
  const msg = {
    id: newId('m_'),
    from: me.pseudo,
    fromLower: me.pseudoLower,
    to: recipient.pseudo,
    toLower: toKey,
    text: text.trim(),
    ts: Date.now(),
    reaction: null,
    readBy: [me.pseudoLower],
  };
  list.push(msg);
  if (list.length > 1000) list.splice(0, list.length - 1000);
  await messages.setJSON(cId, list);

  return jsonResponse(200, { ok: true, message: msg });
}

// =====================================================================
// inbox
// =====================================================================
async function getInbox(req) {
  const me = await getUserFromAuth(req);
  if (!me) return jsonResponse(401, { error: 'Non authentifié' });

  const { messages } = stores();
  const { blobs } = await messages.list();
  const myKey = me.pseudoLower;

  const convs = [];
  for (const b of blobs) {
    if (!b.key.includes('::')) continue;
    const [a, c] = b.key.split('::');
    if (a !== myKey && c !== myKey) continue;
    const list = await messages.get(b.key, { type: 'json' });
    if (!list) continue;
    const otherKey = a === myKey ? c : a;
    const sample = list.find(m => m.fromLower === otherKey || m.toLower === otherKey);
    const otherPseudo = sample
      ? (sample.fromLower === otherKey ? sample.from : sample.to)
      : otherKey;
    convs.push({
      id: b.key,
      otherPseudo,
      otherPseudoLower: otherKey,
      messages: list,
    });
  }
  convs.sort((x, y) => {
    const lx = x.messages[x.messages.length - 1]?.ts || 0;
    const ly = y.messages[y.messages.length - 1]?.ts || 0;
    return ly - lx;
  });
  return jsonResponse(200, { conversations: convs, now: Date.now() });
}

// =====================================================================
// poll
// =====================================================================
async function pollMessages(req, { since = 0 }) {
  const me = await getUserFromAuth(req);
  if (!me) return jsonResponse(401, { error: 'Non authentifié' });

  const { messages } = stores();
  const { blobs } = await messages.list();
  const myKey = me.pseudoLower;
  const cutoff = Number(since) || 0;

  const updates = [];
  for (const b of blobs) {
    if (!b.key.includes('::')) continue;
    const [a, c] = b.key.split('::');
    if (a !== myKey && c !== myKey) continue;
    const list = await messages.get(b.key, { type: 'json' });
    if (!list || !list.length) continue;
    const last = list[list.length - 1];
    if (last.ts <= cutoff) continue;
    const otherKey = a === myKey ? c : a;
    const sample = list.find(m => m.fromLower === otherKey || m.toLower === otherKey) || last;
    const otherPseudo = sample.fromLower === otherKey ? sample.from : sample.to;
    updates.push({
      id: b.key,
      otherPseudo,
      otherPseudoLower: otherKey,
      messages: list,
    });
  }
  return jsonResponse(200, { updates, now: Date.now() });
}

// =====================================================================
// delete
// =====================================================================
async function deleteMessage(req, { msgId, otherPseudo }) {
  const me = await getUserFromAuth(req);
  if (!me) return jsonResponse(401, { error: 'Non authentifié' });
  if (!msgId || !otherPseudo) return jsonResponse(400, { error: 'Paramètres manquants' });

  const { messages } = stores();
  const cId = convIdOf(me.pseudoLower, normPseudo(otherPseudo));
  const list = await messages.get(cId, { type: 'json' });
  if (!list) return jsonResponse(404, { error: 'Conversation introuvable' });

  const msg = list.find(m => m.id === msgId);
  if (!msg) return jsonResponse(404, { error: 'Message introuvable' });
  if (msg.fromLower !== me.pseudoLower) return jsonResponse(403, { error: 'Tu ne peux supprimer que tes propres messages' });

  const filtered = list.filter(m => m.id !== msgId);
  await messages.setJSON(cId, filtered);
  return jsonResponse(200, { ok: true });
}

// =====================================================================
// react
// =====================================================================
async function reactMessage(req, { msgId, otherPseudo, reaction }) {
  const me = await getUserFromAuth(req);
  if (!me) return jsonResponse(401, { error: 'Non authentifié' });
  if (!msgId || !otherPseudo) return jsonResponse(400, { error: 'Paramètres manquants' });
  if (reaction && typeof reaction !== 'string') return jsonResponse(400, { error: 'Réaction invalide' });

  const { messages } = stores();
  const cId = convIdOf(me.pseudoLower, normPseudo(otherPseudo));
  const list = await messages.get(cId, { type: 'json' });
  if (!list) return jsonResponse(404, { error: 'Conversation introuvable' });

  const msg = list.find(m => m.id === msgId);
  if (!msg) return jsonResponse(404, { error: 'Message introuvable' });

  msg.reaction = reaction || null;
  msg.reactionBy = reaction ? me.pseudo : null;
  await messages.setJSON(cId, list);
  return jsonResponse(200, { ok: true, message: msg });
}

// =====================================================================
// read
// =====================================================================
async function markRead(req, { otherPseudo }) {
  const me = await getUserFromAuth(req);
  if (!me) return jsonResponse(401, { error: 'Non authentifié' });
  if (!otherPseudo) return jsonResponse(400, { error: 'Paramètres manquants' });

  const { messages } = stores();
  const cId = convIdOf(me.pseudoLower, normPseudo(otherPseudo));
  const list = await messages.get(cId, { type: 'json' });
  if (!list) return jsonResponse(200, { ok: true });

  let changed = false;
  for (const m of list) {
    if (!Array.isArray(m.readBy)) m.readBy = [];
    if (!m.readBy.includes(me.pseudoLower)) {
      m.readBy.push(me.pseudoLower);
      changed = true;
    }
  }
  if (changed) await messages.setJSON(cId, list);
  return jsonResponse(200, { ok: true });
}
