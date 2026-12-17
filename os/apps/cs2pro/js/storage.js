/**
 * storage.js — thin wrapper around localStorage with namespaced keys
 * and safe JSON parsing. Single source of truth for app state.
 */

const NAMESPACE = "ai-cs2-coach";
const KEY = (k) => `${NAMESPACE}:${k}`;

const DEFAULT_STATE = {
  profile: {
    rank: "mg",
    role: "lurker",
    map: "mirage",
    stats: { kd: 1.05, hs: 42, win: 54 },
    problem: "",
  },
  progression: {
    xp: 0,
    totalXp: 0,
    sessions: 0,
    questions: 0,
    strats: 0,
  },
  apiKey: "",
  history: [], // chat history
};

export const storage = {
  load() {
    try {
      const raw = localStorage.getItem(KEY("state"));
      if (!raw) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      // Merge with defaults so new fields auto-populate
      return {
        ...DEFAULT_STATE,
        ...parsed,
        profile: { ...DEFAULT_STATE.profile, ...(parsed.profile || {}),
                   stats: { ...DEFAULT_STATE.profile.stats, ...(parsed.profile?.stats || {}) } },
        progression: { ...DEFAULT_STATE.progression, ...(parsed.progression || {}) },
      };
    } catch (e) {
      console.warn("[storage] load failed, using defaults:", e);
      return structuredClone(DEFAULT_STATE);
    }
  },

  save(state) {
    try {
      localStorage.setItem(KEY("state"), JSON.stringify(state));
    } catch (e) {
      console.warn("[storage] save failed:", e);
    }
  },

  reset() {
    localStorage.removeItem(KEY("state"));
  },
};
