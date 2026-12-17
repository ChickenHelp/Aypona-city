/**
 * Netlify Function: /.netlify/functions/chat
 * Proxy sécurisé vers l'API Groq.
 * - Cache la clé API côté serveur (jamais exposée au client)
 * - Stream les chunks SSE directement au navigateur
 */

export default async (request, context) => {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const apiKey = Netlify.env.get('GROQ_API_KEY');
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: 'GROQ_API_KEY non configurée dans les variables d\'environnement Netlify.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }

  const { messages } = body;
  if (!Array.isArray(messages) || messages.length === 0) {
    return new Response('messages[] requis', { status: 400 });
  }

  // Appel Groq en streaming
  // Modèle: llama-3.3-70b-versatile (équivalent moderne du llama3-70b-8192)
  // Alternatives: 'llama-3.1-8b-instant', 'mixtral-8x7b-32768', 'gemma2-9b-it'
  const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages,
      temperature: 0.7,
      max_tokens: 1500,
      stream: true
    })
  });

  if (!groqResponse.ok) {
    const errText = await groqResponse.text();
    return new Response(
      JSON.stringify({ error: `Groq API error (${groqResponse.status}): ${errText}` }),
      { status: groqResponse.status, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Pipe direct du stream SSE de Groq vers le client
  return new Response(groqResponse.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    }
  });
};

export const config = {
  path: '/.netlify/functions/chat'
};
