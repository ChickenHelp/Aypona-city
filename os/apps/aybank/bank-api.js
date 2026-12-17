// bank-api.js — client de la Banque Aypona (à charger AVANT le script du jeu)
// Expose window.AyBank + handshake postMessage avec Aypona OS (parent iframe).
// Sans credentials → AyBank.enabled === false → le jeu reste en mode local.
(function () {
  "use strict";

  const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

  const cfg = {
    base: window.AYPONA_BANK_API || "/os/apps/aybank/api/bank",
    operator: null, token: null, host: null,
  };

  // origine du parent Aypona OS (pour les messages sortants + validation entrante)
  function hostOrigin() {
    if (cfg.host)            { try { return new URL(cfg.host).origin; } catch {} }
    if (document.referrer)   { try { return new URL(document.referrer).origin; } catch {} }
    return "*";
  }

  function readCreds() {
    const u = new URLSearchParams(location.search);
    cfg.operator = window.AYPONA_OPERATOR || u.get("op")   || u.get("operator") || lsGet("aypona_op")    || null;
    cfg.token    = window.AYPONA_TOKEN    || u.get("token") || u.get("tk")       || lsGet("aypona_token") || null;
    cfg.host     = window.AYPONA_HOST     || u.get("host")  || cfg.host          || null;
  }

  function post(msg) {
    try { if (window.parent && window.parent !== window) window.parent.postMessage(msg, hostOrigin()); } catch {}
  }
  function notifyState(state) { post({ type: "aypona-bank-state", state }); }

  // réception des credentials depuis Aypona OS
  window.addEventListener("message", (e) => {
    const d = e.data || {};
    if (d.type !== "aypona-auth") return;
    const ho = hostOrigin();
    if (ho !== "*" && e.origin !== ho) return; // n'accepte l'auth que du host attendu
    if (d.operator) window.AYPONA_OPERATOR = d.operator;
    if (d.token)    window.AYPONA_TOKEN    = d.token;
    if (d.host)     cfg.host = d.host;
    readCreds();
    window.dispatchEvent(new CustomEvent("aybank:auth", { detail: { operator: cfg.operator } }));
  });

  async function call(action, payload) {
    const r = await fetch(cfg.base, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Aypona-Operator": cfg.operator || "",
        "Authorization": "Bearer " + (cfg.token || ""),
      },
      body: JSON.stringify({ action, ...(payload || {}) }),
    });
    let j = {};
    try { j = await r.json(); } catch {}
    if (!r.ok || !j.ok) throw new Error(j.error || "HTTP " + r.status);
    if (j.state) notifyState(j.state); // l'OS peut refléter le solde ailleurs
    return j;
  }

  window.AyBank = {
    get enabled() { return !!cfg.token; }, // le token (JWT) suffit ; l'id vient du "sub"
    creds() { return { operator: cfg.operator, hasToken: !!cfg.token }; },
    async state() { return (await call("state")).state; },
    async convert(amount) { return (await call("convert", { amount })).state; },
    async deposit(amount) { return (await call("deposit", { amount })).state; },
    async withdraw(amount) { return (await call("withdraw", { amount })).state; },
    async buyBluesn0w() { const j = await call("buyBluesn0w"); return { state: j.state, code: j.code, charged: j.charged }; },
  };

  readCreds();

  // handshake : on annonce au parent qu'on est prêt, jusqu'à recevoir les creds
  if (window.parent && window.parent !== window) {
    let tries = 0;
    const ping = () => {
      if (!window.AyBank.enabled && tries++ < 12) { post({ type: "aypona-ready" }); setTimeout(ping, 300); }
    };
    if (document.readyState === "complete") ping();
    else window.addEventListener("load", ping);
  }
})();
