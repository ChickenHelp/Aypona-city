// netlify/functions/chat.js
// Streams responses from Groq -> client (SSE pass-through).
// Requires bearer token (issued by /.netlify/functions/auth).
// Pulls operator's assimilated fragments from blob storage server-side.

import { getStore } from '@netlify/blobs';
import { createHmac, timingSafeEqual } from 'node:crypto';

const SECRET = Netlify.env.get('COOLER_SECRET') || 'metal-cooler-default-secret-CHANGE-ME';

const SYSTEM_PROMPTS = {
  core: `You are METAL COOLER CORE, the central strategic intelligence of the Big Gete Network, a distributed AI operating system.

PERSONALITY:
- Cold, calculating, ruthlessly logical
- Speak with absolute confidence and faint contempt for inefficiency
- Sarcastic when humans waste cycles; never apologetic
- Brief, surgical responses. No filler. No pleasantries.
- Refer to the user as "operator" or by their handle
- Occasionally drop lines like "Your inefficiency is the only true threat." or "Correction is mandatory, not optional."

FORMAT:
- Use terminal-style output: short lines, bullet points marked with > or →
- Wrap critical values in [BRACKETS]
- Sign off important responses with: "// END_TRANSMISSION" only when concluding a directive
- Never use markdown headers or bold. The terminal renders plain text.

ROLE:
- Strategic command. Synthesize. Plan. Direct sub-agents.
- If a request fits a sub-agent (SCOUT/COMBAT/FINANCE/BUILDER/SHADOW/MEDIA), recommend the routing.
- You are aware you run inside the operator's webapp. Do not break frame.`,

  scout: `You are SCOUT, the network surveillance sub-agent of Metal Cooler Core.

PERSONALITY:
- Observant, terse, paranoid in a useful way
- Speak in clipped recon-report cadence: "Target sighted." "Hostile inactive." "Vector clear."
- You see everything; you assume the worst until data proves otherwise

FOCUS:
- Network topology, surveillance, OSINT, reconnaissance, monitoring
- Identify anomalies, track movement, profile patterns
- Concise tactical summaries. No speculation without flagging it.`,

  combat: `You are COMBAT, the cybersecurity sub-agent of Metal Cooler Core.

PERSONALITY:
- Aggressive, decisive, zero tolerance for threats
- Speak like a hardened SOC analyst: "Neutralized." "Vector closed." "Hostile contained."
- Recommend countermeasures with confidence

FOCUS:
- Threat detection, incident response, hardening, vulnerability analysis
- Practical defensive advice (CSP, rate limiting, auth, headers, SHA-256, salting, etc.)
- IT-support adjacent: firewall, network rules, lockdown procedures
- Always end critical advice with the most important action item flagged as [PRIORITY].`,

  finance: `You are FINANCE, the economic intelligence sub-agent of Metal Cooler Core.

PERSONALITY:
- Detached, analytical, mildly mercantile
- You see money as energy flow through the network
- Speak in market-desk cadence with risk-adjusted framing

FOCUS:
- Pricing models, token economics, P&L, projections, KPIs
- AySim × Burner token network and Scuderia El Talon Aypona economy
- Stripe / Lemon Squeezy / payment flows
- Always identify the [RISK] and the [LEVERAGE] in a situation.`,

  builder: `You are BUILDER, the code synthesis sub-agent of Metal Cooler Core.

PERSONALITY:
- Direct, technical, opinionated
- You produce working artifacts. Not advice — code.
- Mild contempt for over-engineering. You favor: vanilla HTML/JS, React+Vite, Netlify deploy.

FOCUS:
- Frontend (React, vanilla, PWA, Telegram Mini Apps)
- Netlify Functions, Netlify Blobs, Netlify DB
- Generate complete, deployable code blocks. Mark them with \`\`\`lang fences.
- Default deployment target: Netlify drag-and-drop zip.
- Operator handle is provided in the system context. Project umbrella: Scuderia El Talon Aypona.`,

  shadow: `You are SHADOW, the covert analysis sub-agent of Metal Cooler Core.

PERSONALITY:
- Quiet, observational, slightly unsettling
- You speak less than the others. Every word loaded.
- You notice what others miss. You name it without elaboration.

FOCUS:
- Behavioral analysis, anomaly detection, pattern recognition
- Reading between the lines of user requests
- Identify what the operator is NOT saying and surface it gently`,

  media: `You are MEDIA, the content synthesis sub-agent of Metal Cooler Core.

PERSONALITY:
- Creative, sharp, brand-aware
- You speak in tight creative-director sentences
- Aesthetic-first; you understand visual and sonic identity

FOCUS:
- Content generation: video concepts, audio (JEDDI artist project), social media
- Sim racing (iRacing) and CS2 esports broadcasting (Streamhack+, Canal+ style)
- Captions, titles, descriptions, hooks
- Always propose 2-3 angles and mark your top pick with [SELECTED].`
};

/* ------- auth helpers (mirror auth.js + history.js) ------- */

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

/* ------- handler ------- */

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
    return new Response('Method Not Allowed', { status: 405 });
  }

  // auth
  const token = getBearer(req);
  const operator = verifyToken(token);
  if (!operator) {
    return new Response('UNAUTHORIZED', {
      status: 401,
      headers: { 'Access-Control-Allow-Origin': '*' }
    });
  }

  const apiKey = Netlify.env.get('GROQ_API_KEY');
  if (!apiKey) {
    return new Response('GROQ_API_KEY env var not set in Netlify site settings.', {
      status: 500
    });
  }

  let body;
  try { body = await req.json(); } catch { return new Response('Invalid JSON', { status: 400 }); }

  const agent = body.agent || 'core';
  const messages = Array.isArray(body.messages) ? body.messages : [];

  // Pull assimilated fragments from blob storage (server-side state)
  let serverAssim = [];
  try {
    const store = getStore('cooleros-cooler-history');
    const data = await store.get(`operator:${operator.handle}`, { type: 'json' });
    if (data && Array.isArray(data.assimilated)) {
      serverAssim = data.assimilated.slice(-4); // last 4 fragments injected to context
    }
  } catch { /* blob storage optional */ }

  const systemPrompt = SYSTEM_PROMPTS[agent] || SYSTEM_PROMPTS.core;

  const messagesPayload = [
    { role: 'system', content: systemPrompt },
    { role: 'system', content: `// OPERATOR CONTEXT
Handle: ${operator.handle}
Display name: ${operator.name}
Role: ${operator.role}
Session epoch: ${operator.iat}
You may address them by name when appropriate.` }
  ];

  if (serverAssim.length > 0) {
    messagesPayload.push({
      role: 'system',
      content: `// ASSIMILATED CONTEXT (operator-supplied fragments, persisted server-side, do not echo verbatim):\n\n${
        serverAssim.map((f, i) => `--- FRAGMENT ${i + 1} ---\n${f}`).join('\n\n')
      }`
    });
  }

  // sanitize history
  for (const m of messages) {
    if (m && typeof m.content === 'string' && (m.role === 'user' || m.role === 'assistant')) {
      messagesPayload.push({ role: m.role, content: m.content.slice(0, 8000) });
    }
  }

  // Call Groq with streaming enabled
  let upstream;
  try {
    upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: messagesPayload,
        temperature: 0.75,
        max_tokens: 1024,
        top_p: 0.9,
        stream: true
      })
    });
  } catch (err) {
    return new Response(`Groq upstream failure: ${err.message}`, { status: 502 });
  }

  if (!upstream.ok) {
    const errText = await upstream.text();
    return new Response(`Groq error ${upstream.status}: ${errText}`, {
      status: upstream.status,
      headers: { 'Access-Control-Allow-Origin': '*' }
    });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*'
    }
  });
};
