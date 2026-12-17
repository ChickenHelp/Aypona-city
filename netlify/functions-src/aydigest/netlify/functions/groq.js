// AyDigest — Proxy Groq (clé jamais exposée côté client)
// Env requise : GROQ_API_KEY
// Endpoint : POST /.netlify/functions/groq

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: cors(), body: "" };
  }
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers: cors(), body: JSON.stringify({ error: "Method Not Allowed" }) };
  }
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    return { statusCode: 500, headers: cors(), body: JSON.stringify({ error: "GROQ_API_KEY manquante côté Netlify." }) };
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return { statusCode: 400, headers: cors(), body: JSON.stringify({ error: "JSON invalide" }) };
  }

  const body = {
    model: payload.model || "llama-3.3-70b-versatile",
    messages: payload.messages || [],
    temperature: payload.temperature ?? 0.6,
    max_tokens: payload.max_tokens ?? 1800,
    top_p: payload.top_p ?? 0.9,
  };
  if (payload.response_format) body.response_format = payload.response_format;

  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 28000);
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    clearTimeout(t);
    const data = await res.json();
    if (!res.ok) {
      return { statusCode: res.status, headers: cors(), body: JSON.stringify({ error: data?.error?.message || "Erreur Groq" }) };
    }
    const content = data?.choices?.[0]?.message?.content || "";
    return {
      statusCode: 200,
      headers: { ...cors(), "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ content }),
    };
  } catch (e) {
    return { statusCode: 504, headers: cors(), body: JSON.stringify({ error: "Délai dépassé ou réseau indisponible." }) };
  }
};

function cors() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}
