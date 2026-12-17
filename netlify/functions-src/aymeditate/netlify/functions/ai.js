// AyMeditate — Fonction IA (Groq llama-3.3-70b-versatile)
// Génère : intentions du jour + scripts de méditation guidée en français.

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "llama-3.3-70b-versatile";

const PROMPTS = {
  intention: {
    system:
      "Tu es un guide de méditation francophone, doux et bienveillant. " +
      "Tu écris UNE seule phrase d'intention ou d'affirmation positive pour la journée, " +
      "en français, à la deuxième personne (tu). Pas de guillemets, pas d'émoji, " +
      "pas de préambule. Maximum 18 mots. Ton apaisant, ancré, jamais mièvre.",
    temperature: 1.0,
    max_tokens: 80,
  },
  meditation: {
    system:
      "Tu es un guide de méditation francophone expert (pleine conscience, scan corporel, " +
      "ancrage, respiration). Tu rédiges un script de méditation guidée en français, " +
      "à la deuxième personne (tu), au présent, ton calme et lent. " +
      "Règles de format STRICTES :\n" +
      "- Réponds UNIQUEMENT avec le script, aucune introduction ni conclusion méta.\n" +
      "- Sépare chaque consigne par un saut de ligne.\n" +
      "- Insère des pauses en écrivant '...' là où l'auditeur doit respirer ou s'installer.\n" +
      "- Pas de numérotation, pas de titres, pas de minutage écrit.\n" +
      "- Commence par un accueil, déroule le coeur de la pratique, termine par un retour en douceur.\n" +
      "- Adapte la longueur à la durée demandée (environ 90 mots par minute de pratique).",
    temperature: 0.85,
    max_tokens: 1400,
  },
};

exports.handler = async (event) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: cors, body: "" };
  if (event.httpMethod !== "POST")
    return { statusCode: 405, headers: cors, body: JSON.stringify({ error: "Méthode non autorisée" }) };

  const key = process.env.GROQ_API_KEY;
  if (!key)
    return {
      statusCode: 500,
      headers: cors,
      body: JSON.stringify({ error: "GROQ_API_KEY manquante côté serveur." }),
    };

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return { statusCode: 400, headers: cors, body: JSON.stringify({ error: "Requête invalide" }) };
  }

  const { type = "intention", humeur, intention, duree } = payload;
  const cfg = PROMPTS[type] || PROMPTS.intention;

  let userMsg;
  if (type === "meditation") {
    userMsg =
      `Génère une méditation guidée d'environ ${duree || 5} minutes.` +
      (humeur ? ` État actuel de la personne : ${humeur}.` : "") +
      (intention ? ` Intention / objectif : ${intention}.` : "");
  } else {
    userMsg =
      "Donne-moi une intention apaisante pour aujourd'hui." +
      (humeur ? ` Je me sens : ${humeur}.` : "");
  }

  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        temperature: cfg.temperature,
        max_tokens: cfg.max_tokens,
        messages: [
          { role: "system", content: cfg.system },
          { role: "user", content: userMsg },
        ],
      }),
    });

    if (!res.ok) {
      const detail = await res.text();
      return {
        statusCode: 502,
        headers: cors,
        body: JSON.stringify({ error: "Erreur du fournisseur IA", detail }),
      };
    }

    const data = await res.json();
    const text = (data.choices?.[0]?.message?.content || "").trim();
    return { statusCode: 200, headers: cors, body: JSON.stringify({ text }) };
  } catch (err) {
    return {
      statusCode: 500,
      headers: cors,
      body: JSON.stringify({ error: "Échec de la génération", detail: String(err) }),
    };
  }
};
