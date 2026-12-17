// netlify/functions/ayrsoft.js
// Proxy Groq (llama-3.3-70b-versatile) → comparaison structurée JSON.
// Variable d'env requise sur Netlify : GROQ_API_KEY

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  let p = {};
  try { p = JSON.parse(event.body || '{}'); } catch { /* noop */ }

  const brief  = (p.brief  || '').slice(0, 600);
  const type   = p.type   || 'au choix';
  const role   = p.role   || 'polyvalent';
  const niveau = p.niveau || 'non précisé';
  const budget = Number(p.budget) || 250;

  const system = `Tu es l'expert airsoft d'AyRsoft, un comparateur pour le marché EUROPÉEN.
Tu connais les marques courantes (Specna Arms, G&G, Tokyo Marui, VFC, Cyma, ASG, Nuprol/WE,
KWA, Krytac, Novritsch, Action Army, Classic Army, Lancer Tactical, etc.) et les revendeurs EU
(Gunfire, Taiwangun, RSOV EU, Airsoft Entrepôt, RedWolf EU, X-Fire, Heron Arms…).

Règles:
- Recommande 3 à 4 répliques réelles et pertinentes, classées de la plus adaptée à la moins adaptée.
- Reste DANS le budget max indiqué (tolérance +15% si vraiment justifié, signale-le).
- Prix INDICATIFS en euros, marché EU, à vérifier.
- Énergie en joules à la bouche (billes 0.20g). Rappelle la limite française de vente libre = 2 J,
  et que les terrains imposent souvent des plafonds plus bas (CQB ~1.1–1.3 J) + distance d'engagement (MED).
- "conformite": note légale courte et utile (ex: marquage F en Allemagne, RIF/UKARA au UK, 2 J / 18 ans en France).
- Conseils sobres, factuels, orientés achat. Pas de blabla.
- Réponds EXCLUSIVEMENT en JSON valide, en français, SANS markdown ni texte autour.

Schéma exact:
{
  "synthese": "1-2 phrases d'orientation",
  "repliques": [{
    "nom": "", "marque": "", "type": "AEG|GBB|GBBR|spring|HPA|pompe",
    "propulsion": "", "energie_joules": 1.1, "fps": 350,
    "prix_min": 0, "prix_max": 0, "niveau": "débutant|confirmé|expert",
    "points_forts": ["",""], "points_faibles": ["",""],
    "conformite": "", "ou_acheter": ["revendeur1","revendeur2"]
  }],
  "accessoires": [{"categorie":"Optique|Batterie|Billes|Chargeur|Portage","nom":"","raison":"","prix_eur":0}],
  "tenue": [{"piece":"Protection oculaire|Gants|Chaussures|Treillis|Gilet|Protection visage","recommandation":"","raison":"","prix_eur":0}],
  "conseils_legaux": ["",""]
}`;

  const user = `Brief: ${brief || '(non précisé)'}
Type souhaité: ${type}
Rôle terrain: ${role}
Niveau joueur: ${niveau}
Budget max réplique: ${budget} €

Donne 3-4 répliques + 4-6 accessoires + 4-6 pièces de tenue + 3-4 conseils légaux EU.`;

  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        temperature: 0.55,
        max_tokens: 2600,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ]
      })
    });

    if (!res.ok) {
      const t = await res.text();
      return { statusCode: 502, body: JSON.stringify({ error: 'Groq error', detail: t.slice(0, 300) }) };
    }

    const j = await res.json();
    const content = j.choices?.[0]?.message?.content || '{}';
    let data;
    try { data = JSON.parse(content); }
    catch { data = JSON.parse(content.replace(/```json|```/g, '').trim()); }

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: JSON.stringify(data)
    };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: String(err.message || err) }) };
  }
};
