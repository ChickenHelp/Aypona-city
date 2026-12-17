// AySign — proxy Groq pour l'analyse de document.
// La clé reste côté serveur (variable d'env GROQ_API_KEY sur Netlify).

const SYSTEM = `Tu es un assistant juridique qui analyse des documents avant signature.
On te fournit le texte brut (extrait) d'un document PDF. Réponds en français.
Renvoie UNIQUEMENT un objet JSON valide, sans markdown, sans texte autour, avec EXACTEMENT ces clés :
{
  "type": "string — nature du document (contrat de bail, devis, NDA, attestation, etc.)",
  "resume": "string — 2 à 3 phrases claires sur ce que la personne s'engage à faire en signant",
  "parties": ["string — chaque partie/signataire identifié"],
  "dates": [{"label": "string", "valeur": "string"}],
  "signatures": ["string — où / qui doit signer, ex. 'Signature du locataire, dernière page'"],
  "vigilance": ["string — clauses ou points sensibles à vérifier avant de signer (montants, durée, pénalités, reconduction, etc.)"]
}
Si une information est absente, mets un tableau vide ou "Non précisé". N'invente pas de clauses qui ne sont pas dans le texte.`;

exports.handler = async (event) => {
  if (event.httpMethod !== "POST")
    return { statusCode: 405, body: JSON.stringify({ error: "Méthode non autorisée" }) };

  const key = process.env.GROQ_API_KEY;
  if (!key)
    return { statusCode: 500, body: JSON.stringify({ error: "GROQ_API_KEY non configurée sur Netlify" }) };

  let text = "";
  try {
    text = (JSON.parse(event.body || "{}").text || "").slice(0, 14000);
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: "Corps de requête invalide" }) };
  }
  if (!text.trim())
    return { statusCode: 400, body: JSON.stringify({ error: "Aucun texte exploitable dans le document" }) };

  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        temperature: 0.2,
        max_tokens: 1200,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: text },
        ],
      }),
    });

    if (!r.ok) {
      const t = await r.text();
      return { statusCode: 502, body: JSON.stringify({ error: "Erreur Groq : " + t.slice(0, 240) }) };
    }

    const data = await r.json();
    const content = data?.choices?.[0]?.message?.content || "{}";
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: content,
    };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: String(e) }) };
  }
};
