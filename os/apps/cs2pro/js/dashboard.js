/**
 * dashboard.js — player profile dashboard controller.
 */

export function initDashboard({ state, onChange, onSave }) {
  const rankSelect = document.getElementById("input-rank");
  const mapSelect  = document.getElementById("input-map");
  const problem    = document.getElementById("input-problem");
  const kdInput    = document.getElementById("stat-kd");
  const hsInput    = document.getElementById("stat-hs");
  const winInput   = document.getElementById("stat-win");
  const roleChips  = document.querySelectorAll(".role-chip");
  const saveBtn    = document.getElementById("btn-save-profile");

  // Hydrate from state
  rankSelect.value = state.profile.rank;
  mapSelect.value  = state.profile.map;
  problem.value    = state.profile.problem || "";
  kdInput.value    = state.profile.stats.kd;
  hsInput.value    = state.profile.stats.hs;
  winInput.value   = state.profile.stats.win;
  setRoleChip(state.profile.role);
  paintMeters();

  // Listeners
  rankSelect.addEventListener("change", () => {
    state.profile.rank = rankSelect.value;
    onChange();
  });
  mapSelect.addEventListener("change", () => {
    state.profile.map = mapSelect.value;
    onChange();
    // Mirror to Map Strategy tab selector
    const mapStratSel = document.getElementById("map-select");
    if (mapStratSel) mapStratSel.value = mapSelect.value;
  });
  problem.addEventListener("input", () => {
    state.profile.problem = problem.value;
    onChange();
  });
  [kdInput, hsInput, winInput].forEach((el) => {
    el.addEventListener("input", () => {
      state.profile.stats.kd  = clampNum(kdInput.value, 0, 5);
      state.profile.stats.hs  = clampNum(hsInput.value, 0, 100);
      state.profile.stats.win = clampNum(winInput.value, 0, 100);
      paintMeters();
      onChange();
    });
  });

  roleChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const role = chip.dataset.role;
      state.profile.role = role;
      setRoleChip(role);
      onChange();
    });
  });

  saveBtn.addEventListener("click", () => onSave());

  function setRoleChip(role) {
    roleChips.forEach((c) => {
      const active = c.dataset.role === role;
      c.classList.toggle("is-active", active);
      c.setAttribute("aria-checked", String(active));
    });
  }

  function paintMeters() {
    const meters = {
      kd:  document.querySelector('[data-stat-meter="kd"]'),
      hs:  document.querySelector('[data-stat-meter="hs"]'),
      win: document.querySelector('[data-stat-meter="win"]'),
    };
    // K/D scaled 0–2 → 0–100%; HS and Win already 0–100%
    if (meters.kd)  meters.kd.style.width  = clampPct(state.profile.stats.kd  / 2 * 100);
    if (meters.hs)  meters.hs.style.width  = clampPct(state.profile.stats.hs);
    if (meters.win) meters.win.style.width = clampPct(state.profile.stats.win);
  }

  return { paintMeters };
}

function clampNum(v, min, max) {
  const n = Number(v);
  if (Number.isNaN(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function clampPct(v) {
  return Math.max(0, Math.min(100, v)) + "%";
}
