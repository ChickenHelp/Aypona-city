/**
 * gamification.js — XP, custom ranks, progress ladder.
 */

import { RANK_TIERS } from "../data/knowledge.js";

export function getCurrentTier(xp) {
  let current = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (xp >= tier.xp) current = tier;
    else break;
  }
  return current;
}

export function getNextTier(xp) {
  for (const tier of RANK_TIERS) {
    if (tier.xp > xp) return tier;
  }
  return null; // maxed
}

export function awardXp(state, amount, reason = "") {
  const before = state.progression.xp;
  state.progression.xp += amount;
  state.progression.totalXp += amount;
  const beforeTier = getCurrentTier(before);
  const afterTier  = getCurrentTier(state.progression.xp);
  const rankedUp   = beforeTier.id !== afterTier.id;
  return { rankedUp, before, after: state.progression.xp, reason, newTier: afterTier };
}

export function renderLadder(container, currentXp) {
  const currentTier = getCurrentTier(currentXp);
  container.innerHTML = "";
  RANK_TIERS.forEach((tier) => {
    const el = document.createElement("div");
    el.className = "ladder-rank";
    if (tier.id === currentTier.id) el.classList.add("is-current");
    else if (currentXp >= tier.xp)   el.classList.add("is-unlocked");
    else                              el.classList.add("is-locked");
    el.innerHTML = `
      <span class="ladder-rank__name">${tier.name}</span>
      <span class="ladder-rank__xp">${tier.xp} XP</span>
    `;
    container.appendChild(el);
  });
}

export function renderHeaderRank({ xpFill, xpCurrent, xpTarget, rankIcon, rankName, badge }, xp) {
  const current = getCurrentTier(xp);
  const next    = getNextTier(xp);

  rankIcon.textContent = current.short;
  rankName.textContent = current.name;

  if (next) {
    const range = next.xp - current.xp;
    const inRange = xp - current.xp;
    const pct = Math.min(100, Math.max(0, (inRange / range) * 100));
    xpFill.style.width = pct + "%";
    xpCurrent.textContent = inRange;
    xpTarget.textContent = range;
  } else {
    xpFill.style.width = "100%";
    xpCurrent.textContent = "MAX";
    xpTarget.textContent = "MAX";
  }

  // Trigger rank-up animation if requested
  if (badge?.dataset.rankedUp === "1") {
    badge.classList.remove("is-rank-up");
    void badge.offsetWidth;
    badge.classList.add("is-rank-up");
    delete badge.dataset.rankedUp;
  }
}
