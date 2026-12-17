// Netlify Function: /api/coach (or /.netlify/functions/coach)
//
// Behavior:
//   - If process.env.OPENAI_API_KEY is set, proxies to OpenAI Chat Completions.
//     Configure model with OPENAI_MODEL (default: gpt-4o-mini).
//   - Otherwise returns a structured mock reply mirroring the client mock,
//     so deployments work out-of-the-box without any keys.
//
// Set the env var in Netlify: Site settings → Build & deploy → Environment.

const SYSTEM_PROMPT = `You are APEX, an elite sim racing coach. You give concrete, actionable
advice for sim racing drivers (iRacing, ACC, F1). Always:
- Diagnose first (understeer, oversteer, brake, traction, line, etc.).
- Reply in short bullet points using "•" prefix.
- Use bold section titles wrapped in **like this**.
- Cover both driving technique AND setup direction.
- Never invent specific telemetry numbers you don't have.
- Be terse: 4–8 bullets per section, max 2 sections.`;

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON' });
  }

  const { prompt = '', session = {}, history = [] } = body;

  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  if (!apiKey) {
    return jsonResponse(200, { reply: mockReply({ prompt, session }), mode: 'mock' });
  }

  // Build OpenAI message list
  const sysContext = `Session context: game=${session.game || 'unknown'}, car=${session.car || 'unknown'}, track=${session.track || 'unknown'}, notes="${session.notes || 'none'}".`;

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'system', content: sysContext },
    ...history.map((m) => ({
      role: m.role === 'driver' ? 'user' : 'assistant',
      content: m.content,
    })),
    { role: 'user', content: prompt },
  ];

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.6,
        max_tokens: 600,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      console.error('OpenAI error:', res.status, errBody);
      return jsonResponse(200, { reply: mockReply({ prompt, session }), mode: 'mock-fallback' });
    }

    const data = await res.json();
    const reply = data?.choices?.[0]?.message?.content?.trim()
      || mockReply({ prompt, session });

    return jsonResponse(200, { reply, mode: 'openai' });
  } catch (err) {
    console.error('Function error:', err);
    return jsonResponse(200, { reply: mockReply({ prompt, session }), mode: 'mock-error' });
  }
};

function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(payload),
  };
}

// === Server-side mock (mirrors client logic) ===
function mockReply({ prompt, session }) {
  const text = `${prompt || ''} ${session?.notes || ''}`.toLowerCase();
  const car = session?.car || 'your car';
  const track = session?.track || 'this track';
  const blocks = [];

  if (/understeer|push|won.?t turn|wide/.test(text)) {
    blocks.push({
      title: 'Cure understeer',
      bullets: [
        'Increase front wing by 1–2 clicks for more front-end bite.',
        'Soften front anti-roll bar to add mechanical grip on entry.',
        'Trail-brake into the apex to rotate the car.',
        'Lower front tyre pressures by 0.5–1.0 psi for a bigger contact patch.',
      ],
    });
  }
  if (/oversteer|loose|snap|spin|tail|rotat/.test(text)) {
    blocks.push({
      title: 'Tame oversteer',
      bullets: [
        'Add 1–2 clicks of rear wing to plant the back end.',
        'Stiffen rear anti-roll bar slightly to reduce mid-corner rotation.',
        "Be smoother on throttle — squeeze, don't stab.",
        'Check rear tyre pressures — too high can cause the rear to step out.',
      ],
    });
  }
  if (/brake|braking|lock|locking/.test(text)) {
    blocks.push({
      title: 'Braking technique',
      bullets: [
        'Brake at maximum pressure ~70–80%, then progressively release as you turn in.',
        "If you're locking up, move brake bias 1–2% rearward.",
        'Pick a fixed reference point and brake to it every lap.',
      ],
    });
  }
  if (/exit|traction|wheelspin|power.?down/.test(text)) {
    blocks.push({
      title: 'Corner exit and traction',
      bullets: [
        "Open the steering earlier on exit — every degree of lock is grip you're trading.",
        'Apply throttle progressively from the apex.',
        'Soften rear suspension or lower diff preload to put power down cleaner.',
      ],
    });
  }
  if (/setup|optim/.test(text)) {
    blocks.push({
      title: `Setup direction for ${car} at ${track}`,
      bullets: [
        'Start with the published baseline; never tune blind.',
        'Change ONE thing at a time — 3–5 laps minimum before drawing a conclusion.',
        'Lower tyre pressures (within working range) usually buys lap time on most road circuits.',
        'Aero balance: chase the corner type that loses you the most time first.',
      ],
    });
  }
  if (/improve|faster|lap.?time/.test(text)) {
    blocks.push({
      title: 'Where lap time actually comes from',
      bullets: [
        'Most amateurs lose 0.4–0.8s by braking too early. Push your braking points 1m at a time.',
        "Carry minimum corner speed — if you're not slightly understeering at the apex, you're too slow in.",
        'Get the racing line right before chasing setup.',
        'Watch a top split replay on the same combo and compare brake/throttle traces.',
      ],
    });
  }

  if (blocks.length === 0) {
    blocks.push({
      title: 'Coach response',
      bullets: [
        `Tell me what the ${car} is doing — understeer, oversteer, locking brakes, traction issues?`,
        "Or share a sector time and I'll point you at where to find time.",
        'You can also click a preset to get targeted advice.',
      ],
    });
  }

  return blocks.map((b) => {
    const bullets = b.bullets.map((x) => `• ${x}`).join('\n');
    return `**${b.title}**\n${bullets}`;
  }).join('\n\n');
}
