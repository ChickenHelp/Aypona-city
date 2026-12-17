// netlify/functions/ai.js
// Analyse / pronostic IA d'un match via Groq (llama-3.3-70b-versatile).

const GROQ_KEY = process.env.GROQ_API_KEY;
const MODEL = "llama-3.3-70b-versatile";

const json = (status, body) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "POST requis" });
  if (!GROQ_KEY) return json(500, { error: "GROQ_API_KEY manquante" });

  try {
    const { match, mode } = JSON.parse(event.body || "{}");
    if (!match) return json(400, { error: "match requis" });

    const ctx = `Ligue : ${match.league}
Affiche : ${match.home} vs ${match.away}
Statut : ${match.status === "direct" ? "EN DIRECT" : match.status === "fini" ? "Terminé" : "À venir"}
Score : ${match.hs != null && match.as != null ? `${match.hs} - ${match.as}` : "n/a"}
Date : ${match.date} ${match.time || ""}
Stade : ${match.venue || "n/c"}`;

    const prompts = {
      pronostic: `Tu es analyste sportif. Donne un PRONOSTIC concis pour ce match à venir : forces en présence, scénario probable, score pronostiqué, et un pari "valeur". Reste réaliste et nuancé.`,
      analyse: `Tu es consultant sportif. Fais une ANALYSE tactique du match (clés du match, joueurs à suivre, points faibles/forts présumés des deux équipes).`,
      direct: `Tu es commentateur. Le match est EN DIRECT (${match.hs ?? "?"}-${match.as ?? "?"}). Donne une lecture LIVE de la rencontre : dynamique probable au score, ce qu'il faut surveiller, comment le match peut basculer.`,
      debrief: `Tu es analyste d'après-match. DÉBRIEF du résultat (${match.hs ?? "?"}-${match.as ?? "?"}) : ce qui a fait la différence, performance des deux équipes, enseignements.`,
    };

    const sys = `${prompts[mode] || prompts.analyse}
Réponds en FRANÇAIS, ton expert mais vivant. Structure en 3-4 puces courtes + une phrase de conclusion. Pas de markdown lourd, pas de titres. Maximum 160 mots.`;

    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${GROQ_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.7,
        max_tokens: 420,
        messages: [
          { role: "system", content: sys },
          { role: "user", content: ctx },
        ],
      }),
    });

    if (!r.ok) {
      const t = await r.text();
      return json(502, { error: `groq ${r.status}`, detail: t.slice(0, 200) });
    }
    const data = await r.json();
    const text = data.choices?.[0]?.message?.content?.trim() || "Pas de réponse.";
    return json(200, { text });
  } catch (e) {
    return json(500, { error: e.message });
  }
};
