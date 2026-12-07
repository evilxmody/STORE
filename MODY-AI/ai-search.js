/**
 * ==================================================
 * MOODY AI — Search Engine (frontend)
 * ==================================================
 * File: MODY-AI/ai-search.js
 *
 * Responsible ONLY for product searching/ranking over
 * window.STORE_PRODUCTS. No DOM code, no network calls,
 * no prompt strings.
 *
 * Exposed as window.MoodyAISearch.
 * ==================================================
 */

(() => {
  /*==================================================
    TEXT NORMALIZATION (Arabic + English + mixed)
  ==================================================*/

  // Arabic diacritics (tashkeel) + tatweel
  const ARABIC_DIACRITICS = /[\u064B-\u0652\u0670\u0640]/g;

  function normalizeArabicLetters(str) {
    return str
      .replace(/[إأآا]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/ـ/g, "");
  }

  /**
   * Normalizes any string (Arabic, English, or mixed) into a
   * lowercase, diacritic-free, letter-unified form suitable for
   * comparison. Safe to call on empty/undefined input.
   */
  function normalizeText(str) {
    return normalizeArabicLetters(
      String(str || "")
        .replace(ARABIC_DIACRITICS, "")
        .trim()
        .toLowerCase()
    );
  }

  function tokenize(str) {
    return normalizeText(str)
      .split(/[\s,،.\-_/\\|]+/)
      .filter(Boolean);
  }

  /*==================================================
    DETERMINISTIC "AI-ISH" SCORING HELPERS
    (kept deterministic/seeded — no fake randomness)
  ==================================================*/

  function seededScore(seedStr) {
    let seed = 0;
    const s = String(seedStr || "");
    for (let i = 0; i < s.length; i += 1) seed = (seed * 31 + s.charCodeAt(i)) >>> 0;
    return seed;
  }

  function ratingFor(product) {
    const seed = seededScore(String(product.id || product.name));
    const rating = 4.4 + (seed % 5) / 10;
    const count = 18 + (seed % 74);
    return { rating: Math.min(4.9, rating), count };
  }

  function discountPct(product) {
    if (!product.compareAt || product.compareAt <= product.price) return 0;
    return Math.round((1 - product.price / product.compareAt) * 100);
  }

  /*==================================================
    FUZZY MATCHING
  ==================================================*/

  // Bounded Levenshtein distance — capped so long strings can't blow up cost.
  function levenshtein(a, b, maxLen = 24) {
    const s1 = a.slice(0, maxLen);
    const s2 = b.slice(0, maxLen);
    const m = s1.length;
    const n = s2.length;
    if (m === 0) return n;
    if (n === 0) return m;

    let prev = new Array(n + 1);
    let curr = new Array(n + 1);
    for (let j = 0; j <= n; j += 1) prev[j] = j;

    for (let i = 1; i <= m; i += 1) {
      curr[0] = i;
      for (let j = 1; j <= n; j += 1) {
        const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
        curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      }
      [prev, curr] = [curr, prev];
    }
    return prev[n];
  }

  function tokenSimilarity(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    if (a.includes(b) || b.includes(a)) return 0.85;
    const dist = levenshtein(a, b);
    const longest = Math.max(a.length, b.length) || 1;
    const ratio = 1 - dist / longest;
    return ratio > 0.55 ? ratio * 0.7 : 0;
  }

  /**
   * Haystack built once per product: normalized name + category +
   * description + highlights + sku, used for keyword/fuzzy matching.
   */
  function productHaystack(product) {
    const parts = [
      product.name,
      product.category,
      product.description,
      product.sku,
      ...(Array.isArray(product.highlights) ? product.highlights : []),
      ...(Array.isArray(product.colors) ? product.colors.map((c) => c.name) : []),
      ...(Array.isArray(product.sizes) ? product.sizes : [])
    ];
    return tokenize(parts.filter(Boolean).join(" "));
  }

  function scoreProduct(product, queryTokens) {
    if (!queryTokens.length) return 0;
    const hay = productHaystack(product);
    if (!hay.length) return 0;

    let score = 0;
    queryTokens.forEach((qt) => {
      let best = 0;
      hay.forEach((ht) => {
        const sim = tokenSimilarity(qt, ht);
        if (sim > best) best = sim;
      });
      score += best;
    });
    return score / queryTokens.length;
  }

  /*==================================================
    STRUCTURED FILTERS
  ==================================================*/

  function searchByKeyword(products, query) {
    const tokens = tokenize(query);
    if (!tokens.length) return [];
    return products
      .map((p) => ({ p, score: scoreProduct(p, tokens) }))
      .filter((x) => x.score > 0.3)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.p);
  }

  function searchByCategory(products, category) {
    const target = normalizeText(category);
    if (!target) return [];
    return products.filter((p) => normalizeText(p.category).includes(target));
  }

  function searchByTag(products, tag) {
    const target = normalizeText(tag);
    if (!target) return [];
    return products.filter((p) =>
      Array.isArray(p.highlights) && p.highlights.some((h) => normalizeText(h).includes(target))
    );
  }

  function filterByPrice(products, { min = null, max = null } = {}) {
    return products.filter((p) => {
      const price = Number(p.price) || 0;
      if (min != null && price < min) return false;
      if (max != null && price > max) return false;
      return true;
    });
  }

  function filterByStock(products, { inStock = true } = {}) {
    return products.filter((p) => {
      const stock = p.stock == null ? Infinity : Number(p.stock);
      return inStock ? stock > 0 : stock <= 0;
    });
  }

  function similarProducts(product, products, limit = 3) {
    if (!product) return [];
    return products
      .filter((p) => p.id !== product.id && p.category === product.category)
      .sort((a, b) => ratingFor(b).rating - ratingFor(a).rating)
      .slice(0, limit);
  }

  function filterByColor(products, color) {
    const target = normalizeText(color);
    if (!target) return [];
    return products.filter(
      (p) => Array.isArray(p.colors) && p.colors.some((c) => normalizeText(c.name).includes(target))
    );
  }

  function filterBySize(products, size) {
    const target = normalizeText(size);
    if (!target) return [];
    return products.filter((p) => Array.isArray(p.sizes) && p.sizes.some((s) => normalizeText(s) === target));
  }

  /**
   * Cheaper alternatives to `product` — same category, lower
   * price, closest-to-original-price first.
   */
  function cheaperAlternatives(product, products, limit = 3) {
    if (!product) return [];
    return products
      .filter((p) => p.id !== product.id && p.category === product.category && (p.price || 0) < (product.price || 0))
      .sort((a, b) => b.price - a.price)
      .slice(0, limit);
  }

  /**
   * Premium alternatives to `product` — same category, higher
   * price, closest-to-original-price first.
   */
  function premiumAlternatives(product, products, limit = 3) {
    if (!product) return [];
    return products
      .filter((p) => p.id !== product.id && p.category === product.category && (p.price || 0) > (product.price || 0))
      .sort((a, b) => a.price - b.price)
      .slice(0, limit);
  }

  /**
   * Ranks the full catalog against remembered session
   * preferences ({ colors, budget, gender, sizes, styles }),
   * favoring items that match more of them. Never excludes
   * everything — falls back to bestSellers() if nothing scores.
   */
  function recommendForPreferences(products, preferences, limit = 3) {
    const prefs = preferences || {};
    const colors = prefs.colors || [];
    const styles = prefs.styles || [];
    const sizes = prefs.sizes || [];

    const scored = products.map((p) => {
      let score = 0;
      const hay = productHaystack(p).join(" ");

      colors.forEach((c) => {
        if (hay.includes(normalizeText(c))) score += 1;
      });
      styles.forEach((s) => {
        if (hay.includes(normalizeText(s))) score += 1;
      });
      if (sizes.length && Array.isArray(p.sizes)) {
        if (sizes.some((sz) => p.sizes.map((x) => normalizeText(x)).includes(normalizeText(sz)))) score += 1;
      }
      if (prefs.budget && (p.price || 0) <= prefs.budget) score += 0.5;

      return { p, score };
    });

    const matched = scored
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.p);

    return (matched.length ? matched : bestSellers(products)).slice(0, limit);
  }

  function newArrivals(products, limit = 3) {
    return products.slice(-limit).reverse();
  }

  /*==================================================
    NATURAL-LANGUAGE PRICE PARSING
    Handles simple Arabic/English price hints inside a
    free-text query, e.g. "تيشرت تحت 300", "under 200",
    "من 100 لـ 500".
  ==================================================*/

  function parsePriceFilter(query) {
    const q = normalizeText(query);
    const numbers = (q.match(/\d+(\.\d+)?/g) || []).map(Number);
    if (!numbers.length) return null;

    const underWords = ["تحت", "اقل من", "أقل من", "under", "less than", "below"];
    const overWords = ["فوق", "اكبر من", "أكبر من", "over", "more than", "above"];
    const rangeWords = ["من", "الي", "الى", "to", "between"];

    if (underWords.some((w) => q.includes(w))) return { max: numbers[0] };
    if (overWords.some((w) => q.includes(w))) return { min: numbers[0] };
    if (numbers.length >= 2 && rangeWords.some((w) => q.includes(w))) {
      return { min: Math.min(numbers[0], numbers[1]), max: Math.max(numbers[0], numbers[1]) };
    }
    return null;
  }

  /*==================================================
    MAIN COMBINED SEARCH
    Merges keyword/fuzzy + category + tag matching, then
    applies any detected price filter and an in-stock bias.
  ==================================================*/

  function search(products, query, opts = {}) {
    const q = String(query || "").trim();
    if (!q) return [];

    const byKeyword = searchByKeyword(products, q);
    const byCategory = searchByCategory(products, q);
    const byTag = searchByTag(products, q);

    const merged = new Map();
    [...byKeyword, ...byCategory, ...byTag].forEach((p) => {
      if (!merged.has(p.id)) merged.set(p.id, p);
    });

    let results = [...merged.values()];

    const priceFilter = opts.price || parsePriceFilter(q);
    if (priceFilter) results = filterByPrice(results, priceFilter);

    if (opts.inStockOnly) results = filterByStock(results, { inStock: true });

    return results.slice(0, opts.limit || 3);
  }

  /*==================================================
    RECOMMENDATION PICKERS
  ==================================================*/

  function pickOutfit(products) {
    const byCategory = new Map();
    products.forEach((p) => {
      const key = p.category || "أخرى";
      if (!byCategory.has(key)) byCategory.set(key, []);
      byCategory.get(key).push(p);
    });
    const categories = [...byCategory.keys()];
    const picked = [];
    categories.forEach((cat) => {
      if (picked.length >= 3) return;
      const list = byCategory.get(cat);
      const item = list[seededScore(cat + picked.length) % list.length];
      if (item) picked.push(item);
    });
    if (picked.length < 3) {
      products.forEach((p) => {
        if (picked.length >= 3) return;
        if (!picked.includes(p)) picked.push(p);
      });
    }
    return picked.slice(0, 3);
  }

  function bestSellers(products) {
    return products
      .map((p) => ({ p, r: ratingFor(p) }))
      .sort((a, b) => b.r.rating * b.r.count - a.r.rating * a.r.count)
      .slice(0, 3)
      .map((x) => x.p);
  }

  function todaysDeals(products) {
    return products
      .map((p) => ({ p, d: discountPct(p) }))
      .filter((x) => x.d > 0)
      .sort((a, b) => b.d - a.d)
      .slice(0, 3)
      .map((x) => x.p);
  }

  window.MoodyAISearch = {
    normalizeText,
    tokenize,
    seededScore,
    ratingFor,
    discountPct,
    levenshtein,
    searchByKeyword,
    searchByCategory,
    searchByTag,
    filterByPrice,
    filterByStock,
    filterByColor,
    filterBySize,
    similarProducts,
    cheaperAlternatives,
    premiumAlternatives,
    recommendForPreferences,
    parsePriceFilter,
    search,
    pickOutfit,
    bestSellers,
    todaysDeals,
    newArrivals
  };
})();
