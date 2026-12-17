// Netlify Function — proxy sécurisé vers l'API Groq
// La clé reste côté serveur (variable d'environnement GROQ_API_KEY),
// jamais exposée dans le navigateur. Règle aussi tout souci de CORS.

exports.handler = async (event) => {
  // Pré-vol CORS (par sécurité, même si l'appel est same-origin sur Netlify)
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
      body: "",
    };
  }

  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method Not Allowed" }) };
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: "GROQ_API_KEY manquante. Ajoute-la dans Netlify → Site settings → Environment variables, puis redéploie.",
      }),
    };
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: "Corps JSON invalide." }) };
  }

  // On ne laisse passer que les champs attendus (garde-fou simple)
  const body = {
    model: payload.model || "llama-3.3-70b-versatile",
    messages: Array.isArray(payload.messages) ? payload.messages : [],
    temperature: typeof payload.temperature === "number" ? payload.temperature : 0.7,
    max_tokens: typeof payload.max_tokens === "number" ? payload.max_tokens : 1400,
  };
  if (payload.response_format) body.response_format = payload.response_format;

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + apiKey,
      },
      body: JSON.stringify(body),
    });

    const text = await res.text();
    return {
      statusCode: res.status,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
      body: text,
    };
  } catch (e) {
    return {
      statusCode: 502,
      body: JSON.stringify({ error: "Erreur d'appel à Groq : " + (e && e.message) }),
    };
  }
};
