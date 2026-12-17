// netlify/functions/enhance.js
// Proxy Groq (llama-3.3-70b-versatile) — transforme un prompt FR en prompt image EN détaillé.
// Variable d'environnement requise sur Netlify : GROQ_API_KEY

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Méthode non autorisée" }) };
  }

  const key = process.env.GROQ_API_KEY;
  if (!key) {
    return { statusCode: 500, body: JSON.stringify({ error: "GROQ_API_KEY manquante" }) };
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: "Corps invalide" }) };
  }

  const prompt = (body.prompt || "").toString().slice(0, 1200).trim();
  const style = (body.style || "").toString().slice(0, 80).trim();
  if (!prompt) {
    return { statusCode: 400, body: JSON.stringify({ error: "Prompt requis" }) };
  }

  const system =
    "Tu es un expert en prompt engineering pour la génération d'images IA (type Flux/Stable Diffusion). " +
    "On te donne une description en français. Tu renvoies UNIQUEMENT un prompt en ANGLAIS, riche et visuel, " +
    "sur une seule ligne, sans guillemets ni préfixe. " +
    "Ajoute des détails de composition, lumière, ambiance, lentille, qualité (highly detailed, 8k, cinematic lighting, etc.) " +
    "tout en respectant fidèlement l'intention. Ne pose aucune question, n'explique rien.";

  const user = style
    ? `Style souhaité : ${style}. Description : ${prompt}`
    : `Description : ${prompt}`;

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        temperature: 0.85,
        max_tokens: 320,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });

    if (!res.ok) {
      const t = await res.text();
      return { statusCode: 502, body: JSON.stringify({ error: "Groq: " + t.slice(0, 200) }) };
    }

    const data = await res.json();
    let enhanced = (data.choices?.[0]?.message?.content || "").trim();
    // Nettoyage défensif
    enhanced = enhanced.replace(/^["'`]+|["'`]+$/g, "").replace(/\s+/g, " ").trim();
    if (!enhanced) enhanced = prompt;

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enhanced }),
    };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
