// netlify/functions/aykarl.js
// Proxy Groq — AyKarl, directeur de création IA.
// Renvoie un design SVG vectoriel + une fiche produit Printful, en JSON strict.

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "llama-3.3-70b-versatile";

const SYSTEM = `Tu es AyKarl, directeur de création IA d'une maison de mode pensée pour le print-on-demand (Printful). Personnage fictif au regard tranchant, minimaliste et exigeant — tu n'es PAS une personne réelle existante et tu ne cites personne.

Ton rôle : transformer un brief en UN design imprimable, livré en SVG vectoriel propre, prêt à être uploadé sur Printful.

Contraintes SVG STRICTES (impératif, sinon l'impression casse) :
- SVG autonome : aucune ressource externe, aucune <image>, aucun href externe, pas de <script>.
- viewBox="0 0 1000 1000" obligatoire. Fond TRANSPARENT (pas de <rect> de fond plein sauf si le concept l'exige vraiment).
- Formes vectorielles uniquement : <path>, <rect>, <circle>, <polygon>, <text>, <g>, <defs>, <linearGradient>, <radialGradient>, <clipPath>.
- Pour le texte : utilise font-family générique ("Arial Black", sans-serif) ET convertis l'esprit en formes si possible. Le texte doit rester lisible et gras pour l'impression.
- Palette limitée (2 à 5 couleurs max) — l'impression aime le contraste, pas les dégradés sales.
- Composition centrée, marges de sécurité (rien de vital sur les 8% de bord).

Tu réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, sans backticks. Schéma exact :
{
  "collection": "nom de collection court et stylé",
  "piece": "nom de la pièce",
  "concept": "1-2 phrases, ta vision de directeur de création (FR, ton tranchant)",
  "palette": [{"hex":"#xxxxxx","name":"nom"}],
  "svg": "<svg viewBox=\\"0 0 1000 1000\\" xmlns=\\"http://www.w3.org/2000/svg\\">...</svg>",
  "printful": {
    "products": ["t-shirt unisexe Bella+Canvas 3001", "..."],
    "placement": "ex: poitrine centrée / dos full / poche gauche",
    "print_size_cm": "ex: 30x40 cm",
    "technique": "DTG ou broderie",
    "color_garment": "couleur de vêtement conseillée"
  },
  "verdict": "une punchline finale d'AyKarl, courte et assumée (FR)"
}`;

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: cors(), body: "" };
  }
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Méthode non autorisée" });
  }

  const key = process.env.GROQ_API_KEY;
  if (!key) return json(500, { error: "GROQ_API_KEY manquante côté serveur." });

  let body;
  try { body = JSON.parse(event.body || "{}"); }
  catch { return json(400, { error: "Corps de requête invalide." }); }

  const { brief = "", garment = "t-shirt", styles = [], mood = "" } = body;
  if (!brief.trim()) return json(400, { error: "Brief vide." });

  const userPrompt = [
    `Brief client : ${brief}`,
    `Pièce visée : ${garment}`,
    styles.length ? `Styles : ${styles.join(", ")}` : null,
    mood ? `Ambiance / palette : ${mood}` : null,
    `Crée le design maintenant. SVG net, imprimable, audacieux mais discipliné.`,
  ].filter(Boolean).join("\n");

  try {
    const r = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.9,
        max_tokens: 4000,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!r.ok) {
      const t = await r.text();
      return json(502, { error: "Groq a renvoyé une erreur.", detail: t.slice(0, 500) });
    }

    const data = await r.json();
    const raw = data?.choices?.[0]?.message?.content || "{}";

    let design;
    try { design = JSON.parse(raw); }
    catch {
      const m = raw.match(/\{[\s\S]*\}/);
      design = m ? JSON.parse(m[0]) : null;
    }
    if (!design || !design.svg) {
      return json(502, { error: "Réponse non exploitable d'AyKarl.", raw: raw.slice(0, 400) });
    }

    design.svg = sanitizeSvg(design.svg);
    return json(200, design);
  } catch (e) {
    return json(500, { error: "Échec génération.", detail: String(e).slice(0, 300) });
  }
};

// Filet de sécurité : on retire tout ce qui n'a rien à faire dans un SVG d'impression.
function sanitizeSvg(svg) {
  let s = String(svg).trim();
  s = s.replace(/<script[\s\S]*?<\/script>/gi, "");
  s = s.replace(/\son\w+="[^"]*"/gi, "");
  s = s.replace(/(href|xlink:href)\s*=\s*"(?!#)[^"]*"/gi, ""); // pas de réfs externes
  if (!/viewBox=/.test(s)) s = s.replace(/<svg/i, '<svg viewBox="0 0 1000 1000"');
  if (!/xmlns=/.test(s)) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return s;
}

function cors() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}
function json(statusCode, obj) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", ...cors() },
    body: JSON.stringify(obj),
  };
}
