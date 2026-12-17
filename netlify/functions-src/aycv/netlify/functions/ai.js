// AyCV — proxy Groq (llama-3.3-70b-versatile)
const MODEL = "llama-3.3-70b-versatile";

exports.handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers, body: "" };
  if (event.httpMethod !== "POST")
    return { statusCode: 405, headers, body: JSON.stringify({ error: "Méthode non autorisée" }) };

  const key = process.env.GROQ_API_KEY;
  if (!key)
    return { statusCode: 500, headers, body: JSON.stringify({ error: "GROQ_API_KEY manquante" }) };

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return { statusCode: 400, headers, body: JSON.stringify({ error: "JSON invalide" }) };
  }

  const { system, prompt, json = false, temperature = 0.6, max_tokens = 2048 } = payload;
  if (!prompt)
    return { statusCode: 400, headers, body: JSON.stringify({ error: "prompt requis" }) };

  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: prompt });

  const body = {
    model: MODEL,
    messages,
    temperature,
    max_tokens,
    ...(json ? { response_format: { type: "json_object" } } : {}),
  };

  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    });
    const data = await r.json();
    if (!r.ok)
      return {
        statusCode: r.status,
        headers,
        body: JSON.stringify({ error: data?.error?.message || "Erreur Groq" }),
      };
    const content = data?.choices?.[0]?.message?.content ?? "";
    return { statusCode: 200, headers, body: JSON.stringify({ content }) };
  } catch (e) {
    return { statusCode: 502, headers, body: JSON.stringify({ error: String(e) }) };
  }
};
