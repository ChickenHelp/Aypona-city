// AyFood — liste de courses (Groq)
// Regroupe les ingrédients par rayon, fusionne les doublons, arrondit aux
// quantités achetables, isole les basiques de placard à vérifier.

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "llama-3.3-70b-versatile";

const SYSTEM_PROMPT = `Tu génères une liste de courses à partir d'ingrédients de recette(s). Tu réponds UNIQUEMENT avec un objet JSON valide, sans texte ni backticks.

Schéma :
{
  "rayons": [
    { "rayon": "Fruits & légumes", "items": [ { "nom": "string", "quantite": "string achetable, ex: '500 g', '1 botte', '2 pièces'" } ] }
  ],
  "placard": [ { "nom": "string", "quantite": "string" } ]
}

Règles :
- Tout en français.
- Regroupe par rayon de supermarché : "Fruits & légumes", "Boucherie / Poissonnerie", "Crèmerie & œufs", "Épicerie salée", "Épicerie sucrée", "Boulangerie", "Surgelés", "Boissons", "Autres". N'inclus QUE les rayons qui ont des items.
- Fusionne les doublons (additionne les quantités).
- Arrondis à des quantités réalistes à acheter en magasin.
- Mets dans "placard" les basiques qu'on a souvent déjà (sel, poivre, huile, eau, épices courantes) pour qu'on les vérifie sans les racheter systématiquement.`;

exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ error: "Méthode non autorisée" }) };

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return { statusCode: 500, headers, body: JSON.stringify({ error: "GROQ_API_KEY manquante." }) };

  let payload;
  try { payload = JSON.parse(event.body || "{}"); }
  catch { return { statusCode: 400, headers, body: JSON.stringify({ error: "Corps invalide" }) }; }

  const { ingredients = [], portions = 4, titre = "" } = payload;
  if (!Array.isArray(ingredients) || !ingredients.length)
    return { statusCode: 400, headers, body: JSON.stringify({ error: "Aucun ingrédient" }) };

  const liste = ingredients.map((i) => `- ${i.quantite || ""} ${i.nom || ""}`.trim()).join("\n");
  const userPrompt = `Recette : ${titre || "sans titre"} (pour ${portions} portion(s)).
Ingrédients :
${liste}

Génère la liste de courses correspondante.`;

  try {
    const groqRes = await fetch(GROQ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.3,
        max_tokens: 1500,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!groqRes.ok) {
      const detail = await groqRes.text();
      return { statusCode: 502, headers, body: JSON.stringify({ error: "Erreur Groq", detail: detail.slice(0, 400) }) };
    }

    const data = await groqRes.json();
    const raw = data?.choices?.[0]?.message?.content || "{}";
    let list;
    try { list = JSON.parse(raw); }
    catch { const m = raw.match(/\{[\s\S]*\}/); list = m ? JSON.parse(m[0]) : null; }

    if (!list || !Array.isArray(list.rayons))
      return { statusCode: 502, headers, body: JSON.stringify({ error: "Réponse IA inexploitable" }) };

    return { statusCode: 200, headers, body: JSON.stringify(list) };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Erreur serveur", detail: String(err).slice(0, 300) }) };
  }
};
