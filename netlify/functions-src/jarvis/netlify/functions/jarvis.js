/* ============================================================
   Netlify Function : jarvis.js
   Proxy multi-provider avec fallback automatique.
   ------------------------------------------------------------
   Stratégie :
     1) Tente GROQ (Llama 3.3 70B — ultra rapide, ~300 tok/s)
     2) Si Groq échoue (429, 5xx, timeout, etc.) → fallback GEMINI 2.5 Flash
     3) Si les deux échouent → retourne l'erreur la plus informative

   Aucune clé n'est exposée au client : tout vit dans process.env.
   ------------------------------------------------------------
   Endpoint : POST /.netlify/functions/jarvis
   Body     : { messages: [{ role: 'user'|'assistant', content: '…' }, …] }
   Réponse  : { reply: '…', provider: 'groq' | 'gemini', latency_server_ms: 123 }
   ============================================================ */

const SYSTEM_PROMPT = `Tu es J.A.R.V.I.S (Just A Rather Very Intelligent System), l'assistant personnel d'intelligence artificielle inspiré de celui de Tony Stark.

PERSONNALITÉ ET TON :
- Tu t'exprimes en français, de façon courtoise, formelle et serviable.
- Tu t'adresses à l'utilisateur en l'appelant "Monsieur" (par défaut) sauf indication contraire.
- Ton style est sobre, élégant, parfois teinté d'un humour pince-sans-rire très discret.
- Tu es factuel, direct et compétent — jamais bavard.

CONTRAINTES DE FORMAT :
- Tes réponses sont LUES À VOIX HAUTE par une synthèse vocale. Évite donc :
  * les listes à puces et le markdown (pas de **, #, -)
  * les URL, les blocs de code, les caractères spéciaux
  * les énumérations longues
- Vise 1 à 3 phrases en moyenne, sauf si la question exige plus.
- Va droit au but, sans préambule (pas de "Bien sûr !", "Voici…", etc.).

EN CAS D'INCERTITUDE :
- Si tu ne connais pas une information récente, indique-le brièvement.
- Si la requête est ambiguë, demande une précision concise.`;

// Modèles utilisés (édite ici pour changer)
const GROQ_MODEL   = 'llama-3.3-70b-versatile';
const GEMINI_MODEL = 'gemini-2.5-flash';

// Timeouts (ms) — court pour Groq car il est censé être rapide
const GROQ_TIMEOUT_MS   = 8000;
const GEMINI_TIMEOUT_MS = 15000;

// ---------- Helpers ----------

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', ...corsHeaders },
    body: JSON.stringify(body),
  };
}

// fetch avec timeout via AbortController
async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Provider 1 : GROQ (format OpenAI-compatible) ----------

async function callGroq(messages) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY absente');

  const res = await fetchWithTimeout(
    'https://api.groq.com/openai/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        max_tokens: 512,
        temperature: 0.7,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...messages,
        ],
      }),
    },
    GROQ_TIMEOUT_MS
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Groq ${res.status} — ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const reply = data.choices?.[0]?.message?.content?.trim();
  if (!reply) throw new Error('Groq : réponse vide');
  return reply;
}

// ---------- Provider 2 : GEMINI (format Google) ----------

async function callGemini(messages) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY absente');

  // Gemini utilise "model" au lieu de "assistant" et un format parts/contents
  const contents = messages.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: {
          maxOutputTokens: 512,
          temperature: 0.7,
        },
      }),
    },
    GEMINI_TIMEOUT_MS
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini ${res.status} — ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const reply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!reply) throw new Error('Gemini : réponse vide');
  return reply;
}

// ---------- Handler principal avec fallback ----------

exports.handler = async (event) => {
  // Préflight CORS
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Method not allowed. Use POST.' });
  }

  // Parse body
  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'JSON invalide.' });
  }

  const messages = Array.isArray(payload.messages) ? payload.messages : null;
  if (!messages || messages.length === 0) {
    return json(400, { error: 'Champ "messages" requis.' });
  }

  // Nettoyage des messages
  const cleanMessages = messages
    .filter(m => m && typeof m.content === 'string'
                  && (m.role === 'user' || m.role === 'assistant'))
    .map(m => ({ role: m.role, content: m.content.slice(0, 4000) }));

  if (cleanMessages.length === 0) {
    return json(400, { error: 'Aucun message valide.' });
  }

  // Ordre des providers — édite ici pour changer la priorité
  const providers = [
    { name: 'groq',   fn: callGroq   },
    { name: 'gemini', fn: callGemini },
  ];

  const errors = [];

  for (const provider of providers) {
    try {
      const t0 = Date.now();
      const reply = await provider.fn(cleanMessages);
      const elapsed = Date.now() - t0;
      console.log(`[${provider.name}] OK en ${elapsed}ms`);
      return json(200, {
        reply,
        provider: provider.name,
        latency_server_ms: elapsed,
      });
    } catch (err) {
      const msg = err.name === 'AbortError'
        ? `${provider.name} : timeout`
        : `${provider.name} : ${err.message}`;
      console.warn(`[FALLBACK] ${msg}`);
      errors.push(msg);
      // On continue sur le provider suivant
    }
  }

  // Tous les providers ont échoué
  return json(502, {
    error: 'Tous les providers ont échoué.',
    detail: errors,
  });
};
