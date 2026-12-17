// Proxy sécurisé vers Groq — la clé reste côté serveur (variable d'env Netlify).
exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "GROQ_API_KEY non définie dans les variables d'environnement Netlify." }),
    };
  }
  try {
    const { system, messages, json, max_tokens } = JSON.parse(event.body || "{}");
    const body = {
      model: "llama-3.3-70b-versatile",
      max_tokens: max_tokens || 2048,
      temperature: 0.7,
      messages: [
        ...(system ? [{ role: "system", content: system }] : []),
        ...(messages || []),
      ],
    };
    if (json) body.response_format = { type: "json_object" };

    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(body),
    });
    const data = await r.json();
    if (!r.ok) {
      return { statusCode: r.status, body: JSON.stringify({ error: data?.error?.message || "Erreur Groq" }) };
    }
    const text = data?.choices?.[0]?.message?.content ?? "";
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: String(e) }) };
  }
};
