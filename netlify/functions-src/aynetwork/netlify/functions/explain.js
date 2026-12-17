// netlify/functions/explain.js
// Appelle Groq llama-3.3-70b-versatile pour expliquer une réponse incorrecte

exports.handler = async (event) => {
  // CORS basique
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method Not Allowed' })
    };
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'GROQ_API_KEY non configurée',
        explanation: '⚠️ La clé API Groq n\'est pas configurée côté Netlify. Va dans Site settings → Environment variables → ajoute GROQ_API_KEY.'
      })
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (e) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid JSON' }) };
  }

  const { question, userAnswer, correctAnswer, module } = body;
  if (!question || !correctAnswer) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Champs manquants' }) };
  }

  const systemPrompt = `Tu es un formateur expert en administration système et réseau. Tu expliques les concepts à un technicien N1 français en reconversion vers admin sys/réseau.

Règles strictes :
- Réponds toujours en français
- Sois concis : 4 à 7 lignes maximum
- Va droit au but, pas de préambule type "Bonjour" ou "Très bonne question"
- Explique POURQUOI la bonne réponse est correcte
- Si pertinent, donne 1 astuce mnémotechnique ou exemple concret
- Si l'utilisateur a donné une réponse proche, mentionne brièvement la différence
- Utilise un ton direct, technique, pédagogique
- Pas de markdown lourd (pas de titres ##, gras minimal)`;

  const userPrompt = `Module : ${module || 'général'}
Question : ${question}
Réponse de l'utilisateur : ${userAnswer || '(pas de réponse)'}
Bonne réponse : ${correctAnswer}

Explique-moi pourquoi.`;

  try {
    const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.3,
        max_tokens: 350
      })
    });

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({
          error: 'Groq API error',
          status: groqRes.status,
          explanation: '⚠️ Erreur côté Groq : ' + groqRes.status
        })
      };
    }

    const data = await groqRes.json();
    const explanation = data.choices?.[0]?.message?.content?.trim() || 'Pas de réponse générée.';

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ explanation })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'Server error',
        message: err.message,
        explanation: '⚠️ Erreur serveur : ' + err.message
      })
    };
  }
};
