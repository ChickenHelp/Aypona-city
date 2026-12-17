// AyRappel — Proxy Groq (llama-3.3-70b-versatile)
// Deux modes : "parse" (langage naturel -> rappel structuré) et "assist" (coach productivité)

const MODEL = "llama-3.3-70b-versatile";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: CORS, body: "" };
  }
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers: CORS, body: JSON.stringify({ error: "Méthode non autorisée" }) };
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return { statusCode: 500, headers: CORS, body: JSON.stringify({ error: "GROQ_API_KEY manquante" }) };
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return { statusCode: 400, headers: CORS, body: JSON.stringify({ error: "JSON invalide" }) };
  }

  const { mode = "parse", input = "", now, rappels = [] } = payload;

  let messages;
  let temperature = 0.3;
  let jsonMode = false;

  if (mode === "parse") {
    jsonMode = true;
    temperature = 0.1;
    messages = [
      {
        role: "system",
        content:
          `Tu es le moteur d'analyse de AyRappel, une app de rappels en français.\n` +
          `Date et heure actuelles (ISO, fuseau local de l'utilisateur) : ${now}.\n` +
          `Analyse la phrase de l'utilisateur et renvoie UNIQUEMENT un objet JSON, sans texte ni balises Markdown.\n` +
          `Schéma exact :\n` +
          `{\n` +
          `  "titre": string,            // formulation courte et claire du rappel\n` +
          `  "date": string|null,        // date au format YYYY-MM-DD, ou null si non précisée\n` +
          `  "heure": string|null,       // heure au format HH:MM (24h), ou null\n` +
          `  "categorie": string,        // une parmi: Travail, Perso, Santé, Courses, Finances, Famille, Autre\n` +
          `  "priorite": string,         // une parmi: basse, normale, haute\n` +
          `  "recurrence": string|null   // une parmi: quotidien, hebdomadaire, mensuel, ou null\n` +
          `}\n` +
          `Règles : interprète les dates relatives ("demain", "lundi prochain", "dans 3 jours", "ce soir"=18:00, "midi"=12:00) par rapport à la date actuelle. ` +
          `Si aucune heure mais "matin"=09:00, "après-midi"=14:00, "soir"=19:00. Sinon laisse heure à null. ` +
          `Choisis la catégorie la plus probable. Priorité "haute" si urgence évidente (rendez-vous médical, échéance, "urgent", "important").`,
      },
      { role: "user", content: input },
    ];
  } else if (mode === "assist") {
    temperature = 0.6;
    const liste = rappels
      .map((r) => `- ${r.titre} | ${r.date || "sans date"}${r.heure ? " " + r.heure : ""} | ${r.categorie} | priorité ${r.priorite}${r.fait ? " | TERMINÉ" : ""}`)
      .join("\n") || "(aucun rappel actif)";
    messages = [
      {
        role: "system",
        content:
          `Tu es l'assistant productivité de AyRappel. Tu réponds en français, ton chaleureux, concis et actionnable. ` +
          `Date actuelle : ${now}. Voici les rappels de l'utilisateur :\n${liste}\n\n` +
          `Aide-le à organiser sa journée : priorise, regroupe les tâches similaires, suggère un ordre logique, ` +
          `signale les échéances proches. Reste bref (5 phrases max sauf demande contraire). ` +
          `Pas de listes interminables, va à l'essentiel. N'invente pas de rappels qui n'existent pas.`,
      },
      { role: "user", content: input || "Fais-moi un briefing rapide de ma journée et dis-moi par quoi commencer." },
    ];
  } else {
    return { statusCode: 400, headers: CORS, body: JSON.stringify({ error: "Mode inconnu" }) };
  }

  try {
    const body = {
      model: MODEL,
      messages,
      temperature,
      max_tokens: 1024,
    };
    if (jsonMode) body.response_format = { type: "json_object" };

    const resp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const txt = await resp.text();
      return { statusCode: 502, headers: CORS, body: JSON.stringify({ error: "Erreur Groq", detail: txt }) };
    }

    const data = await resp.json();
    const content = data?.choices?.[0]?.message?.content ?? "";

    if (mode === "parse") {
      let parsed;
      try {
        parsed = JSON.parse(content);
      } catch {
        const m = content.match(/\{[\s\S]*\}/);
        parsed = m ? JSON.parse(m[0]) : null;
      }
      if (!parsed) {
        return { statusCode: 502, headers: CORS, body: JSON.stringify({ error: "Analyse impossible" }) };
      }
      return { statusCode: 200, headers: CORS, body: JSON.stringify({ rappel: parsed }) };
    }

    return { statusCode: 200, headers: CORS, body: JSON.stringify({ reponse: content.trim() }) };
  } catch (err) {
    return { statusCode: 500, headers: CORS, body: JSON.stringify({ error: "Exception", detail: String(err) }) };
  }
};
