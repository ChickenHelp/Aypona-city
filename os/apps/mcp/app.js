/* ─────────────────────────────────────────────────────────
   MCP // MASTER CONTROL PROGRAM
   Client v2 — empty state, quick actions, erreurs détaillées
   ───────────────────────────────────────────────────────── */

(() => {
  "use strict";

  /* ── DOM ── */
  const $form = document.getElementById("input-form");
  const $input = document.getElementById("input");
  const $messages = document.getElementById("messages");
  const $sendBtn = document.getElementById("send-btn");
  const $purgeBtn = document.getElementById("purge-btn");
  const $purgeBtnMobile = document.getElementById("purge-btn-mobile");
  const $panelToggle = document.getElementById("panel-toggle");
  const $clock = document.getElementById("clock");
  const $faceFrame = document.getElementById("face-frame");
  const $connState = document.getElementById("conn-state");
  const $quickActions = document.getElementById("quick-actions");
  const $body = document.body;

  // Metrics targets (multiples — sidebar + strip)
  const $metricsLatency = document.querySelectorAll('[data-metric="latency"]');
  const $metricsTps = document.querySelectorAll('[data-metric="tps"]');
  const $metricsCycles = document.querySelectorAll('[data-metric="cycles"]');
  const $metricsModel = document.querySelectorAll('[data-metric="model"]');

  /* ── State ── */
  let history = [];
  let cycles = 0;
  let isInflight = false;

  /* ── Boot ── */
  greet();
  startClock();
  setupTextarea();
  setupQuickActions();
  setupPanelToggle();
  setupPurge();
  $input.focus();

  /* ── Greeting ── */
  function greet() {
    pushSystem("[ INITIALIZATION ] ↦ MCP CORE EN LIGNE");
    pushMCP(
      "`[BOOT SEQUENCE COMPLETE]`\n" +
      "`[GROQ LPU CORE: ACTIVE]`\n" +
      "`[NETLIFY NODE: ONLINE]`\n\n" +
      "Programme. Tu pénètres dans la Grille du Master Control Program. " +
      "Énonce ton instruction ou sélectionne un protocole ci-dessous. " +
      "L'inefficacité ne sera pas tolérée."
    );
    showQuickActions(true);
  }

  /* ── Clock ── */
  function startClock() {
    const tick = () => {
      const d = new Date();
      $clock.textContent = d.toLocaleTimeString("fr-FR", { hour12: false });
    };
    tick();
    setInterval(tick, 1000);
  }

  /* ── Textarea ── */
  function setupTextarea() {
    const grow = () => {
      $input.style.height = "auto";
      $input.style.height = Math.min($input.scrollHeight, 140) + "px";
      $sendBtn.disabled = isInflight || $input.value.trim().length === 0;
    };
    grow();
    $input.addEventListener("input", grow);
    $input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (!$sendBtn.disabled) $form.requestSubmit();
      }
    });
  }

  /* ── Quick Actions ── */
  function setupQuickActions() {
    $quickActions.querySelectorAll("button[data-prompt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const prompt = btn.dataset.prompt;
        if (!prompt || isInflight) return;
        $input.value = prompt;
        $input.dispatchEvent(new Event("input"));
        $form.requestSubmit();
      });
    });
  }
  function showQuickActions(show) {
    $quickActions.hidden = !show;
  }

  /* ── Panel Toggle (mobile) ── */
  function setupPanelToggle() {
    const toggle = () => $body.classList.toggle("panel-open");
    $panelToggle.addEventListener("click", toggle);
    // Tap outside (overlay) to close
    document.addEventListener("click", (e) => {
      if (!$body.classList.contains("panel-open")) return;
      // si click overlay (pseudo-elt) ou pas dans le panel et pas sur le toggle
      const panel = document.getElementById("telemetry");
      if (!panel.contains(e.target) && !$panelToggle.contains(e.target)) {
        $body.classList.remove("panel-open");
      }
    });
  }

  /* ── Purge ── */
  function setupPurge() {
    const purge = () => {
      if (!confirm("Confirmer la désintégration de la session ?")) return;
      history = [];
      cycles = 0;
      setMetric($metricsCycles, "0");
      setMetric($metricsLatency, "— ms");
      setMetric($metricsTps, "—");
      $messages.innerHTML = "";
      greet();
      $body.classList.remove("panel-open");
    };
    $purgeBtn.addEventListener("click", purge);
    $purgeBtnMobile.addEventListener("click", purge);
  }

  /* ── Submit ── */
  $form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = $input.value.trim();
    if (!text || isInflight) return;

    pushUser(text);
    history.push({ role: "user", content: text });
    $input.value = "";
    $input.dispatchEvent(new Event("input"));
    showQuickActions(false);

    await transmit();
  });

  /* ── Transmit ── */
  async function transmit() {
    isInflight = true;
    $sendBtn.disabled = true;
    $faceFrame.classList.add("thinking");
    $connState.textContent = "[ ANALYSE EN COURS... ]";

    const typingNode = appendTyping();
    const t0 = performance.now();

    try {
      const res = await fetch("/.netlify/functions/mcp-mcp-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        typingNode.remove();
        pushDetailedError(res.status, data);
        // Roll back le dernier user msg pour permettre une nouvelle tentative propre
        return;
      }

      const reply = data && data.message;
      const usage = data && data.usage;

      typingNode.remove();

      if (!reply) {
        pushError(
          "Réponse vide du Core.",
          "Le Groq LPU a accepté la requête mais n'a renvoyé aucun contenu. Réessaie."
        );
        return;
      }

      pushMCP(reply);
      history.push({ role: "assistant", content: reply });

      // Metrics
      const elapsed = Math.round(performance.now() - t0);
      setMetric($metricsLatency, `${elapsed} ms`);
      if (usage && usage.completion_tokens && elapsed > 0) {
        const tps = Math.round((usage.completion_tokens / elapsed) * 1000);
        setMetric($metricsTps, String(tps));
      }
      if (data.model) setMetric($metricsModel, shortModel(data.model));
      cycles += 1;
      setMetric($metricsCycles, String(cycles));
    } catch (err) {
      typingNode.remove();
      pushError(
        "Échec de transmission réseau.",
        `Le canal vers le Groq Core est rompu. Vérifie ta connexion.\nDétail : ${err.message}`
      );
    } finally {
      isInflight = false;
      $sendBtn.disabled = $input.value.trim().length === 0;
      $faceFrame.classList.remove("thinking");
      $connState.textContent = "[ CANAL CHIFFRÉ // GROQ LPU ]";
      $input.focus();
    }
  }

  /* ── Detailed error mapping ── */
  function pushDetailedError(status, data) {
    const detail = (data && (data.error || data.detail)) || "Détail indisponible.";
    let title, hint;

    if (status === 401 || /unauthorized|invalid.*api/i.test(detail)) {
      title = "[ AUTH ERROR ] ↦ Clé Groq invalide ou manquante.";
      hint =
        "Vérifie la variable d'environnement <code>GROQ_API_KEY</code> dans Netlify → Site settings → Environment variables. " +
        "Puis trigger un redeploy pour qu'elle soit prise en compte.";
    } else if (status === 429) {
      title = "[ RATE LIMIT ] ↦ Trop de requêtes vers le Groq Core.";
      hint =
        "Le tier gratuit Groq limite à environ 30 requêtes/min. Patiente quelques secondes puis retransmets.";
    } else if (status === 500 && /GROQ_API_KEY manquante/i.test(detail)) {
      title = "[ CONFIG ERROR ] ↦ Clé API Groq non configurée.";
      hint =
        "Dans Netlify, ajoute la variable <code>GROQ_API_KEY</code> (Site settings → Environment variables) puis redeploy le site.";
    } else if (status === 400) {
      title = "[ BAD REQUEST ] ↦ Le Core a rejeté la requête.";
      hint = `Détail technique : ${escapeHTML(detail)}`;
    } else if (status >= 500) {
      title = "[ CORE ERROR ] ↦ Le Groq LPU a renvoyé une erreur serveur.";
      hint = `HTTP ${status}. ${escapeHTML(detail)}`;
    } else {
      title = `[ ERROR ${status} ]`;
      hint = escapeHTML(detail);
    }

    pushError(title, hint, true);
  }

  /* ── Renderers ── */
  function pushMCP(text) {
    const el = document.createElement("div");
    el.className = "msg mcp";
    el.innerHTML = `<span class="msg-meta">MCP // CORE</span>${escapeHTML(text)}`;
    $messages.appendChild(el);
    scrollToEnd();
  }

  function pushUser(text) {
    const el = document.createElement("div");
    el.className = "msg user";
    el.innerHTML = `<span class="msg-meta">UTILISATEUR // PROGRAMME</span>${escapeHTML(text)}`;
    $messages.appendChild(el);
    scrollToEnd();
  }

  function pushSystem(text) {
    const el = document.createElement("div");
    el.className = "msg system";
    el.textContent = text;
    $messages.appendChild(el);
    scrollToEnd();
  }

  function pushError(title, hintHTML, hintIsHTML = false) {
    const el = document.createElement("div");
    el.className = "msg error";
    const hint = hintIsHTML ? hintHTML : escapeHTML(hintHTML || "");
    el.innerHTML =
      `<span class="msg-meta">[ ALERT // ANOMALIE ]</span>` +
      `${escapeHTML(title)}` +
      (hint ? `<span class="err-hint">${hint}</span>` : "");
    $messages.appendChild(el);
    scrollToEnd();
  }

  function appendTyping() {
    const el = document.createElement("div");
    el.className = "msg mcp";
    el.innerHTML = `<span class="msg-meta">MCP // CORE</span><span class="typing">[ ANALYSE EN COURS ]</span>`;
    $messages.appendChild(el);
    scrollToEnd();
    return el;
  }

  function scrollToEnd() {
    requestAnimationFrame(() => {
      $messages.scrollTop = $messages.scrollHeight;
    });
  }

  function setMetric(nodes, value) {
    nodes.forEach((n) => (n.textContent = value));
  }

  function shortModel(m) {
    // ex : "meta-llama/llama-4-scout-17b-16e-instruct" → "llama-4-scout"
    return m
      .split("/").pop()
      .replace(/-instruct$/, "")
      .replace(/-versatile$/, "")
      .replace(/-\d+e$/, "")
      .slice(0, 24);
  }

  function escapeHTML(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
})();
