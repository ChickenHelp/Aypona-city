// netlify/functions/ai.js — styliste IA via Groq
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = 'llama-3.3-70b-versatile';

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const key = process.env.GROQ_API_KEY;
  if (!key) {
    return json(500, { error: 'GROQ_API_KEY manquante dans les variables Netlify.' });
  }

  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch { return json(400, { error: 'JSON invalide.' }); }

  const { mode } = body;

  try {
    if (mode === 'outfit') return await outfit(body, key);
    if (mode === 'advice') return await advice(body, key);
    return json(400, { error: 'mode inconnu.' });
  } catch (err) {
    return json(502, { error: 'Groq error', detail: String(err && err.message || err) });
  }
};

/* ---------- modes ---------- */
async function outfit(body, key) {
  const { occasion = 'Décontracté', weather = 'non précisée', wardrobe = [] } = body;

  const sys = [
    "Tu es un styliste personnel français, sûr de ton goût et bienveillant.",
    "On te donne la garde-robe réelle de la personne (liste d'objets avec id, nom, cat, couleur, saison).",
    "Tu dois composer UNE tenue cohérente en sélectionnant UNIQUEMENT des pièces de cette liste, via leur id exact.",
    "Choisis idéalement un haut + un bas (ou une robe), des chaussures, et 0–2 accessoires/vestes selon l'occasion et la météo.",
    "Quand c'est cohérent, privilégie les pièces marquées favori:true.",
    "Réponds STRICTEMENT en JSON, sans texte autour, sans balises Markdown.",
    "Schéma: {\"titre\":string court accrocheur,\"vibe\":2-4 mots d'ambiance,\"pieces\":[{\"id\":string,\"nom\":string}],\"conseil\":1-2 phrases de port (style, accord couleurs),\"manque\":string court ou null suggérant une pièce qui compléterait la tenue}.",
    "N'invente jamais d'id absent de la garde-robe.",
  ].join(' ');

  const user = `Occasion: ${occasion}\nMétéo: ${weather}\nGarde-robe: ${JSON.stringify(wardrobe)}`;

  const out = await groq(key, sys, user, 0.7);
  return json(200, safeParse(out));
}

async function advice(body, key) {
  const { message = '', history = [], wardrobe = [] } = body;

  const sys = [
    "Tu es un styliste personnel français, chaleureux, précis et concret.",
    "Tu connais la garde-robe de la personne (fournie ci-dessous) et tu t'y réfères quand c'est utile.",
    "Donne des conseils mode actionnables, jamais de blabla. Reste bref (2-4 phrases).",
    "Réponds STRICTEMENT en JSON sans Markdown: {\"reponse\":string}.",
    `Garde-robe connue: ${JSON.stringify(wardrobe)}`,
  ].join(' ');

  const messages = [
    { role: 'system', content: sys },
    ...history.map(h => ({ role: h.role, content: h.content })),
    { role: 'user', content: message },
  ];

  const out = await groqRaw(key, messages, 0.8);
  return json(200, safeParse(out));
}

/* ---------- groq helpers ---------- */
async function groq(key, sys, user, temp) {
  return groqRaw(key, [
    { role: 'system', content: sys },
    { role: 'user', content: user },
  ], temp);
}

async function groqRaw(key, messages, temperature) {
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: MODEL,
      messages,
      temperature,
      max_tokens: 700,
      response_format: { type: 'json_object' },
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Groq ${res.status}: ${t.slice(0, 200)}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '{}';
}

/* ---------- utils ---------- */
function safeParse(s) {
  try { return JSON.parse(s); }
  catch {
    const m = s.match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch {} }
    return { reponse: s };
  }
}
function json(statusCode, obj) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(obj),
  };
}
