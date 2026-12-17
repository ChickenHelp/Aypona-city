/**
 * app.js — bootstrap. Wires every module together and owns the
 * single state object that gets persisted to localStorage.
 */

import { storage } from "./storage.js";
import { initDashboard } from "./dashboard.js";
import { initChat } from "./chat.js";
import { initMaps } from "./maps.js";
import { initTraining } from "./training.js";
import {
  awardXp,
  renderHeaderRank,
  renderLadder,
  getCurrentTier,
  getNextTier,
} from "./gamification.js";

/* ------------------ State ------------------ */
const state = storage.load();
const persist = () => storage.save(state);

/* ------------------ Boot ------------------ */
document.addEventListener("DOMContentLoaded", () => {
  initTabs();
  initDashboard({
    state,
    onChange: persist,
    onSave: () => {
      const result = awardXp(state, 5, "Profile saved");
      persist();
      paintRank(result.rankedUp);
      paintProgressTab();
      toast(`+5 XP // PROFILE SAVED`);
      if (result.rankedUp) {
        toast(`★ RANK UP: ${result.newTier.name.toUpperCase()}`, { hold: 4000 });
      }
    },
  });

  initChat({
    state,
    onAskComplete: () => {
      state.progression.questions += 1;
      const result = awardXp(state, 3, "Coach question");
      persist();
      paintRank(result.rankedUp);
      paintProgressTab();
      if (result.rankedUp) {
        toast(`★ RANK UP: ${result.newTier.name.toUpperCase()}`, { hold: 4000 });
      }
    },
  });

  initMaps({
    state,
    onGenerate: (count) => {
      state.progression.strats += count;
      const result = awardXp(state, 4, "Strats generated");
      persist();
      paintRank(result.rankedUp);
      paintProgressTab();
      if (result.rankedUp) {
        toast(`★ RANK UP: ${result.newTier.name.toUpperCase()}`, { hold: 4000 });
      }
    },
  });

  initTraining({
    onGenerate: () => {
      state.progression.sessions += 1;
      const result = awardXp(state, 6, "Training built");
      persist();
      paintRank(result.rankedUp);
      paintProgressTab();
      if (result.rankedUp) {
        toast(`★ RANK UP: ${result.newTier.name.toUpperCase()}`, { hold: 4000 });
      }
    },
  });

  initSettings();
  paintRank(false);
  paintProgressTab();
});

/* ------------------ Tabs ------------------ */
function initTabs() {
  const tabs = document.querySelectorAll(".tab");
  const panels = document.querySelectorAll(".tab-panel");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const id = tab.dataset.tab;
      tabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle("is-active", active);
        t.setAttribute("aria-selected", String(active));
      });
      panels.forEach((p) => p.classList.toggle("is-active", p.dataset.panel === id));
    });
  });
}

/* ------------------ Settings ------------------ */
function initSettings() {
  const keyInput = document.getElementById("openai-key");
  const saveBtn  = document.getElementById("btn-save-key");
  const clearBtn = document.getElementById("btn-clear-key");
  const resetBtn = document.getElementById("btn-reset");

  // Mask but show that a key is saved
  keyInput.placeholder = state.apiKey
    ? `sk-•••••••••• (saved)`
    : "sk-... (optional, stored locally)";

  saveBtn.addEventListener("click", () => {
    const v = keyInput.value.trim();
    if (!v.startsWith("sk-")) {
      toast("// INVALID KEY FORMAT");
      return;
    }
    state.apiKey = v;
    persist();
    keyInput.value = "";
    keyInput.placeholder = `sk-•••••••••• (saved)`;
    toast("// OPENAI KEY SAVED");
  });

  clearBtn.addEventListener("click", () => {
    state.apiKey = "";
    persist();
    keyInput.value = "";
    keyInput.placeholder = "sk-... (optional, stored locally)";
    toast("// OPENAI KEY CLEARED");
  });

  resetBtn.addEventListener("click", () => {
    if (!confirm("Wipe all saved data — profile, XP, history? This cannot be undone.")) return;
    storage.reset();
    location.reload();
  });
}

/* ------------------ Header rank paint ------------------ */
function paintRank(rankedUp) {
  const badge = document.getElementById("rank-badge");
  if (rankedUp) badge.dataset.rankedUp = "1";
  renderHeaderRank({
    xpFill:    document.getElementById("xp-fill"),
    xpCurrent: document.getElementById("xp-current"),
    xpTarget:  document.getElementById("xp-target"),
    rankIcon:  document.getElementById("rank-icon"),
    rankName:  document.getElementById("rank-name"),
    badge,
  }, state.progression.xp);
}

/* ------------------ Progress tab paint ------------------ */
function paintProgressTab() {
  const ladder = document.getElementById("rank-ladder");
  if (ladder) renderLadder(ladder, state.progression.xp);
  document.getElementById("stat-sessions").textContent  = state.progression.sessions;
  document.getElementById("stat-questions").textContent = state.progression.questions;
  document.getElementById("stat-strats").textContent    = state.progression.strats;
  document.getElementById("stat-total-xp").textContent  = state.progression.totalXp;
}

/* ------------------ Toast ------------------ */
function toast(message, { hold = 2200 } = {}) {
  const stack = document.getElementById("toast-stack");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.classList.add("is-leaving");
    setTimeout(() => el.remove(), 220);
  }, hold);
}
