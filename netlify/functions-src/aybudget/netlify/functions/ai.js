// AyBudget — proxy IA Groq (llama-3.3-70b-versatile)
// Variable d'environnement requise sur Netlify : GROQ_API_KEY

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: cors(), body: "" };
  }
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers: cors(), body: JSON.stringify({ error: "Method Not Allowed" }) };
  }

  if (!process.env.GROQ_API_KEY) {
    return { statusCode: 500, headers: cors(), body: JSON.stringify({ error: "GROQ_API_KEY manquante" }) };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const {
      messages = [],
      temperature = 0.6,
      max_tokens = 1024,
      response_format = null,
    } = body;

    const payload = {
      model: "llama-3.3-70b-versatile",
      messages,
      temperature,
      max_tokens,
    };
    if (response_format) payload.response_format = response_format;

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    return { statusCode: res.status, headers: cors(), body: JSON.stringify(data) };
  } catch (e) {
    return { statusCode: 500, headers: cors(), body: JSON.stringify({ error: e.message }) };
  }
};

function cors() {
  return {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}
