/**
 * ==================================================
 * MOODY AI — Session Memory (frontend)
 * ==================================================
 * File: MODY-AI/memory.js
 *
 * Remembers lightweight shopping preferences (favorite color,
 * budget, gender, sizes, style) for the current browser tab
 * session only — cleared automatically when the tab closes,
 * same lifetime as sessionStorage. This is intentionally
 * separate from Storefront's persistent account/cart/wishlist
 * storage; it never touches those keys.
 *
 * Pure extraction + storage — no DOM, no search ranking.
 *
 * Exposed as window.MoodyMemory.
 * ==================================================
 */

(() => {
  const KEY = "moody_ai_session_memory_v1";

  const COLOR_WORDS = {
    black: ["اسود", "أسود", "black"],
    white: ["ابيض", "أبيض", "white"],
    navy: ["كحلي", "navy"],
    red: ["احمر", "أحمر", "red"],
    blue: ["ازرق", "أزرق", "blue"],
    green: ["اخضر", "أخضر", "green"],
    grey: ["رمادي", "رصاصي", "grey", "gray"],
    brown: ["بني", "brown"],
    beige: ["بيج", "beige"],
    gold: ["ذهبي", "gold"],
    silver: ["فضي", "silver"]
  };

  const GENDER_WORDS = {
    men: ["رجالي", "ولادي", "men", "man", "male"],
    women: ["حريمي", "بناتي", "ستاتي", "women", "woman", "female"],
    unisex: ["يونيسكس", "unisex"]
  };

  const STYLE_WORDS = {
    casual: ["كاجوال", "casual"],
    formal: ["فورمال", "رسمي", "formal"],
    sporty: ["رياضي", "sport", "sporty"],
    streetwear: ["ستريت", "street", "streetwear"],
    minimalist: ["مينيمال", "بسيط", "minimalist"],
    oversized: ["اوفرسايز", "واسع", "oversized"]
  };

  const SIZE_WORDS = ["xs", "s", "m", "l", "xl", "xxl", "٣٢", "32", "34", "36", "38", "40"];

  function normalize(str) {
    return String(str || "").trim().toLowerCase();
  }

  function load() {
    try {
      const raw = window.sessionStorage.getItem(KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === "object"
        ? parsed
        : { colors: [], budget: null, gender: null, sizes: [], styles: [] };
    } catch {
      return { colors: [], budget: null, gender: null, sizes: [], styles: [] };
    }
  }

  function save(memory) {
    try {
      window.sessionStorage.setItem(KEY, JSON.stringify(memory));
    } catch {
      // sessionStorage unavailable (private mode, etc.) — memory just won't persist
    }
    return memory;
  }

  function addUnique(list, value) {
    if (!list.includes(value)) list.push(value);
    return list;
  }

  function matchAny(text, dict) {
    const found = [];
    Object.entries(dict).forEach(([key, words]) => {
      if (words.some((w) => text.includes(w))) found.push(key);
    });
    return found;
  }

  function extractBudget(text) {
    const numbers = (text.match(/\d+(\.\d+)?/g) || []).map(Number);
    if (!numbers.length) return null;
    const hasBudgetWord = /(ميزاني|budget|تحت|اقل من|أقل من|under|max)/.test(text);
    if (hasBudgetWord) return Math.max(...numbers);
    return null;
  }

  /**
   * Reads one free-text message and folds any preferences it
   * reveals into the session memory. Safe to call on every
   * user turn — it only ever adds/updates, never resets.
   */
  function rememberFromText(text) {
    const t = normalize(text);
    if (!t) return load();

    const memory = load();

    matchAny(t, COLOR_WORDS).forEach((c) => addUnique(memory.colors, c));

    const genders = matchAny(t, GENDER_WORDS);
    if (genders.length) memory.gender = genders[0];

    matchAny(t, STYLE_WORDS).forEach((s) => addUnique(memory.styles, s));

    SIZE_WORDS.forEach((sz) => {
      const re = new RegExp("(^|\\s)" + sz + "(\\s|$)", "i");
      if (re.test(t)) addUnique(memory.sizes, sz.toUpperCase());
    });

    const budget = extractBudget(t);
    if (budget != null) memory.budget = budget;

    return save(memory);
  }

  function getPreferences() {
    return load();
  }

  function clear() {
    try {
      window.sessionStorage.removeItem(KEY);
    } catch {
      // ignore
    }
  }

  /**
   * Returns a short natural-language summary of what's
   * currently remembered, or null if nothing has been learned
   * yet — used to make replies feel personalized.
   */
  function describePreferences() {
    const memory = load();
    const parts = [];
    if (memory.colors.length) parts.push(memory.colors.join("، "));
    if (memory.styles.length) parts.push(memory.styles.join("، "));
    if (memory.budget) parts.push("تحت " + memory.budget);
    if (memory.sizes.length) parts.push("مقاس " + memory.sizes.join("/"));
    return parts.length ? parts.join(" - ") : null;
  }

  window.MoodyMemory = {
    rememberFromText,
    getPreferences,
    describePreferences,
    clear
  };
})();
