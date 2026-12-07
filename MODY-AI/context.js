/**
 * ==================================================
 * MOODY AI — Store Context (frontend)
 * ==================================================
 * File: MODY-AI/context.js
 *
 * Responsible ONLY for reading the shopper's current situation:
 * which page they're on, which product/category they're looking
 * at, what's in their cart/wishlist, and who they are (if known).
 *
 * Pure read-only snapshot builder — no DOM rendering, no search
 * ranking, no mutation of cart/wishlist/orders (see actions.js
 * for that). Everything here reuses window.Storefront; nothing
 * is duplicated.
 *
 * Exposed as window.MoodyContext.
 * ==================================================
 */

(() => {
  /*==================================================
    PAGE DETECTION
  ==================================================*/

  const PAGE_MAP = {
    "index.html": "home",
    "": "home",
    "product.html": "product",
    "track.html": "track",
    "contact.html": "contact",
    "about.html": "about",
    "cart.html": "cart",
    "checkout.html": "checkout",
    "wishlist.html": "wishlist",
    "shop.html": "shop"
  };

  function currentFileName() {
    const path = window.location.pathname || "";
    const file = path.split("/").pop() || "";
    return file;
  }

  /**
   * Returns one of: home | shop | product | cart | checkout |
   * track | about | contact | wishlist | other
   */
  function detectPage() {
    const file = currentFileName();
    if (PAGE_MAP[file]) return PAGE_MAP[file];

    // index.html#products / #categories is still effectively "shop browsing"
    const hash = (window.location.hash || "").replace("#", "");
    if ((file === "index.html" || file === "") && (hash === "products" || hash === "categories")) {
      return "shop";
    }
    return "other";
  }

  /*==================================================
    PRODUCT / CATEGORY CONTEXT
  ==================================================*/

  function currentProductId() {
    try {
      return new URLSearchParams(window.location.search).get("id");
    } catch {
      return null;
    }
  }

  /**
   * When on product.html, returns the FULL real product record
   * (name/price/discount/stock/category/images/description) so
   * the AI never has to ask the shopper what they're looking at.
   * Returns null anywhere else or if the id doesn't resolve.
   */
  function getCurrentProduct(products) {
    if (detectPage() !== "product") return null;
    const id = currentProductId();
    if (!id) return null;
    return window.Storefront.getProductById(products, id) || null;
  }

  function getCurrentCategory(products) {
    const product = getCurrentProduct(products);
    if (product) return product.category || null;

    try {
      const params = new URLSearchParams(window.location.search);
      return params.get("category") || null;
    } catch {
      return null;
    }
  }

  /*==================================================
    CART / WISHLIST / CUSTOMER CONTEXT
  ==================================================*/

  function getCartContext(products) {
    const cart = window.Storefront.cartLoad();
    const subtotal = window.Storefront.cartSubtotal(products, cart);
    const items = cart.items
      .map((it) => {
        const product = window.Storefront.getProductById(products, it.id);
        return product ? { product, qty: it.qty } : null;
      })
      .filter(Boolean);
    return { items, count: window.Storefront.cartCount(cart), subtotal };
  }

  function getWishlistContext(products) {
    const ids = window.Storefront.wishlistLoad();
    const items = ids.map((id) => window.Storefront.getProductById(products, id)).filter(Boolean);
    return { items, count: items.length };
  }

  function getCustomerContext() {
    return window.Storefront.getAccount();
  }

  /*==================================================
    FULL SNAPSHOT
    Everything the AI should "just know" without asking,
    bundled once per turn.
  ==================================================*/

  function getSnapshot(products) {
    return {
      page: detectPage(),
      product: getCurrentProduct(products),
      category: getCurrentCategory(products),
      cart: getCartContext(products),
      wishlist: getWishlistContext(products),
      customer: getCustomerContext()
    };
  }

  window.MoodyContext = {
    detectPage,
    currentProductId,
    getCurrentProduct,
    getCurrentCategory,
    getCartContext,
    getWishlistContext,
    getCustomerContext,
    getSnapshot
  };
})();
