// AyFood — Netlify Function
// Proxy Groq (llama-3.3-70b-versatile). La clé GROQ_API_KEY reste côté serveur.
// Config Netlify : Site settings > Environment variables > GROQ_API_KEY

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "llama-3.3-70b-versatile";

const SYSTEM_PROMPT = `Tu es le chef IA d'AyFood, un générateur de recettes. Tu réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, sans backticks markdown.

Schéma EXACT à respecter :
{
  "titre": "string — nom de la recette, appétissant",
  "description": "string — 1 à 2 phrases qui donnent envie",
  "portions": number,
  "temps_preparation": "string ex: '15 min'",
  "temps_cuisson": "string ex: '30 min' ou 'Aucune'",
  "difficulte": "Facile" | "Moyen" | "Difficile",
  "calories_estimees": "string ex: '~450 kcal / portion'",
  "ingredients": [ { "nom": "string", "quantite": "string ex: '200 g' ou '2 c. à soupe'" } ],
  "etapes": [ "string — étape claire et concrète" ],
  "astuces": [ "string — conseil de chef, optionnel" ]
}

Règles : tout en français. Quantités précises et réalistes pour le nombre de portions demandé. 4 à 12 étapes. Respecte STRICTEMENT les contraintes de régime alimentaire fournies (un régime vegan ne contient aucun produit animal, etc.). Si l'utilisateur fournit des ingrédients, base la recette dessus en autorisant quelques basiques de placard (sel, poivre, huile, eau). Reste cohérent avec la contrainte de temps.`;

exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers, body: "" };
  }
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers, body: JSON.stringify({ error: "Méthode non autorisée" }) };
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: "GROQ_API_KEY manquante. Ajoute-la dans Netlify > Site settings > Environment variables.",
      }),
    };
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return { statusCode: 400, headers, body: JSON.stringify({ error: "Corps de requête invalide" }) };
  }

  const {
    ingredients = "",
    envie = "",
    regimes = [],
    portions = 4,
    temps = "Peu importe",
    surprise = false,
  } = payload;

  const userPrompt = surprise
    ? `Surprends-moi : invente une recette originale et savoureuse pour ${portions} portion(s).
Régime(s) à respecter : ${regimes.length ? regimes.join(", ") : "aucun"}.
Contrainte de temps : ${temps}.`
    : `Génère une recette pour ${portions} portion(s).
${ingredients ? `Ingrédients disponibles : ${ingredients}.` : ""}
${envie ? `Envie / type de plat : ${envie}.` : ""}
Régime(s) à respecter : ${regimes.length ? regimes.join(", ") : "aucun"}.
Contrainte de temps : ${temps}.`;

  try {
    const groqRes = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: surprise ? 1.0 : 0.7,
        max_tokens: 2048,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!groqRes.ok) {
      const detail = await groqRes.text();
      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({ error: "Erreur Groq", detail: detail.slice(0, 500) }),
      };
    }

    const data = await groqRes.json();
    const raw = data?.choices?.[0]?.message?.content || "{}";

    let recipe;
    try {
      recipe = JSON.parse(raw);
    } catch {
      // filet de sécurité : on extrait le premier bloc {...}
      const match = raw.match(/\{[\s\S]*\}/);
      recipe = match ? JSON.parse(match[0]) : null;
    }

    if (!recipe || !recipe.titre) {
      return { statusCode: 502, headers, body: JSON.stringify({ error: "Réponse IA inexploitable" }) };
    }

    return { statusCode: 200, headers, body: JSON.stringify(recipe) };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: "Erreur serveur", detail: String(err).slice(0, 300) }),
    };
  }
};
