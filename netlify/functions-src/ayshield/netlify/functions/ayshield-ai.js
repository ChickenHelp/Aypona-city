// AyShield · analyse IA de l'empreinte navigateur via Groq
// Variable d'environnement requise : GROQ_API_KEY

exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };

  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST')
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Méthode non autorisée' }) };

  const key = process.env.GROQ_API_KEY;
  if (!key)
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'GROQ_API_KEY manquante' }) };

  let summary = {};
  try {
    summary = JSON.parse(event.body || '{}').summary || {};
  } catch (_) {}

  const system = `Tu es l'analyste de confidentialité d'AyShield. Tu reçois un résumé anonymisé de l'empreinte numérique d'un utilisateur. Réponds en français, ton direct et concret, sans jargon inutile, sans alarmisme excessif. Structure ta réponse ainsi, en environ 130-180 mots :
1. Une phrase de verdict clair sur le niveau d'exposition.
2. Une section **Ce qui te trahit** : 2-3 points précis tirés des données (cite les vrais éléments exposés).
3. Une section **À faire maintenant** : 3 actions concrètes, classées par impact, adaptées à SON navigateur et SA configuration.
Utilise **gras** pour les titres de section. Pas de cookies, pas de blabla générique : parle de SES données.`;

  const user = `Résumé de l'empreinte (score /100, plus c'est haut mieux c'est) :\n${JSON.stringify(summary, null, 2)}`;

  try {
    const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        temperature: 0.6,
        max_tokens: 700,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });

    if (!resp.ok) {
      const t = await resp.text();
      return { statusCode: 502, headers, body: JSON.stringify({ error: 'Groq', detail: t.slice(0, 300) }) };
    }

    const data = await resp.json();
    const text = data?.choices?.[0]?.message?.content || '';
    return { statusCode: 200, headers, body: JSON.stringify({ text }) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: String(e) }) };
  }
};
