// AyDIY — Proxy Groq (llama-3.3-70b-versatile)
exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: cors(), body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: cors(), body: 'Method Not Allowed' };
  }

  try {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return resp(500, { error: 'GROQ_API_KEY manquante côté Netlify (Site settings → Environment variables).' });
    }

    const { messages, temperature = 0.7, json = false, max_tokens = 2048 } = JSON.parse(event.body || '{}');
    if (!Array.isArray(messages) || !messages.length) {
      return resp(400, { error: 'messages[] requis' });
    }

    const payload = {
      model: 'llama-3.3-70b-versatile',
      messages,
      temperature,
      max_tokens,
    };
    if (json) payload.response_format = { type: 'json_object' };

    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await r.json();
    if (!r.ok) {
      return resp(r.status, { error: data?.error?.message || 'Erreur Groq' });
    }

    return resp(200, { content: data?.choices?.[0]?.message?.content || '' });
  } catch (e) {
    return resp(500, { error: e.message || 'Erreur interne' });
  }
};

function cors() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}
function resp(statusCode, obj) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', ...cors() },
    body: JSON.stringify(obj),
  };
}
