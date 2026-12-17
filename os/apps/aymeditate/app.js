/* ============================================================
   AyMeditate — logique principale
   ============================================================ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const AI_URL = "/.netlify/functions/aymeditate-ai";
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("aymed_" + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("aymed_" + k, JSON.stringify(v)); } catch {} },
};

/* ---------------- Navigation ---------------- */
function go(name) {
  $$(".view").forEach((v) => v.classList.toggle("view--active", v.dataset.view === name));
  $$(".tab").forEach((t) => t.classList.toggle("tab--active", t.dataset.tab === name));
  $("#app").scrollTo({ top: 0, behavior: "smooth" });
  if (name !== "respirer") stopBreathing();
  if (name !== "minuteur") stopTimer();
}
$$(".tab").forEach((t) => t.addEventListener("click", () => go(t.dataset.tab)));
$$("[data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));

/* ---------------- Accueil : salutation + intention ---------------- */
function setGreeting() {
  const h = new Date().getHours();
  const g = h < 6 ? "Nuit douce" : h < 12 ? "Bonjour" : h < 18 ? "Bel après-midi" : "Bonsoir";
  $("#greeting").textContent = g;
}

async function loadIntention(force = false) {
  const el = $("#intentionText");
  const today = new Date().toDateString();
  const cached = store.get("intention");
  if (!force && cached && cached.date === today) { el.textContent = cached.text; return; }

  el.textContent = "…";
  el.style.opacity = ".4";
  try {
    const r = await fetch(AI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "intention" }),
    });
    const data = await r.json();
    const text = (data.text || "").replace(/^["«»\s]+|["«»\s]+$/g, "");
    if (!text) throw new Error();
    el.textContent = text;
    store.set("intention", { date: today, text });
  } catch {
    el.textContent = "Reviens à ton souffle : il est toujours là, fidèle, dans l'instant présent.";
  } finally {
    el.style.opacity = "1";
  }
}
$("#refreshIntention").addEventListener("click", () => loadIntention(true));

/* ---------------- Respiration ---------------- */
const PATTERNS = {
  coherence: { name: "Cohérence cardiaque", steps: [["inhale", 5, "Inspire"], ["exhale", 5, "Expire"]] },
  box: { name: "Respiration carrée", steps: [["inhale", 4, "Inspire"], ["hold", 4, "Retiens"], ["exhale", 4, "Expire"], ["hold", 4, "Retiens"]] },
  478: { name: "4·7·8", steps: [["inhale", 4, "Inspire"], ["hold", 7, "Retiens"], ["exhale", 8, "Expire"]] },
};
let breathState = { running: false, pattern: "coherence", idx: 0, timer: null, tick: null };

$$("#patternRow .chip").forEach((c) =>
  c.addEventListener("click", () => {
    $$("#patternRow .chip").forEach((x) => x.classList.remove("chip--on"));
    c.classList.add("chip--on");
    breathState.pattern = c.dataset.pattern;
    if (breathState.running) startBreathing();
  })
);

function runStep() {
  const orb = $("#orb");
  const steps = PATTERNS[breathState.pattern].steps;
  const [cls, secs, label] = steps[breathState.idx];
  orb.className = "orb " + cls;
  orb.style.setProperty("--phase", secs + "s");
  $("#orbPhase").textContent = label;

  let remaining = secs;
  $("#orbCount").textContent = remaining;
  clearInterval(breathState.tick);
  breathState.tick = setInterval(() => {
    remaining--;
    $("#orbCount").textContent = remaining > 0 ? remaining : "";
  }, 1000);

  breathState.timer = setTimeout(() => {
    breathState.idx = (breathState.idx + 1) % steps.length;
    runStep();
  }, secs * 1000);
}

function startBreathing() {
  stopBreathing(true);
  breathState.running = true;
  breathState.idx = 0;
  $("#breathToggle").textContent = "Arrêter";
  $("#breathToggle").classList.add("stop");
  $("#orb").classList.remove("idle");
  runStep();
}
function stopBreathing(silent) {
  clearTimeout(breathState.timer);
  clearInterval(breathState.tick);
  breathState.running = false;
  if (silent) return;
  $("#breathToggle").textContent = "Commencer";
  $("#breathToggle").classList.remove("stop");
  $("#orb").className = "orb idle";
  $("#orbPhase").textContent = "Prêt·e ?";
  $("#orbCount").textContent = "";
}
$("#breathToggle").addEventListener("click", () =>
  breathState.running ? stopBreathing() : startBreathing()
);
$("#orb").classList.add("idle");

/* ---------------- Méditation guidée (IA) ---------------- */
let meditChoice = { mood: "", intention: "", duree: 5 };

$$("#moodGrid .mood").forEach((m) =>
  m.addEventListener("click", () => {
    $$("#moodGrid .mood").forEach((x) => x.classList.remove("mood--on"));
    m.classList.add("mood--on");
    meditChoice.mood = m.dataset.mood;
  })
);
$$("#durRow .chip").forEach((c) =>
  c.addEventListener("click", () => {
    $$("#durRow .chip").forEach((x) => x.classList.remove("chip--on"));
    c.classList.add("chip--on");
    meditChoice.duree = +c.dataset.dur;
  })
);

$("#generateBtn").addEventListener("click", async () => {
  meditChoice.intention = $("#intentInput").value.trim();
  $("#meditForm").classList.add("hidden");
  $("#loader").classList.remove("hidden");
  $("#session").classList.add("hidden");
  $("#loaderText").textContent = "Composition en cours…";

  try {
    const r = await fetch(AI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "meditation", ...meditChoice }),
    });
    const data = await r.json();
    if (!data.text) throw new Error(data.error || "vide");
    renderScript(data.text);
    recordSession(meditChoice.duree);
    $("#loader").classList.add("hidden");
    $("#session").classList.remove("hidden");
  } catch (e) {
    $("#loaderText").textContent =
      "La composition a échoué. Vérifie ta connexion et la clé GROQ_API_KEY, puis réessaie.";
    setTimeout(() => {
      $("#loader").classList.add("hidden");
      $("#meditForm").classList.remove("hidden");
    }, 2600);
  }
});

function renderScript(text) {
  const box = $("#script");
  box.innerHTML = "";
  text.split(/\n+/).map((l) => l.trim()).filter(Boolean).forEach((line) => {
    const p = document.createElement("p");
    p.textContent = line;
    box.appendChild(p);
  });
  stopTTS();
}
$("#backToForm").addEventListener("click", () => {
  stopTTS();
  $("#session").classList.add("hidden");
  $("#meditForm").classList.remove("hidden");
});

/* ---- Lecture vocale (Web Speech) ---- */
let ttsOn = false, ttsParas = [], ttsPos = 0;
function pickFrVoice() {
  const v = speechSynthesis.getVoices();
  return v.find((x) => /fr-FR/i.test(x.lang)) || v.find((x) => /^fr/i.test(x.lang)) || null;
}
function speakNext() {
  if (ttsPos >= ttsParas.length) { stopTTS(); return; }
  ttsParas.forEach((p, i) => p.classList.toggle("active", i === ttsPos) || p.classList.toggle("read", i < ttsPos));
  ttsParas[ttsPos].scrollIntoView({ block: "center", behavior: "smooth" });
  const u = new SpeechSynthesisUtterance(ttsParas[ttsPos].textContent.replace(/\.\.\./g, ", "));
  u.lang = "fr-FR"; u.rate = 0.82; u.pitch = 0.95;
  const v = pickFrVoice(); if (v) u.voice = v;
  u.onend = () => { ttsPos++; setTimeout(speakNext, 700); };
  speechSynthesis.speak(u);
}
function startTTS() {
  ttsParas = $$("#script p");
  if (!ttsParas.length) return;
  ttsOn = true; ttsPos = 0;
  $("#ttsBtn").textContent = "⏸ Pause";
  speakNext();
}
function stopTTS() {
  ttsOn = false;
  speechSynthesis.cancel();
  $("#ttsBtn").textContent = "🔊 Voix";
  $$("#script p").forEach((p) => p.classList.remove("active", "read"));
}
$("#ttsBtn").addEventListener("click", () => (ttsOn ? stopTTS() : startTTS()));
if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = pickFrVoice;

/* ---------------- Minuteur + bols (Web Audio) ---------------- */
let audioCtx = null;
function bowl(freq = 196, dur = 4, gain = 0.6) {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const t = audioCtx.currentTime;
  const partials = [[1, 1], [2.76, 0.5], [5.4, 0.28], [8.9, 0.15]];
  partials.forEach(([mult, amp]) => {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "sine"; o.frequency.value = freq * mult;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain * amp, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(t); o.stop(t + dur);
  });
}

let timer = { running: false, total: 300, left: 300, id: null, interval: true };
function fmt(s) { return String((s / 60) | 0).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); }
function paintClock() { $("#timerClock").textContent = fmt(timer.left); }

$$("#timerDurRow .chip").forEach((c) =>
  c.addEventListener("click", () => {
    if (timer.running) return;
    $$("#timerDurRow .chip").forEach((x) => x.classList.remove("chip--on"));
    c.classList.add("chip--on");
    timer.total = timer.left = +c.dataset.min * 60;
    paintClock();
  })
);
$("#intervalSwitch").addEventListener("click", () => {
  timer.interval = !timer.interval;
  $("#intervalSwitch").classList.toggle("switch--on", timer.interval);
  $("#intervalSwitch").setAttribute("aria-checked", timer.interval);
});

function startTimer() {
  if (audioCtx?.state === "suspended") audioCtx.resume();
  bowl(196, 4, 0.6);
  timer.running = true;
  $("#timerToggle").textContent = "Arrêter";
  $("#timerToggle").classList.add("stop");
  const startMin = timer.total / 60;
  timer.id = setInterval(() => {
    timer.left--;
    paintClock();
    if (timer.interval && timer.left > 0 && timer.left % 60 === 0 && startMin >= 4)
      bowl(294, 2.4, 0.32);
    if (timer.left <= 0) {
      clearInterval(timer.id);
      bowl(174, 6, 0.7);
      recordSession(startMin);
      timer.running = false;
      timer.left = timer.total;
      $("#timerToggle").textContent = "Démarrer";
      $("#timerToggle").classList.remove("stop");
      setTimeout(paintClock, 1500);
    }
  }, 1000);
}
function stopTimer() {
  if (!timer.running) return;
  clearInterval(timer.id);
  timer.running = false;
  timer.left = timer.total;
  $("#timerToggle").textContent = "Démarrer";
  $("#timerToggle").classList.remove("stop");
  paintClock();
}
$("#timerToggle").addEventListener("click", () => (timer.running ? stopTimer() : startTimer()));
paintClock();

/* ---------------- Journal + série ---------------- */
let journalScore = 0;
$$("#moodFaces button").forEach((b) =>
  b.addEventListener("click", () => {
    $$("#moodFaces button").forEach((x) => x.classList.remove("sel"));
    b.classList.add("sel");
    journalScore = +b.dataset.score;
  })
);
const FACES = { 1: "😣", 2: "😕", 3: "😐", 4: "🙂", 5: "😌" };

$("#saveJournal").addEventListener("click", () => {
  if (!journalScore) { $("#moodFaces").animate([{ transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "none" }], { duration: 250 }); return; }
  const entries = store.get("journal", []);
  entries.unshift({ score: journalScore, note: $("#journalNote").value.trim(), date: Date.now() });
  store.set("journal", entries.slice(0, 60));
  $("#journalNote").value = "";
  $$("#moodFaces button").forEach((x) => x.classList.remove("sel"));
  journalScore = 0;
  renderHistory();
});

function renderHistory() {
  const box = $("#history");
  const entries = store.get("journal", []);
  if (!entries.length) { box.innerHTML = '<p class="empty">Tes notes apparaîtront ici.</p>'; return; }
  box.innerHTML = entries
    .map((e) => {
      const d = new Date(e.date).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
      return `<div class="history-item"><div class="hi-top"><span class="hi-face">${FACES[e.score]}</span><span class="hi-date">${d}</span></div>${e.note ? `<p class="hi-note">${e.note.replace(/</g, "&lt;")}</p>` : ""}</div>`;
    })
    .join("");
}

/* ---- Série de pratique ---- */
function recordSession(minutes) {
  const log = store.get("sessions", []);
  log.unshift({ date: Date.now(), minutes });
  store.set("sessions", log.slice(0, 200));
  updateStreak();
}
function updateStreak() {
  const log = store.get("sessions", []);
  const days = new Set(log.map((s) => new Date(s.date).toDateString()));
  let streak = 0;
  const d = new Date();
  // Tolère qu'aujourd'hui n'ait pas encore de séance.
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (days.has(d.toDateString())) { streak++; d.setDate(d.getDate() - 1); }
  $("#streakNum").textContent = streak;
}

/* ---------------- Init ---------------- */
setGreeting();
loadIntention();
renderHistory();
updateStreak();
