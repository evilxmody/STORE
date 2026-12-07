/**
 * ==================================================
 * MOODY AI — Actions (frontend)
 * ==================================================
 * File: MODY-AI/actions.js
 *
 * Every action the AI can *do* on the shopper's behalf lives
 * here: cart edits, wishlist edits, a lightweight compare list,
 * in-site navigation, and order tracking. Every single one of
 * these delegates to the existing window.Storefront API (cart,
 * wishlist, orders, routing) — nothing is reimplemented. The
 * only genuinely new piece of state is the "compare" list, since
 * no compare system exists yet in store-core.js to reuse.
 *
 * No DOM rendering and no search ranking lives here.
 *
 * Exposed as window.MoodyActions.
 * ==================================================
 */

(() => {
  /*==================================================
    CART ACTIONS (wraps Storefront.cart*)
  ==================================================*/

  function addToCart(product, qty = 1) {
    if (!product?.id) return null;
    return window.Storefront.cartAdd(product.id, qty);
  }

  function removeFromCart(productId) {
    return window.Storefront.cartSetQty(productId, 0);
  }

  function setQty(productId, qty) {
    return window.Storefront.cartSetQty(productId, qty);
  }

  function increaseQty(productId, by = 1) {
    const cart = window.Storefront.cartLoad();
    const line = cart.items.find((it) => it.id === productId);
    const nextQty = (line?.qty || 0) + by;
    return window.Storefront.cartSetQty(productId, nextQty);
  }

  function decreaseQty(productId, by = 1) {
    const cart = window.Storefront.cartLoad();
    const line = cart.items.find((it) => it.id === productId);
    const nextQty = (line?.qty || 0) - by;
    return window.Storefront.cartSetQty(productId, Math.max(0, nextQty));
  }

  function clearCart() {
    return window.Storefront.cartClear();
  }

  /**
   * Removes the most recently added line in the cart — used for
   * requests like "remove first item" / "شيل أول حاجة" where the
   * shopper doesn't name a specific product.
   */
  function removeFirstCartItem() {
    const cart = window.Storefront.cartLoad();
    const first = cart.items[0];
    if (!first) return null;
    return window.Storefront.cartSetQty(first.id, 0);
  }

  function getCartSummary(products) {
    return window.MoodyContext.getCartContext(products);
  }

  /*==================================================
    WISHLIST ACTIONS (wraps Storefront.wishlist*)
  ==================================================*/

  function addToWishlist(productId) {
    return window.Storefront.wishlistAdd(productId);
  }

  function removeFromWishlist(productId) {
    return window.Storefront.wishlistRemove(productId);
  }

  function toggleWishlist(productId) {
    return window.Storefront.wishlistToggle(productId);
  }

  function isInWishlist(productId) {
    return window.Storefront.wishlistHas(productId);
  }

  /*==================================================
    COMPARE LIST
    No existing store-core.js system to reuse, so this is a
    small, self-contained, session-scoped list (max 4 items),
    same lifetime pattern as memory.js.
  ==================================================*/

  const COMPARE_KEY = "moody_ai_compare_v1";
  const MAX_COMPARE = 4;

  function loadCompare() {
    try {
      const raw = window.sessionStorage.getItem(COMPARE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveCompare(ids) {
    try {
      window.sessionStorage.setItem(COMPARE_KEY, JSON.stringify(ids));
    } catch {
      // ignore
    }
    return ids;
  }

  function isInCompare(productId) {
    return loadCompare().includes(String(productId));
  }

  function toggleCompare(productId) {
    const id = String(productId);
    const list = loadCompare();
    const idx = list.indexOf(id);
    if (idx >= 0) {
      list.splice(idx, 1);
      saveCompare(list);
      return { added: false, full: false, list };
    }
    if (list.length >= MAX_COMPARE) {
      return { added: false, full: true, list };
    }
    list.push(id);
    saveCompare(list);
    return { added: true, full: false, list };
  }

  function getCompareList(products) {
    return loadCompare()
      .map((id) => window.Storefront.getProductById(products, id))
      .filter(Boolean);
  }

  function clearCompare() {
    saveCompare([]);
  }

  /*==================================================
    NAVIGATION
    Prefers triggering the page's OWN existing controls (e.g.
    clicking the real #cartOpen button that already wires the
    real drawer) over hard navigation, and only navigates to a
    URL once it has confirmed the page actually exists — so the
    AI never sends a shopper to a broken link.
  ==================================================*/

  const ROUTES = {
    home: { url: "index.html" },
    shop: { url: "index.html#products" },
    track: { url: "track.html" },
    contact: { url: "contact.html" },
    about: { url: "about.html" },
    wishlist: { url: "wishlist.html", trigger: "wishlistOpen" },
    cart: { url: null, trigger: "cartOpen" },
    checkout: { url: null, trigger: "checkoutBtn" }
  };

  function clickIfPresent(elementId) {
    const el = document.getElementById(elementId);
    if (!el) return false;
    el.click();
    return true;
  }

  async function urlExists(url) {
    try {
      const res = await fetch(url, { method: "HEAD" });
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * @param {string} intent - one of the ROUTES keys above
   * @returns {Promise<{status: "opened"|"navigated"|"unavailable"}>}
   */
  async function navigateTo(intent) {
    const route = ROUTES[intent];
    if (!route) return { status: "unavailable" };

    if (route.trigger && clickIfPresent(route.trigger)) {
      return { status: "opened" };
    }

    if (route.url) {
      const [path] = route.url.split("#");
      const exists = path.endsWith(".html") ? await urlExists(path) : true;
      if (exists) {
        window.location.assign(route.url);
        return { status: "navigated" };
      }
    }

    return { status: "unavailable" };
  }

  /*==================================================
    ORDER TRACKING (wraps Storefront.order*)
  ==================================================*/

  /**
   * @param {{ id?: string, phone?: string, name?: string }} query
   * @returns {Array<object>} matching orders, most recent first
   */
  function trackOrder(query = {}) {
    const { id, phone, name } = query;

    if (id) {
      const order = window.Storefront.orderGet(id.trim());
      return order ? [order] : [];
    }

    let orders = window.Storefront.ordersLoad();

    if (phone) {
      const digits = window.Storefront.phoneDigits(phone);
      orders = orders.filter((o) => window.Storefront.phoneDigits(o.customer?.phone) === digits);
    } else if (name) {
      const cleanTarget = window.Storefront.cleanName(name);
      orders = orders.filter((o) => window.Storefront.cleanName(o.customer?.name) === cleanTarget);
    } else {
      const account = window.Storefront.getAccount();
      if (!account) return [];
      orders = window.Storefront.ordersForAccount(account);
    }

    return orders.filter((o) => !o.archived);
  }

  window.MoodyActions = {
    addToCart,
    removeFromCart,
    setQty,
    increaseQty,
    decreaseQty,
    clearCart,
    removeFirstCartItem,
    getCartSummary,
    addToWishlist,
    removeFromWishlist,
    toggleWishlist,
    isInWishlist,
    toggleCompare,
    isInCompare,
    getCompareList,
    clearCompare,
    navigateTo,
    trackOrder
  };
})();
