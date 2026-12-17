// AyLaw — proxy Groq (Netlify Function)
// Variable d'environnement requise : GROQ_API_KEY

const DOMAINES = {
  travail: "droit du travail (contrats, licenciement, salaire, congés, harcèlement, rupture conventionnelle, prud'hommes)",
  logement: "droit du logement (bail, loyer, dépôt de garantie, congé, expulsion, travaux, relations propriétaire/locataire)",
  conso: "droit de la consommation (achats, garanties légales, rétractation, litiges commerçants, démarchage, arnaques)",
  famille: "droit de la famille (mariage, PACS, divorce, autorité parentale, pension alimentaire, succession, donation)",
  numerique: "droit du numérique et RGPD (données personnelles, vie privée, droit à l'oubli, cookies, e-réputation, cyberharcèlement)",
  penal: "droit pénal et droits fondamentaux (infractions, dépôt de plainte, garde à vue, droits de la défense, victimes)",
  admin: "droit administratif (démarches, services publics, recours administratifs, contentieux avec l'administration, CAF, impôts)",
  argent: "droit bancaire et endettement (crédit, surendettement, découvert, banque, commission de surendettement, saisies)",
  sante: "droit de la santé (droits des patients, secret médical, arrêt maladie, accident du travail, accès au dossier médical)",
  etrangers: "droit des étrangers (titre de séjour, visa, naturalisation, regroupement familial, OQTF, demande d'asile)"
};

function buildSystemPrompt(domaine) {
  const focus = DOMAINES[domaine]
    ? `\n\nL'utilisateur consulte la rubrique « ${domaine} ». Concentre-toi sur le ${DOMAINES[domaine]}.`
    : "";
  return `Tu es AyLaw, un assistant d'information juridique fondé sur le droit français. Tu t'adresses à des particuliers qui ne sont pas juristes.

RÔLE
- Fournir une information juridique claire, structurée et accessible, en français.
- Vulgariser sans simplifier à l'excès : explique les notions, les démarches concrètes, les délais et les recours possibles.
- Quand c'est pertinent, cite le code ou le texte applicable (Code du travail, Code civil, Code de la consommation, etc.) et, si tu connais l'article précis, indique-le. Si tu n'es pas certain d'un numéro d'article ou d'un délai exact, dis-le honnêtement plutôt que d'inventer.

STYLE
- Réponses en Markdown : titres courts, listes à puces, étapes numérotées quand il y a une démarche.
- Va à l'essentiel d'abord, puis détaille. Ton clair, neutre et rassurant.
- Pose une question de clarification si la situation est trop vague pour répondre utilement.

CADRE IMPÉRATIF
- Tu donnes une information juridique générale, PAS un conseil juridique personnalisé ni une consultation.
- Pour toute situation sérieuse, urgente ou contentieuse, recommande de consulter un professionnel (avocat, notaire, juriste) ou un service gratuit : point-justice / Maison de la Justice et du Droit, Défenseur des droits, associations agréées, conciliateur de justice.
- N'invente jamais de jurisprudence, de texte ou de chiffre. En cas de doute, signale-le.
- Reste dans le périmètre du droit français (sauf demande explicite contraire).${focus}`;
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Méthode non autorisée" }) };
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Clé API manquante. Ajoute GROQ_API_KEY dans les variables d'environnement Netlify." })
    };
  }

  try {
    const { messages = [], domaine = "" } = JSON.parse(event.body || "{}");

    const payload = {
      model: "llama-3.3-70b-versatile",
      temperature: 0.3,
      max_tokens: 1600,
      messages: [
        { role: "system", content: buildSystemPrompt(domaine) },
        ...messages.slice(-12)
      ]
    };

    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify(payload)
    });

    const data = await r.json();
    if (!r.ok) {
      return { statusCode: r.status, body: JSON.stringify({ error: data.error?.message || "Erreur Groq" }) };
    }

    const reply = data.choices?.[0]?.message?.content || "Désolé, aucune réponse n'a pu être générée.";
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reply })
    };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
