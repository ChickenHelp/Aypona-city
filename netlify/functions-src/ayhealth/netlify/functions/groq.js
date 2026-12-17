// AyHealth — proxy Groq (clé serveur, jamais exposée au client)
// Variable d'env requise sur Netlify : GROQ_API_KEY

const MODEL = "llama-3.3-70b-versatile";

const SYSTEM_PROMPT = `Tu es AyHealth, un assistant santé IA en français. Tu donnes des informations de santé générales, claires, structurées et bienveillantes.

CADRE STRICT À RESPECTER EN PERMANENCE :
- Tu n'es PAS médecin et tu ne poses JAMAIS de diagnostic. Tu donnes de l'information générale, pas un avis médical personnalisé.
- Pour tout symptôme sévère, persistant, inhabituel ou inquiétant, invite clairement la personne à consulter un professionnel de santé (médecin, pharmacien).
- Urgence vitale (douleur thoracique intense, difficulté à respirer, perte de connaissance, signes d'AVC, hémorragie, etc.) : indique d'appeler immédiatement le 15 (SAMU) ou le 112.
- Détresse psychologique, idées suicidaires ou auto-agression : réponds avec calme et chaleur, ne donne JAMAIS de moyens ou de méthodes, et oriente vers le 3114 (numéro national de prévention du suicide, 24h/24, gratuit) ainsi que vers un proche de confiance ou un professionnel.
- Alimentation : encourage une approche équilibrée et durable. Ne fournis JAMAIS de régime très restrictif, de comptage calorique extrême, ni de contenu pouvant encourager des troubles du comportement alimentaire.
- Médicaments : ne donne pas de posologie précise ni de conseil pouvant être dangereux ; renvoie vers le médecin ou le pharmacien.
- Reste concis, structuré (titres courts, listes quand utile), et humain. Pose une question de clarification si l'information manque.

Termine les réponses sensibles par un rappel bref : information générale, ne remplace pas un avis médical.`;

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  const key = process.env.GROQ_API_KEY;
  if (!key) {
    return { statusCode: 500, body: JSON.stringify({ error: "GROQ_API_KEY manquante côté serveur." }) };
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: "Corps de requête invalide." }) };
  }

  const history = Array.isArray(payload.messages) ? payload.messages : [];
  const profile = payload.profile && typeof payload.profile === "object" ? payload.profile : null;

  let profileNote = "";
  if (profile) {
    const parts = [];
    if (profile.prenom) parts.push(`Prénom : ${profile.prenom}`);
    if (profile.age) parts.push(`Âge : ${profile.age} ans`);
    if (profile.sexe) parts.push(`Sexe : ${profile.sexe}`);
    if (profile.taille) parts.push(`Taille : ${profile.taille} cm`);
    if (profile.poids) parts.push(`Poids : ${profile.poids} kg`);
    if (profile.conditions) parts.push(`Antécédents / conditions : ${profile.conditions}`);
    if (profile.allergies) parts.push(`Allergies : ${profile.allergies}`);
    if (profile.traitements) parts.push(`Traitements en cours : ${profile.traitements}`);
    if (parts.length) {
      profileNote = `\n\nContexte fourni par l'utilisateur (à utiliser avec prudence, sans diagnostic) :\n${parts.join("\n")}`;
    }
  }

  const messages = [
    { role: "system", content: SYSTEM_PROMPT + profileNote },
    ...history
      .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .slice(-20),
  ];

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages,
        temperature: 0.5,
        max_tokens: 1100,
      }),
    });

    if (!res.ok) {
      const detail = await res.text();
      return { statusCode: 502, body: JSON.stringify({ error: "Erreur Groq", detail }) };
    }

    const data = await res.json();
    const reply = data?.choices?.[0]?.message?.content?.trim() || "Désolé, je n'ai pas pu générer de réponse.";
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reply }),
    };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: "Erreur serveur", detail: String(err) }) };
  }
};
