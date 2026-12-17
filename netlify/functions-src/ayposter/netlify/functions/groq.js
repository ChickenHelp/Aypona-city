// AyPoster — proxy Groq (llama-3.3-70b-versatile)
// Variable d'environnement requise : GROQ_API_KEY

const SYSTEM = `Tu es un directeur artistique qui rédige le contenu d'affiches promotionnelles.
À partir de la description de l'utilisateur, tu renvoies UNIQUEMENT un objet JSON valide, sans texte autour, sans balises markdown.

Schéma exact :
{
  "eyebrow":   "surtitre court en MAJUSCULES (ex: ROUND 07 // SPA, NEW SINGLE)",
  "title":     "titre principal très court et percutant (1 à 3 mots)",
  "subtitle":  "sous-titre d'une ligne",
  "date":      "date / horaire lisible (ex: 14 JUIN — 21:00)",
  "loc":       "lieu ou plateforme",
  "handle":    "handle réseau (ex: @aypona)",
  "template":  "un seul parmi: moto | hyper | cyber | min",
  "accent":    "couleur hex #rrggbb cohérente avec l'ambiance"
}

Règles de choix du template :
- "moto"  : sport auto, course, motorsport, F1/F3, compétition.
- "hyper" : musique, sortie de titre, hyperpop, fête, énergie pop.
- "cyber" : tech, gaming, esport, terminal, futuriste, événement digital.
- "min"   : sobre, éditorial, exposition, art, élégant.

Garde un ton qui colle à la langue de la demande (français par défaut).`;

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

  try {
    const { prompt } = JSON.parse(event.body || "{}");
    if (!prompt || !prompt.trim())
      return { statusCode: 400, headers, body: JSON.stringify({ error: "prompt manquant" }) };

    const key = process.env.GROQ_API_KEY;
    if (!key)
      return { statusCode: 500, headers, body: JSON.stringify({ error: "GROQ_API_KEY non configurée" }) };

    const resp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        temperature: 0.85,
        max_tokens: 500,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: prompt },
        ],
      }),
    });

    const data = await resp.json();
    if (!resp.ok)
      return { statusCode: resp.status, headers, body: JSON.stringify({ error: data.error?.message || "Erreur Groq" }) };

    const content = data.choices?.[0]?.message?.content || "{}";
    // content est déjà du JSON (json_object) -> on le renvoie tel quel
    return { statusCode: 200, headers, body: content };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: e.message }) };
  }
};
