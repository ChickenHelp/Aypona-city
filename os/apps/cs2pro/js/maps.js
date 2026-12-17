/**
 * maps.js — map strategy tab controller.
 */

import { generateMapStrats } from "./ai.js";

export function initMaps({ state, onGenerate }) {
  const mapSelect  = document.getElementById("map-select");
  const sideSelect = document.getElementById("map-side");
  const button     = document.getElementById("btn-generate-strats");
  const output     = document.getElementById("map-output");

  // Sync default
  mapSelect.value = state.profile.map;

  button.addEventListener("click", () => {
    const map  = mapSelect.value;
    const side = sideSelect.value;
    state.profile.map = map;

    const strats = generateMapStrats({ map, side });
    renderStrats(output, strats, { map, side });
    onGenerate?.(strats.length);
  });
}

function renderStrats(container, strats, { map, side }) {
  container.innerHTML = "";
  if (!strats.length) {
    container.innerHTML = `<div class="empty-state"><span class="empty-state__glyph">▱▱▱</span><p>No data.</p></div>`;
    return;
  }

  const header = document.createElement("div");
  header.className = "section-title";
  header.style.marginBottom = "8px";
  header.innerHTML = `${escapeHtml(map.toUpperCase())} :: ${escapeHtml(side.toUpperCase())}-SIDE PLAYBOOK`;
  container.appendChild(header);

  strats.forEach((s, i) => {
    const card = document.createElement("article");
    card.className = "strat-card";
    card.style.animationDelay = `${i * 80}ms`;
    card.innerHTML = `
      <header class="strat-card__head">
        <h4 class="strat-card__title">${escapeHtml(s.title)}</h4>
        <span class="strat-card__tag">${escapeHtml(s.tag)}</span>
      </header>
      <div class="strat-card__body">
        <ul>${s.steps.map((st) => `<li>${escapeHtml(st)}</li>`).join("")}</ul>
      </div>
    `;
    container.appendChild(card);
  });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
