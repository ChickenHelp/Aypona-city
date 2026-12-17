/* =========================================================
   ⌘V — script.js
   - Boot screen (~2,4 s) avec messages cyclés
   - Compte localStorage (ID + tier + usage mensuel)
   - 4 licences avec quotas
   - Activation par code (démo)
   - Soumission Netlify Forms (account_id et tier inclus)
   ========================================================= */

(() => {
  "use strict";

  /* ============================================
     Constantes
     ============================================ */
  const STORAGE_KEY = "cmdv:account:v1";
  const MAX_LEN = 140;

  const REPLY = "La génération du projet est envoyée, en attente de soumission ou en cours de traitement. Une fois déployée, vous pourrez accéder à l'application en version alpha sur le store de l'OS Aypona.";

  const TIERS = {
    free: { id: "free", name: "Gratuite", quota: 1,  color: "#a1a1a8", price: "Inclus" },
    plus: { id: "plus", name: "Plus",     quota: 4,  color: "#60a5fa", price: "4,99 € / mois" },
    pro:  { id: "pro",  name: "Pro",      quota: 15, color: "#a78bfa", price: "14,99 € / mois" },
    max:  { id: "max",  name: "Max",      quota: 60, color: "#f472b6", price: "39,99 € / mois" }
  };

  // Les codes d'activation sont validés côté serveur via /api/redeem.
  // Aucune liste côté client : invisibles pour les visiteurs.

  // Messages cyclés du boot screen
  const BOOT_STEPS = [
    { text: "Connexion à Aypona OS",      delay: 0    },
    { text: "Synchronisation du compte",  delay: 700  },
    { text: "Vérification de la licence", delay: 1400 },
    { text: "Prêt",                       delay: 2000 }
  ];
  const BOOT_TOTAL = 2400; // ms avant fade out

  /* ============================================
     Utils
     ============================================ */
  const $ = (sel) => document.querySelector(sel);

  const currentMonth = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };

  const nextResetText = () => {
    const d = new Date();
    const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    return next.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  };

  /* ============================================
     Compte
     ============================================ */
  const ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars, sans I/O/0/1
  const generateId = () => {
    const arr = new Uint8Array(8);
    crypto.getRandomValues(arr);
    const chars = Array.from(arr).map((b) => ID_ALPHABET[b % ID_ALPHABET.length]);
    return `AY-${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}`;
  };

  const loadAccount = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const acc = JSON.parse(raw);
      // Sanity checks
      if (!acc.id || !TIERS[acc.tier]) return null;
      if (!acc.usage) acc.usage = {};
      return acc;
    } catch {
      return null;
    }
  };

  const saveAccount = (acc) => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(acc)); }
    catch (e) { console.warn("[⌘V] Sauvegarde compte impossible :", e); }
  };

  const getOrCreateAccount = () => {
    let acc = loadAccount();
    if (!acc) {
      acc = {
        id: generateId(),
        tier: "free",
        createdAt: new Date().toISOString(),
        usage: {}
      };
      saveAccount(acc);
      console.log("[⌘V] Nouveau compte créé :", acc.id);
    }
    return acc;
  };

  const getMonthlyUsage = (acc) => acc.usage[currentMonth()] || 0;

  const getRemaining = (acc) => {
    const tier = TIERS[acc.tier];
    return Math.max(0, tier.quota - getMonthlyUsage(acc));
  };

  const consumeQuota = (acc) => {
    const m = currentMonth();
    acc.usage[m] = (acc.usage[m] || 0) + 1;
    saveAccount(acc);
  };

  const setTier = (acc, tierId) => {
    if (!TIERS[tierId]) return false;
    acc.tier = tierId;
    saveAccount(acc);
    return true;
  };

  /* ============================================
     UI : account chip + panneau
     ============================================ */
  const refreshAccountUI = (acc) => {
    const tier = TIERS[acc.tier];
    const used = getMonthlyUsage(acc);
    const total = tier.quota;

    // Chip topbar
    $("#chip-id").textContent = acc.id;
    $("#chip-usage").textContent = `${used}/${total}`;
    $("#chip-dot").style.background = tier.color;
    $("#chip-dot").style.color = tier.color; // pour le glow shadow

    // Panneau
    $("#account-id-value").textContent = acc.id;

    const tierPill = $("#current-tier-display");
    tierPill.textContent = tier.name;
    tierPill.style.setProperty("--tier-color", tier.color);

    const usageFill = $("#usage-fill");
    const ratio = total > 0 ? Math.min(1, used / total) : 0;
    usageFill.style.width = `${ratio * 100}%`;
    usageFill.style.setProperty("--tier-color", tier.color);

    $("#usage-text").textContent = `${used}/${total}`;
    $("#reset-date").textContent = `Quota réinitialisé le ${nextResetText()}.`;

    // Marquer la carte du tier actuel
    document.querySelectorAll(".tier-card").forEach((card) => {
      card.classList.toggle("is-current", card.dataset.tier === acc.tier);
    });
  };

  const openPanel = () => {
    $("#panel-overlay").hidden = false;
    $("#panel").hidden = false;
    // Force reflow puis ajoute la classe pour transition
    requestAnimationFrame(() => {
      $("#panel-overlay").classList.add("is-open");
      $("#panel").classList.add("is-open");
    });
    document.body.style.overflow = "hidden";
  };

  const closePanel = () => {
    $("#panel-overlay").classList.remove("is-open");
    $("#panel").classList.remove("is-open");
    setTimeout(() => {
      $("#panel-overlay").hidden = true;
      $("#panel").hidden = true;
      document.body.style.overflow = "";
    }, 320);
  };

  /* ============================================
     Toast
     ============================================ */
  let toastTimer = null;
  const toast = (msg, ms = 2400) => {
    const el = $("#toast");
    el.textContent = msg;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add("is-visible"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove("is-visible");
      setTimeout(() => { el.hidden = true; }, 250);
    }, ms);
  };

  /* ============================================
     Chat helpers
     ============================================ */
  const thread = $("#thread");
  const chat = document.querySelector(".chat");

  const scrollToBottom = () => chat.scrollTo({ top: chat.scrollHeight, behavior: "smooth" });

  const appendUserMessage = (text) => {
    const article = document.createElement("article");
    article.className = "msg msg--user";
    article.innerHTML = `
      <div class="bubble"><p></p></div>
      <div class="avatar avatar--user" aria-hidden="true">U</div>
    `;
    article.querySelector("p").textContent = text;
    thread.appendChild(article);
    scrollToBottom();
  };

  const appendTypingIndicator = () => {
    const article = document.createElement("article");
    article.className = "msg msg--assistant";
    article.innerHTML = `
      <div class="avatar avatar--assistant" aria-hidden="true">⌘</div>
      <div class="bubble">
        <div class="typing" aria-label="En train d'écrire">
          <span></span><span></span><span></span>
        </div>
      </div>
    `;
    thread.appendChild(article);
    scrollToBottom();
    return article;
  };

  const appendAssistantBubble = () => {
    const article = document.createElement("article");
    article.className = "msg msg--assistant";
    article.innerHTML = `
      <div class="avatar avatar--assistant" aria-hidden="true">⌘</div>
      <div class="bubble">
        <p class="caret main"></p>
      </div>
    `;
    thread.appendChild(article);
    return article;
  };

  const appendQuotaExceeded = (acc) => {
    const tier = TIERS[acc.tier];
    const article = document.createElement("article");
    article.className = "msg msg--assistant";
    article.innerHTML = `
      <div class="avatar avatar--system" aria-hidden="true">!</div>
      <div class="bubble">
        <p>Vous avez atteint votre quota mensuel de la licence <strong>${tier.name}</strong>
        (${tier.quota} idée${tier.quota > 1 ? "s" : ""} par mois).</p>
        <p class="muted">Pour soumettre plus d'idées, passez à un plan supérieur sur l'App Store Aypona&nbsp;OS, ou attendez le ${nextResetText()}.</p>
        <button class="quota-cta" type="button">Voir les plans</button>
      </div>
    `;
    article.querySelector(".quota-cta").addEventListener("click", openPanel);
    thread.appendChild(article);
    scrollToBottom();
  };

  /* ============================================
     Effet machine à écrire
     ============================================ */
  const typewriter = (el, text, speed = 18) => new Promise((resolve) => {
    let i = 0;
    const tick = () => {
      el.textContent = text.slice(0, i++);
      scrollToBottom();
      if (i <= text.length) {
        const jitter = Math.random() * 14;
        setTimeout(tick, speed + jitter);
      } else {
        el.classList.remove("caret");
        resolve();
      }
    };
    tick();
  });

  /* ============================================
     Soumission Netlify Forms
     ============================================ */
  const submitToNetlify = async (idea, acc) => {
    const fd = new FormData();
    fd.append("form-name", "prompt_idee");
    fd.append("idee", idea);
    fd.append("account_id", acc.id);
    fd.append("tier", TIERS[acc.tier].name);
    fd.append("usage_month", currentMonth());
    fd.append("bot-field", "");

    const body = new URLSearchParams(fd).toString();
    console.log("[⌘V] POST → /", { idee: idea, account: acc.id, tier: acc.tier });

    try {
      const res = await fetch("/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body
      });
      console.log("[⌘V] Réponse Netlify :", res.status, res.statusText);
      if (!res.ok) console.warn("[⌘V] Statut non-2xx (normal en local).");
    } catch (err) {
      console.warn("[⌘V] Soumission impossible :", err);
    }
  };

  /* ============================================
     Boot screen
     ============================================ */
  const runBootScreen = () => new Promise((resolve) => {
    const status = $("#boot-status");
    BOOT_STEPS.forEach((step) => {
      setTimeout(() => {
        status.classList.add("is-fading");
        setTimeout(() => {
          status.textContent = step.text;
          status.classList.remove("is-fading");
        }, 200);
      }, step.delay);
    });

    setTimeout(() => {
      const boot = $("#boot");
      boot.classList.add("is-leaving");
      setTimeout(() => {
        boot.remove();
        resolve();
      }, 600);
    }, BOOT_TOTAL);
  });

  /* ============================================
     Composer (input + envoi)
     ============================================ */
  let busy = false;
  let account; // initialisé après boot

  const composer = $("#composer");
  const input = $("#input");
  const sendBtn = $("#send");
  const counter = $("#counter");

  const refreshComposer = () => {
    const len = input.value.length;
    counter.textContent = `${len}/${MAX_LEN}`;
    counter.classList.toggle("warn", len >= 110 && len < 135);
    counter.classList.toggle("danger", len >= 135);
    sendBtn.disabled = busy || input.value.trim().length === 0;
  };

  const autoresize = () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 160) + "px";
  };

  input.addEventListener("input", () => { refreshComposer(); autoresize(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!sendBtn.disabled) composer.requestSubmit();
    }
  });

  composer.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;

    const idea = input.value.trim();
    if (!idea) return;

    // Vérification quota AVANT consommation
    if (getRemaining(account) <= 0) {
      appendUserMessage(idea);
      input.value = "";
      autoresize();
      refreshComposer();
      // petite latence pour laisser apparaître le message user
      await new Promise((r) => setTimeout(r, 300));
      appendQuotaExceeded(account);
      return;
    }

    busy = true;
    sendBtn.disabled = true;

    appendUserMessage(idea);
    input.value = "";
    autoresize();
    refreshComposer();

    // Consommer le quota immédiatement (en cas de fermeture brutale on ne perd rien)
    consumeQuota(account);
    refreshAccountUI(account);

    // POST en arrière-plan
    const submission = submitToNetlify(idea, account);

    // Indicateur 3 points 2-3 s
    const typingNode = appendTypingIndicator();
    await new Promise((r) => setTimeout(r, 2000 + Math.random() * 1000));
    await submission;

    // Réponse
    typingNode.remove();
    const bubbleEl = appendAssistantBubble();
    const mainP = bubbleEl.querySelector("p.main");
    await typewriter(mainP, REPLY, 18);

    // Suffixe quota
    const remaining = getRemaining(account);
    const tier = TIERS[account.tier];
    const sub = document.createElement("p");
    sub.className = "muted";
    sub.style.marginTop = "10px";
    if (remaining > 0) {
      sub.textContent = `Il vous reste ${remaining} idée${remaining > 1 ? "s" : ""} ce mois-ci sur la licence ${tier.name}.`;
    } else {
      sub.innerHTML = `Vous avez utilisé toutes vos idées ce mois-ci. Quota réinitialisé le ${nextResetText()}.`;
    }
    bubbleEl.querySelector(".bubble").appendChild(sub);
    scrollToBottom();

    busy = false;
    refreshComposer();
    input.focus();
  });

  /* ============================================
     Panneau : ouvertures, fermetures, copie, achat, redeem
     ============================================ */
  $("#account-chip").addEventListener("click", openPanel);
  $("#panel-close").addEventListener("click", closePanel);
  $("#panel-overlay").addEventListener("click", closePanel);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("#panel").hidden) closePanel();
  });

  $("#account-id-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(account.id);
      toast("Identifiant copié");
    } catch {
      toast("Impossible de copier");
    }
  });

  document.querySelectorAll(".btn-tier[data-buy]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tierId = btn.dataset.buy;
      const tier = TIERS[tierId];
      toast(`Disponible sur l'App Store Aypona OS · Licence ${tier.name}`, 3200);
    });
  });

  // Activation par code
  const redeemInput = $("#redeem-input");
  const redeemBtn = $("#redeem-btn");
  const redeemFeedback = $("#redeem-feedback");

  const showRedeemFeedback = (text, type) => {
    redeemFeedback.textContent = text;
    redeemFeedback.className = "redeem-feedback " + (type === "success" ? "is-success" : "is-error");
    redeemFeedback.hidden = false;
  };

  redeemBtn.addEventListener("click", async () => {
    const code = redeemInput.value.trim().toUpperCase();
    if (!code) {
      showRedeemFeedback("Veuillez saisir un code.", "error");
      return;
    }

    redeemBtn.disabled = true;
    const originalLabel = redeemBtn.textContent;
    redeemBtn.textContent = "Vérification…";
    redeemFeedback.hidden = true;

    try {
      const res = await fetch("/os/apps/cmdv/api/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          accountId: account.id,
          currentTier: account.tier
        })
      });

      let data = {};
      try { data = await res.json(); } catch {}

      if (res.ok && data.ok && data.tier) {
        const tierId = data.tier;
        setTier(account, tierId);
        refreshAccountUI(account);
        redeemInput.value = "";
        showRedeemFeedback(
          `Licence ${TIERS[tierId].name} activée. Bienvenue.`,
          "success"
        );
        toast(`Licence ${TIERS[tierId].name} activée`, 2400);
        return;
      }

      // Erreurs
      if (res.status === 409 || data.error === "already_used") {
        showRedeemFeedback(
          "Ce code a déjà été utilisé.",
          "error"
        );
      } else if (data.error === "no_upgrade") {
        const granted = TIERS[data.grantedTier];
        const grantedName = granted ? granted.name : "ce niveau";
        showRedeemFeedback(
          `Votre licence est déjà supérieure ou égale à ${grantedName}. Code non consommé.`,
          "error"
        );
      } else if (res.status === 400 || data.error === "invalid_code") {
        showRedeemFeedback("Code invalide.", "error");
      } else if (res.status === 503 || data.error === "store_unavailable") {
        showRedeemFeedback(
          "Service d'activation indisponible. Réessayez dans un instant.",
          "error"
        );
      } else if (res.status === 404) {
        // Fonction non déployée (dev local sans netlify-cli, par exemple)
        showRedeemFeedback(
          "Service d'activation introuvable. Disponible uniquement en production.",
          "error"
        );
      } else {
        showRedeemFeedback(
          "Erreur inattendue. Réessayez plus tard.",
          "error"
        );
      }
    } catch (err) {
      console.warn("[⌘V] Redeem fetch error:", err);
      showRedeemFeedback(
        "Connexion impossible. Vérifiez votre réseau.",
        "error"
      );
    } finally {
      redeemBtn.disabled = false;
      redeemBtn.textContent = originalLabel;
    }
  });

  redeemInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); redeemBtn.click(); }
  });

  /* ============================================
     Init
     ============================================ */
  (async () => {
    await runBootScreen();
    account = getOrCreateAccount();
    refreshAccountUI(account);
    refreshComposer();
    autoresize();
    // Focus seulement sur desktop pour ne pas faire surgir le clavier mobile
    if (window.matchMedia("(min-width: 768px)").matches) {
      input.focus();
    }
  })();
})();
