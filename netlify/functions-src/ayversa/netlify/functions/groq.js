// Versa — proxy Groq (clé API protégée côté serveur)
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST')
    return { statusCode: 405, body: JSON.stringify({ error: 'Méthode non autorisée' }) };

  const key = process.env.GROQ_API_KEY;
  if (!key)
    return { statusCode: 500, body: JSON.stringify({ error: 'GROQ_API_KEY non définie sur Netlify' }) };

  try {
    const { messages, json, temperature } = JSON.parse(event.body || '{}');
    if (!Array.isArray(messages) || !messages.length)
      return { statusCode: 400, body: JSON.stringify({ error: 'messages manquant' }) };

    const body = {
      model: 'llama-3.3-70b-versatile',
      messages,
      temperature: typeof temperature === 'number' ? temperature : 0.4,
      max_tokens: 1500,
    };
    if (json) body.response_format = { type: 'json_object' };

    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    });
    const data = await r.json();
    if (!r.ok)
      return { statusCode: r.status, body: JSON.stringify({ error: data.error?.message || 'Erreur Groq' }) };

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: data.choices?.[0]?.message?.content || '' }),
    };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
