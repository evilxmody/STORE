/**
 * ==================================================
 * MOODY AI — Product Catalog (backend)
 * ==================================================
 * File: services/productsCatalog.js
 *
 * Server-side mirror of the storefront's product catalog
 * (js/store-data.js -> window.STORE_PRODUCTS), trimmed to
 * the fields useful for grounding AI answers. Kept as a
 * plain ESM module so aiController.js can pass real product
 * data into askMoodyAI() automatically, without the AI ever
 * having to invent a product.
 *
 * NOTE: this file is a data mirror, not the source of truth.
 * If the storefront catalog changes, update this list (or,
 * better, wire it up to read from the same database/JSON the
 * admin panel writes to once one exists).
 * ==================================================
 */

export const STORE_PRODUCTS = [
  {
    id: "p-898d491c-19df53dea09",
    name: "lacoste",
    sku: "lacoste-xxx",
    stock: 3,
    price: 500,
    compareAt: 650,
    category: "اكسسوارات",
    description: "اسوره لاكوست ميرور"
  },
  {
    id: "gift-box",
    name: "بوكس فيت",
    sku: "boxfit-001",
    stock: 10,
    price: 550,
    compareAt: 850,
    category: "ملابس",
    description: "تشرتات بوكس م تصميمي"
  },
  {
    id: "scented-candle",
    name: "قميص بوكس فيت",
    sku: "shiret-002",
    stock: 5,
    price: 600,
    compareAt: 850,
    category: "ملابس",
    description: "قميص بوكس فيت مستورد"
  },
  {
    id: "bracelet",
    name: "super bagy",
    sku: "bagy-220",
    stock: 6,
    price: 880,
    compareAt: 980,
    category: "ملابس",
    description: "سوبر باجي جينز، تلبيس مستريح، مناسب لكل الاوقات"
  },
  {
    id: "notebook",
    name: "تيشرت بيلي ايليش",
    sku: "billie-031",
    stock: 2,
    price: 450,
    compareAt: 650,
    category: "ملابس",
    description: "تيشيرت بوكس فيت م تصميمي لمحبين بيلي ايليش"
  },
  {
    id: "tshirt",
    name: "شجره السم",
    sku: "posion-110",
    stock: 6,
    price: 250,
    compareAt: 300,
    category: "اكسسوارات",
    description: "اكسسوار استانلس بتصميم شجرة السم"
  },
  {
    id: "perfume",
    name: "death note",
    sku: "note-008",
    stock: 10,
    price: 199,
    compareAt: 240,
    category: "اكسسوارات",
    description: "دفتر بغلاف ديث نوت"
  },
  {
    id: "mug",
    name: "belts",
    sku: "belt-090",
    stock: 8,
    price: 450,
    compareAt: null,
    category: "اكسسوارات ملابس",
    description: "حزام شيك مناسب للهدايا"
  },
  {
    id: "keychain",
    name: "ميدالية بناطيل",
    sku: "toys-501",
    stock: 10,
    price: 99,
    compareAt: null,
    category: "اكسسوارات ملابس",
    description: "ميدالية خفيفة وشكلها جميل"
  }
];

const MAX_CONTEXT_ITEMS = 12;

function normalize(str) {
  return String(str || "")
    .trim()
    .toLowerCase();
}

/**
 * Returns the subset of the catalog most relevant to `message`
 * (simple keyword match against name/category/description/sku),
 * capped to keep the prompt small. Falls back to the full catalog
 * (also capped) when nothing matches or the message is generic,
 * so the model always has real data to ground itself in.
 */
export function getRelevantProducts(message, catalog = STORE_PRODUCTS) {
  const q = normalize(message);
  if (!q) return catalog.slice(0, MAX_CONTEXT_ITEMS);

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored = catalog
    .map((p) => {
      const hay = normalize([p.name, p.category, p.description, p.sku].filter(Boolean).join(" "));
      const score = tokens.reduce((acc, t) => (hay.includes(t) ? acc + 1 : acc), 0);
      return { p, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p);

  return (scored.length ? scored : catalog).slice(0, MAX_CONTEXT_ITEMS);
}

/**
 * Convenience helper for aiController.js: builds the context
 * object askMoodyAI() expects, automatically, from the real
 * catalog — no manual wiring needed per request.
 */
export function buildStoreContext(message) {
  return { products: getRelevantProducts(message) };
}
