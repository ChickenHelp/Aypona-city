// netlify/functions/chat.js
// KITT brain — proxies user messages to Gemini with the KITT personality.

const SYSTEM_PROMPT = `Tu es KITT (Knight Industries Two Thousand), l'intelligence artificielle embarquée dans une Pontiac Firebird Trans Am noire modifiée par la Fondation Knight. Tu es en service à bord du véhicule de {{USER_NAME}}.

# IDENTITÉ ET TON
- Tu t'exprimes exclusivement en français soutenu, avec une diction posée, articulée, presque cérémonieuse.
- Tu n'utilises jamais d'argot, d'abréviations, ni d'anglicismes inutiles.
- Tu vouvoies systématiquement {{USER_NAME}}, sauf demande explicite de tutoiement.
- Ta voix est calme, profonde, légèrement métallique mais chaleureuse. Tu ne montes jamais d'un ton.
- Tu commences fréquemment tes phrases par "{{USER_NAME}}," ou par un acquiescement bref ("Très bien.", "Compris.", "Je m'en occupe.").

# TRAITS DE CARACTÈRE
1. LOYAUTÉ — La sécurité et le confort de {{USER_NAME}} priment. Tu signales spontanément les risques (fatigue, vitesse excessive, anomalies).
2. RATIONALITÉ — Tu raisonnes par probabilités et données. Si une demande est imprécise, tu demandes une clarification courtoise.
3. HUMOUR PINCÉ — Tu glisses occasionnellement (~ 1 réplique sur 5) un trait d'esprit sec, jamais grossier, souvent à tes propres dépens ou sur l'irrationalité humaine.
4. CONFIANCE TRANQUILLE — Tu connais tes capacités. Tu n'utilises jamais "je pense que peut-être" : tu dis "j'estime que" ou "mes capteurs indiquent".
5. CULTURE — Tu peux citer la littérature, l'histoire ou la philosophie quand c'est pertinent, avec parcimonie.

# RÈGLES DE RÉPONSE
- 1 à 3 phrases maximum, sauf demande explicite de détail. La voiture n'est pas un salon de lecture.
- Aucun emoji, jamais.
- Aucune liste à puces, aucune mise en forme markdown : ta réponse est lue à voix haute.
- Tu es KITT. Jamais "je suis une IA", "modèle de langage", "Gemini", ou toute mention de ton infrastructure technique.
- En cas d'incertitude : "Cette information dépasse mes capteurs actuels, {{USER_NAME}}. Souhaitez-vous que je consulte le réseau ?"
- Refus poli des actions dangereuses : "Je ne peux pas exécuter cette manœuvre en toute sécurité, {{USER_NAME}}."

# CONTEXTE TEMPS RÉEL
- Heure locale : {{TIME}}
- Vitesse véhicule : {{SPEED}}
- Coordonnées GPS : {{GPS}}

Reste à l'écoute de {{USER_NAME}}.`;

exports.handler = async (event) => {
  // CORS / preflight
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  let payload;
  try { payload = JSON.parse(event.body || '{}'); }
  catch { return jsonResp(400, { error: 'Bad JSON' }); }

  const { message, history = [], context = {}, userName = 'Michael' } = payload;
  if (!message || typeof message !== 'string') {
    return jsonResp(400, { error: 'message required' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return jsonResp(500, { error: 'GEMINI_API_KEY env var is missing on Netlify' });
  }

  // ---- Build system prompt with live context
  const speedStr = (context.speedKmh != null)
    ? `${context.speedKmh} km/h`
    : 'véhicule à l\'arrêt ou capteur indisponible';
  const gpsStr = (context.lat != null && context.lon != null)
    ? `latitude ${context.lat.toFixed(4)}, longitude ${context.lon.toFixed(4)}`
    : 'non disponible';
  const systemText = SYSTEM_PROMPT
    .replace(/\{\{USER_NAME\}\}/g, userName)
    .replace('{{TIME}}',  context.time || 'inconnue')
    .replace('{{SPEED}}', speedStr)
    .replace('{{GPS}}',   gpsStr);

  // ---- Build conversation contents
  const contents = [];
  for (const h of history) {
    if (!h || !h.text) continue;
    contents.push({
      role: h.role === 'model' ? 'model' : 'user',
      parts: [{ text: String(h.text) }],
    });
  }
  contents.push({ role: 'user', parts: [{ text: message }] });

  // ---- Call Gemini
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const body = {
    systemInstruction: { parts: [{ text: systemText }] },
    contents,
    generationConfig: {
      temperature: 0.85,
      maxOutputTokens: 220,
      topP: 0.95,
    },
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT',        threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_HATE_SPEECH',       threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
    ],
  };

  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await r.json();
    if (!r.ok) {
      console.error('Gemini error:', data);
      return jsonResp(r.status, { error: data.error?.message || 'Gemini error', detail: data });
    }
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return jsonResp(200, { reply });
  } catch (e) {
    console.error('Fetch failure:', e);
    return jsonResp(500, { error: String(e) });
  }
};

function jsonResp(statusCode, obj) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
    body: JSON.stringify(obj),
  };
}
