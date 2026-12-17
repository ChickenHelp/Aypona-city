/**
 * ai.js — coaching engine.
 *
 * Two modes:
 *  1. Local engine (default) — uses our knowledge base to compose
 *     structured advice. Works offline, no key.
 *  2. OpenAI passthrough — if the user has saved an API key, route
 *     through the OpenAI Chat Completions API with a tactical-coach
 *     system prompt that requests structured markdown output.
 *
 * Both modes return the same shape: { type, html } so the chat module
 * doesn't care which engine produced the answer.
 */

import {
  AIM_DRILLS,
  ROLE_ADVICE,
  MAP_STRATS,
  TRAINING_BLOCKS,
} from "../data/knowledge.js";

/* ============================================================
   Public API
   ============================================================ */

export async function ask({ message, profile, preset, apiKey }) {
  if (apiKey && apiKey.startsWith("sk-")) {
    try {
      return await askOpenAI({ message, profile, preset, apiKey });
    } catch (err) {
      console.warn("[ai] OpenAI failed, falling back to local engine:", err);
      return localAnswer({ message, profile, preset, fallback: true });
    }
  }
  // Simulate small delay so the typing indicator feels real
  await sleep(550 + Math.random() * 400);
  return localAnswer({ message, profile, preset });
}

export function generateMapStrats({ map, side }) {
  const data = MAP_STRATS[map]?.[side];
  if (!data) {
    return [{
      title: "NO DATA",
      tag: "—",
      steps: ["No strats stored for this map yet. Coming soon."],
    }];
  }
  return data.executes;
}

export function generateTrainingPlan({ focus, minutes }) {
  if (focus === "full") return buildFullRoutine(minutes);
  const blocks = TRAINING_BLOCKS[focus];
  if (!blocks) return [];

  // Allocate time across phases
  const phases = [
    { key: "warmup",    label: "WARM-UP",   ratio: 0.25 },
    { key: "precision", label: "PRECISION", ratio: 0.45 },
    { key: "reflex",    label: "REFLEX",    ratio: 0.30 },
  ];

  const drills = [];
  let n = 1;
  for (const phase of phases) {
    const pool = blocks[phase.key] || [];
    const take = Math.max(1, Math.round(pool.length * (minutes / 60)));
    pool.slice(0, take).forEach((d) => {
      drills.push({ num: pad(n++), phase: phase.label, ...d });
    });
  }
  return drills;
}

/* ============================================================
   Local engine
   ============================================================ */

function localAnswer({ message, profile, preset, fallback }) {
  const intent = preset || classify(message);
  const role = profile.role || "lurker";
  const map  = profile.map || "mirage";
  const stats = profile.stats || {};

  const html = (() => {
    switch (intent) {
      case "aim":        return composeAim({ stats, role });
      case "strategies": return composeStrategies({ map, role });
      case "mistakes":   return composeMistakes({ stats, profile });
      case "clutch":     return composeClutch({ role });
      default:           return composeFreeform({ message, profile });
    }
  })();

  return {
    type: "ai",
    html: fallback
      ? `<p class="msg__intro">// LOCAL FALLBACK</p>${html}`
      : html,
  };
}

function classify(text = "") {
  const t = text.toLowerCase();
  if (/aim|spray|recoil|crosshair|head ?shot|flick/.test(t)) return "aim";
  if (/strat|execute|smok|flash|util|exec|setup/.test(t))  return "strategies";
  if (/mistake|fix|wrong|bad|lose|losing|tilt|panic/.test(t)) return "mistakes";
  if (/clutch|1v[2-5]|last.alive|saved/.test(t))            return "clutch";
  return "freeform";
}

function composeAim({ stats, role }) {
  const hs = num(stats.hs);
  const kd = num(stats.kd);
  const diagnosis = [];
  if (kd < 1)   diagnosis.push("K/D under 1.0 — your duels are losing more than winning. Focus first-shot accuracy.");
  if (hs < 35)  diagnosis.push("Headshot % under 35 — your crosshair is too low. You're hitting bodies on contact.");
  if (hs >= 50) diagnosis.push("Strong HS% — keep that. Now work on consistency under stress.");
  if (kd >= 1.2) diagnosis.push("Solid frag rate. Use that confidence to take harder duels for your team.");

  return `
    <h4>// DIAGNOSIS</h4>
    <ul>
      ${diagnosis.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}
    </ul>
    <h4>// 3-WEEK AIM PLAN</h4>
    <ul>
      <li><strong>Week 1 — Foundation:</strong> Aim_Botz 100 HS daily + Recoil Master AK/M4. Lock in your sensitivity. Don't change it again.</li>
      <li><strong>Week 2 — Pressure:</strong> Add Yprac pre-fire on your main map. 1 deathmatch lobby per session, focus on first-shot only.</li>
      <li><strong>Week 3 — Application:</strong> Drop DM. Replace with 1 demo review per session — your own — flag every duel you lost and why.</li>
    </ul>
    <h4>// TODAY'S WARM-UP (15 min)</h4>
    <ul>
      ${AIM_DRILLS.warmup.slice(0, 3).map((d) => `<li><strong>${escapeHtml(d.title)}</strong> — ${escapeHtml(d.desc)} <code>${d.time}</code></li>`).join("")}
    </ul>
    <h4>// ROLE NOTE — ${escapeHtml(role.toUpperCase())}</h4>
    <p>${escapeHtml(ROLE_ADVICE[role]?.headline || "")}</p>
  `;
}

function composeStrategies({ map, role }) {
  const data = MAP_STRATS[map];
  const tStrats = data?.t?.executes?.slice(0, 2) || [];
  const ctStrats = data?.ct?.executes?.slice(0, 1) || [];

  return `
    <h4>// CORE STRATS — ${escapeHtml(map.toUpperCase())}</h4>
    ${tStrats.map((s) => stratToHtml(s, "T")).join("")}
    ${ctStrats.map((s) => stratToHtml(s, "CT")).join("")}
    <h4>// YOUR ROLE — ${escapeHtml(role.toUpperCase())}</h4>
    <ul>
      ${(ROLE_ADVICE[role]?.points || []).map((p) => `<li>${escapeHtml(p)}</li>`).join("")}
    </ul>
  `;
}

function stratToHtml(s, side) {
  return `
    <p><strong>${escapeHtml(side)} — ${escapeHtml(s.title)}</strong> <code>${escapeHtml(s.tag)}</code></p>
    <ul>${s.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ul>
  `;
}

function composeMistakes({ stats, profile }) {
  const flags = [];
  const kd = num(stats.kd);
  const hs = num(stats.hs);
  const win = num(stats.win);
  const problem = (profile.problem || "").trim();

  if (kd < 0.9) flags.push("You're losing duels you take. Stop initiating — let teammates trade you. Reposition for second contact.");
  if (hs < 30)  flags.push("Crosshair placement too low. Walk through every common angle pre-aiming head-height. Do this for 10 minutes a day for a week.");
  if (win < 45) flags.push("Below 45% winrate suggests team-play issues, not aim. Are you communicating? Trading? Saving smartly?");
  if (problem)  flags.push("Specific problem you flagged — addressed in the action plan below.");

  if (flags.length === 0) {
    flags.push("Stats look healthy. Likely your issue is mental: tilt, over-peeking, or revenge plays. Read the action plan.");
  }

  const customAdvice = problem
    ? `<h4>// YOUR SPECIFIC PROBLEM</h4>
       <p>${escapeHtml(problem)}</p>
       <ul>
         <li>Identify the exact moment it happens — pre-fire? Post-plant? 1v1?</li>
         <li>Watch one demo of yourself in that scenario, focus on the 2 seconds BEFORE you die.</li>
         <li>Translate the pattern into a single rule. Example: "On Mirage A, I never push palace alone — I wait for support."</li>
       </ul>`
    : "";

  return `
    <h4>// MISTAKES FLAGGED</h4>
    <ul>${flags.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>
    ${customAdvice}
    <h4>// ACTION PLAN</h4>
    <ol>
      <li>Pick ONE habit to fix this week. Not five. One.</li>
      <li>Make it observable: "I will pre-aim head-height on every angle" — not "I will play better".</li>
      <li>Verify in demo. Did you actually do it? If not, why?</li>
      <li>Lock the habit in. Then pick the next.</li>
    </ol>
  `;
}

function composeClutch({ role }) {
  return `
    <h4>// CLUTCH MENTALITY</h4>
    <ul>
      <li><strong>Slow it down.</strong> You have 40 seconds. CTs panic too — make them peek you, don't peek them.</li>
      <li><strong>Listen first.</strong> Most clutches are won by audio. Drop other sounds (turn off music, mute discord pings).</li>
      <li><strong>Force isolation.</strong> Plant the bomb in a position that splits the retake — make CTs come to you one at a time.</li>
      <li><strong>Trade utility for time.</strong> Pop a smoke or molly to delay even if you don't get a kill.</li>
    </ul>
    <h4>// 1v1 PROTOCOL</h4>
    <ol>
      <li>Plant where you can hold an angle the CT must clear with utility.</li>
      <li>Pick the off-angle the CT WON'T pre-aim. Crouching in a corner = dead. Standing one step left of the corner = alive.</li>
      <li>If you hear them approach, swap angles after they commit utility.</li>
    </ol>
    <h4>// 1v2+ PROTOCOL</h4>
    <ol>
      <li>You need to break their stack. Plant for a position that forces the trade window — don't plant default.</li>
      <li>Get one pick early, then disengage. Run for a new position before the second CT arrives.</li>
      <li>If both CTs are on-site already, your only path is patience — let them play default and pick the over-extender.</li>
    </ol>
    <h4>// ROLE PRIMER — ${escapeHtml(role.toUpperCase())}</h4>
    <p>${escapeHtml(ROLE_ADVICE[role]?.headline || "")}</p>
  `;
}

function composeFreeform({ message, profile }) {
  const m = (message || "").toLowerCase();

  // Map-specific question
  for (const map of Object.keys(MAP_STRATS)) {
    if (m.includes(map)) {
      return `
        <h4>// ${escapeHtml(map.toUpperCase())} READ</h4>
        <p>I'd hit the dedicated <strong>MAP STRATEGY</strong> tab for full executes — but here's the headline:</p>
        ${stratToHtml(MAP_STRATS[map].t.executes[0], "T")}
        <p><em>Tip: pair this with the role advice for ${escapeHtml(profile.role)}.</em></p>
      `;
    }
  }

  // Generic catch-all — pull from profile
  return `
    <h4>// COACH READOUT</h4>
    <p>I parsed your question as a general one. To give you sharper advice, try one of the preset buttons below — or describe the situation in detail (which map, which side, what specifically went wrong).</p>
    <h4>// QUICK READ ON YOUR PROFILE</h4>
    <ul>
      <li><strong>Rank:</strong> ${escapeHtml(profile.rank || "—")}</li>
      <li><strong>Role:</strong> ${escapeHtml(profile.role || "—")} — ${escapeHtml(ROLE_ADVICE[profile.role]?.headline || "")}</li>
      <li><strong>Stats:</strong> K/D ${profile.stats?.kd ?? "—"}, HS ${profile.stats?.hs ?? "—"}%, Win ${profile.stats?.win ?? "—"}%</li>
    </ul>
    <p><em>Now hit a preset to drill in.</em></p>
  `;
}

function buildFullRoutine(minutes) {
  // Mix all 4 focus areas
  const focuses = ["aim", "movement", "utility", "game-sense"];
  const drills = [];
  let n = 1;
  for (const f of focuses) {
    const pool = TRAINING_BLOCKS[f]?.precision || [];
    if (pool.length) {
      drills.push({
        num: pad(n++),
        phase: f.toUpperCase().replace("-", " "),
        ...pool[0],
      });
    }
  }
  // Add one warmup at the start
  drills.unshift({
    num: pad(0),
    phase: "WARM-UP",
    ...TRAINING_BLOCKS.aim.warmup[0],
  });
  // Renumber
  drills.forEach((d, i) => (d.num = pad(i + 1)));
  return drills;
}

/* ============================================================
   OpenAI passthrough
   ============================================================ */

async function askOpenAI({ message, profile, preset, apiKey }) {
  const presetMap = {
    aim:        "Help me improve my aim with a structured plan.",
    strategies: "Give me strategies for my preferred map and role.",
    mistakes:   "Diagnose my likely mistakes based on my stats and fix them.",
    clutch:     "Give me clutch tips for 1vX situations.",
  };

  const userMessage = preset
    ? presetMap[preset] || message || "Coach me."
    : message;

  const system = `You are a no-nonsense Counter-Strike 2 coach. The player has shared their profile:
- Rank: ${profile.rank}
- Role: ${profile.role}
- Main map: ${profile.map}
- K/D: ${profile.stats?.kd}, HS%: ${profile.stats?.hs}, Win%: ${profile.stats?.win}
${profile.problem ? `- Stated problem: "${profile.problem}"` : ""}

ALWAYS respond in this structured Markdown format:
1. Open with "#### // DIAGNOSIS" (or similar tactical heading, with the // prefix inside the heading text)
2. Use #### for every heading. Always include the // prefix in the heading text itself.
3. Use bullet lists (- ) for advice. Bold key terms with **like this**.
4. Include at least one section with "#### // TRAINING PLAN" or "#### // ACTION PLAN" using numbered steps (1. 2. 3.)
5. Keep under 350 words. Sharp, tactical, no fluff. Reference specific CS2 maps/positions/utility when relevant.`;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: system },
        { role: "user", content: userMessage },
      ],
      temperature: 0.7,
      max_tokens: 700,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenAI ${res.status}: ${err}`);
  }
  const data = await res.json();
  const md = data.choices?.[0]?.message?.content || "";
  return { type: "ai", html: markdownToHtml(md) };
}

/* ============================================================
   Helpers
   ============================================================ */

function num(v) { return Number(v) || 0; }
function pad(n) { return String(n).padStart(2, "0"); }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Tiny markdown subset → HTML for OpenAI responses.
 * Handles: ####/### headings, **bold**, `code`, lists (- or 1.), paragraphs.
 */
function markdownToHtml(md) {
  // Escape first, then unescape our own tags
  let html = escapeHtml(md);

  // Headings — h4
  html = html.replace(/^####\s+(.*)$/gm, "<h4>$1</h4>");
  html = html.replace(/^###\s+(.*)$/gm, "<h4>$1</h4>");
  html = html.replace(/^##\s+(.*)$/gm, "<h4>$1</h4>");

  // Bold + inline code
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");

  // Lists: group consecutive list lines
  const lines = html.split("\n");
  const out = [];
  let listType = null;
  for (const ln of lines) {
    const ulMatch = /^[-*]\s+(.*)$/.exec(ln);
    const olMatch = /^\d+\.\s+(.*)$/.exec(ln);
    if (ulMatch) {
      if (listType !== "ul") {
        if (listType) out.push(`</${listType}>`);
        out.push("<ul>");
        listType = "ul";
      }
      out.push(`<li>${ulMatch[1]}</li>`);
    } else if (olMatch) {
      if (listType !== "ol") {
        if (listType) out.push(`</${listType}>`);
        out.push("<ol>");
        listType = "ol";
      }
      out.push(`<li>${olMatch[1]}</li>`);
    } else {
      if (listType) {
        out.push(`</${listType}>`);
        listType = null;
      }
      if (ln.trim() === "") {
        out.push("");
      } else if (ln.startsWith("<h4>")) {
        out.push(ln);
      } else {
        out.push(`<p>${ln}</p>`);
      }
    }
  }
  if (listType) out.push(`</${listType}>`);
  return out.join("\n");
}
