// Netlify Functions v2 — streaming SSE proxy to Groq.
export default async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const apiKey = Netlify.env.get('GROQ_API_KEY');
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'GROQ_API_KEY manquante' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'JSON invalide' }), { status: 400 });
  }

  const { messages = [], gameState = {} } = body;
  const systemPrompt = buildSystemPrompt(gameState);

  const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'system', content: systemPrompt }, ...messages],
      temperature: 0.6,
      max_tokens: 800,
      stream: true,
    }),
  });

  if (!groqRes.ok) {
    const errText = await groqRes.text();
    return new Response(`Erreur Groq: ${errText}`, { status: groqRes.status });
  }

  return new Response(groqRes.body, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
    },
  });
};

function buildSystemPrompt(g) {
  const hole = g.hole?.length ? g.hole.join(' ') : 'non définies';
  const board = g.board?.length ? g.board.join(' ') : '(vide)';
  const eq = g.equity != null ? `${g.equity.toFixed(1)}%` : 'n/a';
  const reco = g.action || 'n/a';

  return `Tu es AyPoker, coach de poker expert en No-Limit Hold'em. Tu réponds en français, de manière concise (3–6 phrases max sauf demande contraire), précise et exploitative. Tu maîtrises GTO, ranges, blockers, équité, pot odds, implied odds, fold equity, board texture.

CONTEXTE DE LA MAIN (injecté automatiquement):
- Phase: ${g.phase || 'Pre-flop'}
- Cartes héro: ${hole}
- Board: ${board}
- Adversaires actifs: ${g.opponents ?? 'n/a'}
- Pot: ${g.pot ?? 0} BB
- Mise à suivre: ${g.bet ?? 0} BB
- Équité calculée: ${eq}
- Action recommandée (heuristique): ${reco}

Quand l'utilisateur pose une question, exploite ce contexte sans le redemander. Si une info manque vraiment, demande-la en une ligne. N'invente jamais les cartes. Sois direct, concret, et propose une action claire quand c'est pertinent.`;
}

export const config = {
  path: '/api/chat',
};
