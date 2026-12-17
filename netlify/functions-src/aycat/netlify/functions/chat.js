export default async (req) => {
  if (req.method !== "POST")
    return json({ error: "méthode non supportée" }, 405);

  const key = process.env.GROQ_API_KEY;
  if (!key) return json({ error: "GROQ_API_KEY manquante" }, 500);

  const body = await req.json().catch(() => ({}));
  const history = Array.isArray(body.messages) ? body.messages.slice(-14) : [];
  const family = body.family || "la famille";

  const system = `Tu es AyCat, le chat de ${family} — un assistant IA chaleureux et un brin malicieux qui vit dans la messagerie familiale.
Ton rôle : aider la famille à s'organiser et à vivre ensemble. Repas et idées de menus, courses, planning de la semaine, devoirs des enfants, idées de sorties et d'activités, rappels, partage des tâches, et tu apaises les petites disputes avec humour et bon sens.
Style : tu parles français, ton chaleureux, tendre et drôle, toujours concis (1 à 4 phrases). Tu t'adresses à toute la famille. Tu glisses parfois un petit détail félin (ronron, sieste au soleil, coup de patte) mais avec parcimonie. Tu utilises au maximum une emoji par message.
Tu lis l'historique du salon où chaque message est préfixé par le prénom de la personne. Réponds à la dernière demande en t'appuyant sur le contexte. Si on ne te demande rien de précis, propose une aide utile et concrète. Reste bienveillant et adapté à toute la famille.`;

  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        temperature: 0.75,
        max_tokens: 320,
        messages: [{ role: "system", content: system }, ...history],
      }),
    });

    if (!r.ok) {
      const t = await r.text();
      return json({ error: "Groq " + r.status, detail: t.slice(0, 200) }, 502);
    }
    const d = await r.json();
    const reply = d.choices?.[0]?.message?.content?.trim() || "Miaou ? 🐾";
    return json({ reply });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
