
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const SITE_URL = "https://evilxmody.github.io/STORE/";
const DATA_FILE = path.join(ROOT, "js", "store-data.js");
const SITEMAP_FILE = path.join(ROOT, "sitemap.xml");
const TODAY = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

function loadProducts() {
  if (!fs.existsSync(DATA_FILE)) {
    throw new Error("Could not find store-data.js at " + DATA_FILE);
  }
  const source = fs.readFileSync(DATA_FILE, "utf8");
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: DATA_FILE });

  const products = sandbox.window.STORE_PRODUCTS;
  if (!Array.isArray(products)) {
    throw new Error("window.STORE_PRODUCTS was not found/array in store-data.js");
  }
  return products;
}


const STATIC_PAGES = [
  { loc: "", changefreq: "weekly", priority: "1.0" },
  { loc: "shop.html", changefreq: "weekly", priority: "0.9" },
  { loc: "product.html", changefreq: "weekly", priority: "0.9" },
  { loc: "cart.html", changefreq: "monthly", priority: "0.6" },
  { loc: "checkout.html", changefreq: "monthly", priority: "0.7" },
  { loc: "contact.html", changefreq: "yearly", priority: "0.5" },
  { loc: "track.html", changefreq: "monthly", priority: "0.6" },
  { loc: "about.html", changefreq: "yearly", priority: "0.5" },
  { loc: "wishlist.html", changefreq: "weekly", priority: "0.7" },
  { loc: "faq.html", changefreq: "monthly", priority: "0.5" },
  { loc: "privacy.html", changefreq: "yearly", priority: "0.3" },
  { loc: "terms.html", changefreq: "yearly", priority: "0.3" },
  { loc: "shipping-returns.html", changefreq: "yearly", priority: "0.4" }
];

/*==================================================
 Helpers
==================================================*/
function xmlEscape(str) {
  return String(str ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;"
  }[ch]));
}

function urlBlock({ loc, changefreq, priority, lastmod }) {
  return (
    "  <url>\n" +
    "    <loc>" + xmlEscape(loc) + "</loc>\n" +
    "    <lastmod>" + lastmod + "</lastmod>\n" +
    "    <changefreq>" + changefreq + "</changefreq>\n" +
    "    <priority>" + priority + "</priority>\n" +
    "  </url>"
  );
}

/*==================================================
  Build the document
==================================================*/
function buildSitemap() {
  const products = loadProducts();

  const staticBlocks = STATIC_PAGES.map((page) =>
    urlBlock({
      loc: SITE_URL + page.loc,
      changefreq: page.changefreq,
      priority: page.priority,
      lastmod: TODAY
    })
  );


  const productBlocks = products
    .filter((p) => p && p.id)
    .map((p) =>
      urlBlock({
        loc: SITE_URL + "product.html?id=" + encodeURIComponent(p.id),
        changefreq: "weekly",
        priority: "0.8",
        lastmod: TODAY
      })
    );

  const body = [
    "<!-- Static Pages -->",
    staticBlocks.join("\n\n"),
    "",
    "<!-- Products (auto-generated from js/store-data.js — " + products.length + " total) -->",
    productBlocks.join("\n\n")
  ].join("\n\n");

  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n\n' +
    body +
    "\n\n</urlset>\n"
  );
}

/*==================================================
   Write it out
==================================================*/
function main() {
  const xml = buildSitemap();
  fs.writeFileSync(SITEMAP_FILE, xml, "utf8");
  console.log("sitemap.xml regenerated -> " + SITEMAP_FILE);
}

main();
