/* AyArt — Génération d'images IA · Aypona OS */
(() => {
  "use strict";

  // ---------- État ----------
  const STYLES = [
    { id: "", label: "Aucun" },
    { id: "photorealistic, ultra detailed, 8k", label: "📷 Photoréaliste" },
    { id: "anime style, vibrant, cel shading", label: "🌸 Anime" },
    { id: "3d render, octane, soft lighting", label: "🧊 3D" },
    { id: "oil painting, textured brush strokes", label: "🎨 Peinture" },
    { id: "cyberpunk, neon, futuristic", label: "🌃 Cyberpunk" },
    { id: "watercolor, soft pastel, paper texture", label: "💧 Aquarelle" },
    { id: "pixel art, 16-bit, retro game", label: "👾 Pixel art" },
    { id: "minimalist, clean, flat design", label: "◻️ Minimaliste" },
    { id: "epic fantasy, cinematic, dramatic light", label: "🐉 Fantasy" },
    { id: "low poly, geometric, vibrant colors", label: "🔺 Low poly" },
  ];

  const state = {
    style: "",
    format: "1024x1024",
    ratioClass: "",
    model: "flux",
    current: null, // { url, prompt, model, format, seed }
  };

  const LS = {
    gallery: "ayart.gallery",
    fav: "ayart.fav",
  };

  // ---------- Helpers ----------
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v.slice(0, 60))); } catch {} };

  let toastT;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove("show"), 2200);
  }

  // ---------- Chips de style ----------
  const chipsEl = $("#chips");
  STYLES.forEach((s, i) => {
    const c = document.createElement("div");
    c.className = "chip" + (i === 0 ? " on" : "");
    c.textContent = s.label;
    c.dataset.id = s.id;
    c.addEventListener("click", () => {
      $$("#chips .chip").forEach((x) => x.classList.remove("on"));
      c.classList.add("on");
      state.style = s.id;
    });
    chipsEl.appendChild(c);
  });

  // ---------- Format ----------
  $$("#seg-fmt button").forEach((b) => {
    b.addEventListener("click", () => {
      $$("#seg-fmt button").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      state.format = b.dataset.fmt;
      state.ratioClass = b.dataset.r || "";
      const stage = $("#stage");
      stage.classList.remove("r916", "r169");
      if (state.ratioClass) stage.classList.add(state.ratioClass);
    });
  });

  // ---------- Modèle ----------
  $("#model").addEventListener("change", (e) => { state.model = e.target.value; });

  // ---------- Génération ----------
  async function enhancePrompt(raw) {
    try {
      const res = await fetch("/.netlify/functions/ayart-enhance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: raw, style: state.style }),
      });
      if (!res.ok) throw new Error("enhance");
      const data = await res.json();
      return data.enhanced || raw;
    } catch {
      toast("IA indispo — prompt brut utilisé");
      return raw;
    }
  }

  function buildUrl(prompt, seed) {
    const [w, h] = state.format.split("x");
    const q = new URLSearchParams({
      prompt, model: state.model, width: w, height: h, seed: String(seed),
    });
    return `/.netlify/functions/ayart-image?${q}`;
  }

  function setLoading(on, msg) {
    const stage = $("#stage");
    const ph = $("#ph");
    if (on) {
      ph.classList.add("hide");
      stage.querySelector("img")?.remove();
      stage.querySelector(".shimmer")?.remove();
      stage.querySelector(".spin")?.remove();
      stage.querySelector(".loadtxt")?.remove();
      const sh = document.createElement("div"); sh.className = "shimmer";
      const sp = document.createElement("div"); sp.className = "spin";
      const lt = document.createElement("div"); lt.className = "loadtxt"; lt.textContent = msg || "Génération…";
      stage.append(sh, sp, lt);
      setActions(false);
    } else {
      stage.querySelector(".shimmer")?.remove();
      stage.querySelector(".spin")?.remove();
      stage.querySelector(".loadtxt")?.remove();
    }
  }

  function showImage(url) {
    const stage = $("#stage");
    $("#ph").classList.add("hide");
    let img = stage.querySelector("img");
    if (!img) { img = document.createElement("img"); stage.appendChild(img); }
    img.src = url;
  }

  function setActions(on) {
    ["#act-dl", "#act-regen", "#act-fav", "#act-zoom"].forEach((s) => { $(s).disabled = !on; });
    refreshFavBtn();
  }

  async function generate(reuseSeed) {
    const raw = $("#prompt").value.trim();
    if (!raw) { toast("Écris une description d'abord ✍️"); return; }

    $("#go").disabled = true;
    const useEnhance = $("#enhance").checked;
    setLoading(true, useEnhance ? "Optimisation du prompt…" : "Génération…");

    let prompt = raw;
    if (useEnhance) prompt = await enhancePrompt(raw);       // l'IA intègre déjà le style
    else if (state.style) prompt = `${raw}, ${state.style}`; // sinon on ajoute le style

    setLoading(true, "Création de l'image…");
    const seed = reuseSeed != null ? reuseSeed : Math.floor(Math.random() * 1e9);
    const url = buildUrl(prompt, seed);

    try {
      const res = await fetch(url);
      if (!res.ok) {
        let msg = "Échec de génération — réessaie";
        try { const j = await res.json(); if (j.error) msg = j.error; } catch {}
        throw new Error(msg);
      }
      const blob = await res.blob();
      const view = URL.createObjectURL(blob);
      setLoading(false);
      showImage(view);
      const item = { url, prompt: raw, finalPrompt: prompt, model: state.model, format: state.format, ratio: state.ratioClass, seed, ts: Date.now() };
      state.current = { ...item, view };
      setActions(true);
      addToGallery(item);
    } catch (e) {
      setLoading(false);
      $("#ph").classList.remove("hide");
      toast(String(e.message).slice(0, 90));
    } finally {
      $("#go").disabled = false;
    }
  }

  $("#go").addEventListener("click", () => generate());
  $("#act-regen").addEventListener("click", () => generate()); // nouveau seed

  // ---------- Téléchargement ----------
  async function download(url) {
    try {
      toast("Téléchargement…");
      const r = await fetch(url);
      const b = await r.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `ayart-${Date.now()}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch {
      window.open(url, "_blank");
    }
  }
  $("#act-dl").addEventListener("click", () => state.current && download(state.current.url));

  // ---------- Favoris ----------
  function isFav(url) { return load(LS.fav).some((x) => x.url === url); }
  function refreshFavBtn() {
    const b = $("#act-fav");
    if (state.current && isFav(state.current.url)) b.classList.add("on");
    else b.classList.remove("on");
  }
  $("#act-fav").addEventListener("click", () => {
    if (!state.current) return;
    let fav = load(LS.fav);
    if (isFav(state.current.url)) {
      fav = fav.filter((x) => x.url !== state.current.url);
      toast("Retiré des favoris");
    } else {
      fav.unshift(state.current);
      toast("Ajouté aux favoris ♥");
    }
    save(LS.fav, fav);
    refreshFavBtn();
    renderGrids();
  });

  // ---------- Galerie ----------
  function addToGallery(item) {
    const g = load(LS.gallery);
    g.unshift(item);
    save(LS.gallery, g);
    renderGrids();
  }

  function renderGrids() {
    renderGrid($("#grid-gallery"), load(LS.gallery), $("#empty-gallery"));
    renderGrid($("#grid-fav"), load(LS.fav), $("#empty-fav"));
  }

  function renderGrid(grid, items, emptyEl) {
    grid.innerHTML = "";
    if (!items.length) { emptyEl.classList.remove("hide"); return; }
    emptyEl.classList.add("hide");
    items.forEach((it) => {
      const d = document.createElement("div");
      d.className = "gitem";
      const img = document.createElement("img");
      img.loading = "lazy"; img.src = it.url;
      d.appendChild(img);
      if (isFav(it.url)) {
        const f = document.createElement("div");
        f.className = "gfav";
        f.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7-4.5-9.5-9A5 5 0 0112 5a5 5 0 019.5 7c-2.5 4.5-9.5 9-9.5 9z"/></svg>';
        d.appendChild(f);
      }
      d.addEventListener("click", () => openLightbox(it));
      grid.appendChild(d);
    });
  }

  // ---------- Lightbox ----------
  function openLightbox(it) {
    const lb = document.createElement("div");
    lb.className = "lb";
    const favOn = isFav(it.url);
    lb.innerHTML = `
      <button class="lbclose">&times;</button>
      <img src="${it.url}" alt="">
      <div class="lbbar">
        <button class="lbbtn" data-a="dl">⬇ Télécharger</button>
        <button class="lbbtn" data-a="fav">${favOn ? "♥ Favori" : "♡ Favori"}</button>
      </div>`;
    lb.addEventListener("click", (e) => {
      if (e.target === lb || e.target.classList.contains("lbclose")) lb.remove();
    });
    lb.querySelector('[data-a="dl"]').addEventListener("click", () => download(it.url));
    lb.querySelector('[data-a="fav"]').addEventListener("click", (e) => {
      let fav = load(LS.fav);
      if (isFav(it.url)) { fav = fav.filter((x) => x.url !== it.url); e.target.textContent = "♡ Favori"; toast("Retiré des favoris"); }
      else { fav.unshift(it); e.target.textContent = "♥ Favori"; toast("Ajouté aux favoris ♥"); }
      save(LS.fav, fav); renderGrids(); refreshFavBtn();
    });
    document.body.appendChild(lb);
  }
  $("#act-zoom").addEventListener("click", () => state.current && openLightbox(state.current));

  // ---------- Onglets ----------
  $$(".tabbar button").forEach((b) => {
    b.addEventListener("click", () => {
      $$(".tabbar button").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      const v = b.dataset.view;
      $("#view-create").classList.toggle("hide", v !== "create");
      $("#view-gallery").classList.toggle("hide", v !== "gallery");
      $("#view-fav").classList.toggle("hide", v !== "fav");
      if (v !== "create") renderGrids();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  // Entrée pour générer (Ctrl/Cmd + Entrée)
  $("#prompt").addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") generate();
  });

  // ---------- Bridge Aypona OS (optionnel) ----------
  window.addEventListener("message", (e) => {
    const d = e.data || {};
    if (d.type === "APP_PING" || d.type === "AYPONA_PING") {
      e.source?.postMessage({ type: "APP_PONG", app: "ayart" }, "*");
    }
  });
  try { window.parent?.postMessage({ type: "APP_READY", app: "ayart" }, "*"); } catch {}

  renderGrids();
})();
