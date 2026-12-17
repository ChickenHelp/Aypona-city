// netlify/functions/summarize.js
// Proxy Groq — résumé IA. Clé stockée dans la variable d'env GROQ_API_KEY.

const MODEL = "llama-3.3-70b-versatile";
const MAX_CHARS = 24000; // garde-fou contexte

const FORMATS = {
  paragraphe: "Rédige le résumé sous forme d'un ou plusieurs paragraphes fluides et cohérents.",
  points: "Rédige le résumé sous forme de points clés (puces avec « • »), un par idée essentielle.",
  tldr: "Rédige un TL;DR ultra-condensé : 1 à 2 phrases maximum qui capturent l'essentiel.",
  plan: "Rédige le résumé sous forme de plan structuré avec des titres de sections et des sous-points.",
};

const LONGUEURS = {
  court: "Sois très concis : environ 15% de la longueur d'origine.",
  moyen: "Longueur équilibrée : environ 30% de la longueur d'origine.",
  long: "Résumé détaillé qui conserve les nuances : environ 50% de la longueur d'origine.",
};

const TONS = {
  neutre: "Adopte un ton neutre et factuel.",
  simple: "Vulgarise : explique simplement, comme à quelqu'un qui découvre le sujet.",
  academique: "Adopte un ton académique, précis et rigoureux.",
};

const LANGUES = {
  fr: "Rédige le résumé en français.",
  en: "Write the summary in English.",
  es: "Redacta el resumen en español.",
  auto: "Rédige le résumé dans la même langue que le texte source.",
};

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

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey)
    return { statusCode: 500, headers, body: JSON.stringify({ error: "GROQ_API_KEY manquante côté serveur" }) };

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return { statusCode: 400, headers, body: JSON.stringify({ error: "JSON invalide" }) };
  }

  let { text, format = "paragraphe", longueur = "moyen", ton = "neutre", langue = "fr" } = payload;

  if (!text || !text.trim())
    return { statusCode: 400, headers, body: JSON.stringify({ error: "Aucun texte fourni" }) };

  let truncated = false;
  if (text.length > MAX_CHARS) {
    text = text.slice(0, MAX_CHARS);
    truncated = true;
  }

  const sys =
    "Tu es AySummary, un assistant de synthèse expert. Tu produis des résumés clairs, fidèles et bien structurés. " +
    "Tu ne rajoutes aucune information absente du texte source. Tu ne fais aucune introduction du type « Voici le résumé », " +
    "tu donnes directement le contenu. " +
    [FORMATS[format] || FORMATS.paragraphe,
     LONGUEURS[longueur] || LONGUEURS.moyen,
     TONS[ton] || TONS.neutre,
     LANGUES[langue] || LANGUES.fr].join(" ");

  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.3,
        max_tokens: 2048,
        messages: [
          { role: "system", content: sys },
          { role: "user", content: `Texte à résumer :\n\n"""\n${text}\n"""` },
        ],
      }),
    });

    if (!r.ok) {
      const detail = await r.text();
      return { statusCode: r.status, headers, body: JSON.stringify({ error: "Erreur Groq", detail }) };
    }

    const data = await r.json();
    const summary = data.choices?.[0]?.message?.content?.trim() || "";
    return { statusCode: 200, headers, body: JSON.stringify({ summary, truncated, model: MODEL }) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Erreur serveur", detail: String(e) }) };
  }
};
