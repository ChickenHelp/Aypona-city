// AyPress — Proxy Groq (résumé / décryptage IA)
// Variable d'env requise sur Netlify : GROQ_API_KEY

const MODEL = "llama-3.3-70b-versatile";

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "GROQ_API_KEY manquante dans les variables d'environnement Netlify." }),
    };
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: "JSON invalide" }) };
  }

  const { mode = "resume", title = "", text = "", source = "" } = payload;

  const prompts = {
    resume: {
      system:
        "Tu es l'assistant éditorial d'AyPress, un agrégateur de presse française. Tu résumes l'actualité de façon neutre, factuelle et concise. Réponds toujours en français.",
      user: `Résume cet article de presse en 3 puces courtes et factuelles, puis une phrase de contexte.\n\nTitre : ${title}\nSource : ${source}\nContenu : ${text}`,
    },
    decrypter: {
      system:
        "Tu es analyste pour AyPress. Tu décryptes l'actualité : enjeux, contexte, parties prenantes, ce qu'il faut retenir. Reste neutre, factuel, pédagogue. Réponds en français.",
      user: `Décrypte cette actualité : explique les enjeux, le contexte et pourquoi c'est important, en 4 à 6 phrases.\n\nTitre : ${title}\nSource : ${source}\nContenu : ${text}`,
    },
    chat: {
      system:
        "Tu es l'assistant d'AyPress. Tu réponds aux questions sur l'actualité de façon claire, neutre et sourcée quand c'est possible. Réponds en français.",
      user: text,
    },
  };

  const p = prompts[mode] || prompts.resume;

  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.4,
        max_tokens: 700,
        messages: [
          { role: "system", content: p.system },
          { role: "user", content: p.user },
        ],
      }),
    });

    const data = await r.json();
    if (!r.ok) {
      return {
        statusCode: r.status,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: data?.error?.message || "Erreur Groq" }),
      };
    }
    const content = data?.choices?.[0]?.message?.content || "Aucune réponse.";
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ content }),
    };
  } catch (e) {
    return {
      statusCode: 502,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: String(e) }),
    };
  }
};
