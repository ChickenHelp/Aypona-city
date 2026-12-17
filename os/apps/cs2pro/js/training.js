/**
 * training.js — training routine tab controller.
 */

import { generateTrainingPlan } from "./ai.js";

export function initTraining({ onGenerate }) {
  const focusSelect = document.getElementById("training-focus");
  const timeSelect  = document.getElementById("training-time");
  const button      = document.getElementById("btn-generate-training");
  const output      = document.getElementById("training-output");

  button.addEventListener("click", () => {
    const focus   = focusSelect.value;
    const minutes = Number(timeSelect.value);
    const drills  = generateTrainingPlan({ focus, minutes });
    renderDrills(output, drills, { focus, minutes });
    onGenerate?.(drills.length);
  });
}

function renderDrills(container, drills, { focus, minutes }) {
  container.innerHTML = "";
  if (!drills.length) {
    container.innerHTML = `<div class="empty-state"><span class="empty-state__glyph">▱▱▱</span><p>No drills.</p></div>`;
    return;
  }

  const header = document.createElement("div");
  header.className = "section-title";
  header.style.marginBottom = "8px";
  const focusLabel = focus.replace("-", " ").toUpperCase();
  header.innerHTML = `${escapeHtml(focusLabel)} :: ${minutes}-MIN PROTOCOL`;
  container.appendChild(header);

  let currentPhase = null;
  drills.forEach((d, i) => {
    if (d.phase !== currentPhase) {
      currentPhase = d.phase;
      const ph = document.createElement("div");
      ph.style.cssText = "font-family:var(--font-mono);font-size:11px;letter-spacing:0.15em;color:var(--text-3);margin:12px 0 4px;";
      ph.textContent = `// ${d.phase}`;
      container.appendChild(ph);
    }

    const drill = document.createElement("div");
    drill.className = "drill";
    drill.style.animationDelay = `${i * 60}ms`;
    drill.innerHTML = `
      <span class="drill__num">${escapeHtml(d.num)}</span>
      <div class="drill__main">
        <span class="drill__title">${escapeHtml(d.title)}</span>
        <span class="drill__desc">${escapeHtml(d.desc)}</span>
      </div>
      <span class="drill__time">${escapeHtml(d.time)}</span>
    `;
    container.appendChild(drill);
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
