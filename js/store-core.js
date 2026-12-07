(() => {
  const STORAGE = {
    theme: "storefront_theme_v1",
    cart: "storefront_cart_v1",
    products: "storefront_products_v1",
    config: "storefront_config_v1",
    lastOrder: "storefront_last_order_v1",
    orders: "storefront_orders_v1",
    account: "storefront_account_v1",
    customers: "storefront_customers_v1",
    coupons: "storefront_coupons_v1",
    reviews: "storefront_reviews_v1",
    wishlist: "storefront_wishlist_v1"
  };
  const FALLBACK_IMAGE = "assets/images/product-01.svg";
  function safeJsonParse(text, fallback) {
    try {
      return JSON.parse(text);
    } catch {
      return fallback;
    }
  }
  function loadFromStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  function saveToStorage(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
  const STORAGE_KEY_TO_KIND = {
    [STORAGE.products]: "products",
    [STORAGE.orders]: "orders",
    [STORAGE.customers]: "customers",
    [STORAGE.cart]: "cart",
    [STORAGE.config]: "config",
    [STORAGE.account]: "account",
    [STORAGE.coupons]: "coupons",
    [STORAGE.reviews]: "reviews",
    [STORAGE.wishlist]: "wishlist"
  };
  function emitChange(kind, detail) {
    try {
      window.dispatchEvent(new CustomEvent("storefront:change", {
        detail: {
          kind: kind,
          ...detail
        }
      }));
    } catch {}
  }
  function wireLiveSync() {
    if (window.__storefrontLiveSyncWired) return;
    window.__storefrontLiveSyncWired = true;
    window.addEventListener("storage", e => {
      if (!e.key) return;
      const kind = STORAGE_KEY_TO_KIND[e.key];
      if (kind) emitChange(kind, {
        fromOtherTab: true
      });
    });
  }
  function clampInt(value, min, max) {
    const n = Number.parseInt(String(value), 10);
    if (Number.isNaN(n)) return min;
    return Math.max(min, Math.min(max, n));
  }
  function finiteNumber(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }
  function normalizeImagePath(src) {
    const s = String(src || "").trim().replace(/\\/g, "/");
    if (!s) return "";
    if (/^(https?:|file:|data:|blob:|\/|\.\/|\.\.\/|assets\/)/i.test(s)) return s;
    return "assets/images/" + s.replace(/^\/+/, "");
  }
  function normalizeImages(images) {
    const raw = Array.isArray(images) ? images : String(images || "").split(/[\n,]+/).map(s => s.trim());
    const list = [ ...new Set(raw.map(normalizeImagePath).filter(Boolean)) ];
    return list.length ? list : [ FALLBACK_IMAGE ];
  }
  /* ==========================================================
     SHARED VARIANT SYSTEM (colors / sizes / gallery / stock / sku)
     Single source of truth used by BOTH the product page (product.js)
     and the quick-add modal (store.js) so there is only one place
     that knows how to read a product's colors/sizes and resolve the
     right gallery, cover image, stock number and sku for whichever
     color/size is currently selected.
  ========================================================== */
  function normalizeVariantColors(product) {
    const raw = Array.isArray(product?.colors) ? product.colors : Array.isArray(product?.variants?.colors) ? product.variants.colors : [];
    return raw.map(c => {
      if (typeof c === "string") return {
        name: c,
        hex: "#cccccc",
        available: true,
        images: null,
        cover: null,
        stock: null,
        sku: null
      };
      const hex = c?.hex || c?.color || c?.value || "#cccccc";
      const images = Array.isArray(c?.images) && c.images.length ? c.images.map(normalizeImagePath).filter(Boolean) : null;
      return {
        name: String(c?.name || c?.label || c?.title || "").trim(),
        hex: hex,
        available: c?.available !== false,
        images: images && images.length ? images : null,
        cover: c?.cover ? normalizeImagePath(c.cover) : images && images.length ? images[0] : null,
        stock: c?.stock == null ? null : finiteNumber(c.stock, null),
        sku: c?.sku ? String(c.sku).trim() : null
      };
    }).filter(c => c.name);
  }
  function normalizeVariantSizes(product) {
    const raw = Array.isArray(product?.sizes) ? product.sizes : Array.isArray(product?.variants?.sizes) ? product.variants.sizes : [];
    return raw.map(s => {
      if (typeof s === "string") return {
        name: s,
        available: true,
        stock: null,
        sku: null
      };
      return {
        name: String(s?.name || s?.label || s?.title || "").trim(),
        available: s?.available !== false,
        stock: s?.stock == null ? null : finiteNumber(s.stock, null),
        sku: s?.sku ? String(s.sku).trim() : null
      };
    }).filter(s => s.name);
  }
  function resolveVariantImages(product, colorEntry) {
    if (colorEntry?.images && colorEntry.images.length) return colorEntry.images;
    return Array.isArray(product?.images) && product.images.length ? product.images : [ FALLBACK_IMAGE ];
  }
  function resolveVariantCover(product, colorEntry) {
    if (colorEntry?.cover) return colorEntry.cover;
    return resolveVariantImages(product, colorEntry)[0];
  }
  function resolveVariantStock(product, colorEntry, sizeEntry) {
    if (colorEntry && colorEntry.stock != null) return colorEntry.stock;
    if (sizeEntry && sizeEntry.stock != null) return sizeEntry.stock;
    return product?.stock == null ? null : product.stock;
  }
  function resolveVariantSku(product, colorEntry, sizeEntry) {
    return (colorEntry && colorEntry.sku) || (sizeEntry && sizeEntry.sku) || product?.sku || product?.id || "";
  }
  function setImage(img, src, fallback) {
    if (!img) return;
    const safeFallback = normalizeImagePath(fallback || FALLBACK_IMAGE) || FALLBACK_IMAGE;
    const next = normalizeImagePath(src) || safeFallback;
    img.dataset.fallbackApplied = "false";
    img.onerror = () => {
      if (img.dataset.fallbackApplied === "true") return;
      img.dataset.fallbackApplied = "true";
      img.src = safeFallback;
    };
    img.src = next;
  }
  function normalizePhone(phone) {
    return String(phone || "").trim().replace(/[^\d+]/g, "").replace(/^00/, "+");
  }
  function phoneDigits(phone) {
    return normalizePhone(phone).replace(/\D/g, "");
  }
  function isPhone(phone) {
    const digits = phoneDigits(phone);
    return digits.length >= 8 && digits.length <= 15;
  }
  function cleanName(name) {
    return String(name || "").trim().replace(/\s+/g, " ");
  }
  function getAccount() {
    const stored = loadFromStorage(STORAGE.account);
    const parsed = stored ? safeJsonParse(stored, null) : null;
    const name = cleanName(parsed?.name);
    const phone = normalizePhone(parsed?.phone);
    return name && isPhone(phone) ? {
      name: name,
      phone: phone,
      phoneKey: phoneDigits(phone)
    } : null;
  }
  function cartKeyForPhone(phone) {
    const clean = phoneDigits(phone);
    return clean ? STORAGE.cart + ":phone:" + encodeURIComponent(clean) : STORAGE.cart;
  }
  function currentCartKey() {
    const account = getAccount();
    return account?.phoneKey ? cartKeyForPhone(account.phoneKey) : STORAGE.cart;
  }
  function readCartFromKey(key) {
    const stored = loadFromStorage(key);
    const parsed = stored ? safeJsonParse(stored, null) : null;
    if (!parsed || !Array.isArray(parsed.items)) return {
      items: []
    };
    return {
      // Variant-aware: keep color/size/sku/coverImage/images/price/name
      // alongside id/qty. These are what let two lines of the SAME
      // product (different colors) stay distinct, and let the cart
      // drawer / checkout show the exact chosen photo instead of
      // falling back to the product's default image every reload.
      items: parsed.items.map(it => {
        const id = String(it?.id || "");
        if (!id) return null;
        const item = {
          id: id,
          qty: clampInt(it?.qty ?? 1, 1, 99)
        };
        if (it?.color) item.color = String(it.color);
        if (it?.size) item.size = String(it.size);
        if (it?.sku) item.sku = String(it.sku);
        if (it?.coverImage) item.coverImage = normalizeImagePath(it.coverImage);
        if (Array.isArray(it?.images) && it.images.length) {
          item.images = it.images.map(normalizeImagePath).filter(Boolean);
        }
        if (it?.price != null) item.price = finiteNumber(it.price, null);
        if (it?.name) item.name = String(it.name);
        return item;
      }).filter(Boolean)
    };
  }
  function writeCartToKey(key, cart) {
    return saveToStorage(key, JSON.stringify(cart || {
      items: []
    }));
  }
  function mergeCarts(baseCart, extraCart) {
    // Variant-aware: a cart line is unique per (id, color, size), not
    // just id, so merging a guest cart into an account cart on login
    // doesn't collapse two different colors of the same product into
    // one line. Preserves coverImage/images/sku/price/name per line.
    const map = new Map;
    [ baseCart, extraCart ].forEach(cart => {
      (cart?.items || []).forEach(it => {
        const id = String(it?.id || "");
        if (!id) return;
        const color = it.color || null;
        const size = it.size || null;
        const lineKey = id + "::" + (color || "") + "::" + (size || "");
        const existing = map.get(lineKey);
        if (existing) {
          existing.qty = clampInt(existing.qty + Number(it.qty || 1), 1, 99);
          if (it.coverImage) existing.coverImage = it.coverImage;
          if (Array.isArray(it.images) && it.images.length) existing.images = it.images;
          if (it.sku) existing.sku = it.sku;
          if (it.price != null) existing.price = it.price;
          if (it.name) existing.name = it.name;
        } else {
          const item = {
            id: id,
            qty: clampInt(it.qty || 1, 1, 99)
          };
          if (color) item.color = color;
          if (size) item.size = size;
          if (it.sku) item.sku = it.sku;
          if (it.coverImage) item.coverImage = it.coverImage;
          if (Array.isArray(it.images) && it.images.length) item.images = it.images;
          if (it.price != null) item.price = it.price;
          if (it.name) item.name = it.name;
          map.set(lineKey, item);
        }
      });
    });
    return {
      items: [ ...map.values() ]
    };
  }
  function rememberCustomer(customer) {
    const name = cleanName(customer?.name);
    const phone = normalizePhone(customer?.phone);
    if (!name || !isPhone(phone)) return [];
    const stored = loadFromStorage(STORAGE.customers);
    const parsed = stored ? safeJsonParse(stored, []) : [];
    const list = Array.isArray(parsed) ? parsed : [];
    const withoutCurrent = list.filter(it => phoneDigits(it?.phone) !== phoneDigits(phone));
    const next = [ {
      name: name,
      phone: phone,
      savedAt: (new Date).toISOString()
    }, ...withoutCurrent ].slice(0, 500);
    saveToStorage(STORAGE.customers, JSON.stringify(next));
    emitChange("customers");
    return next;
  }
  function configReset() {
    const ok = saveToStorage(STORAGE.config, JSON.stringify({}));
    if (ok) emitChange("config");
    return ok;
  }
  function customersLoad() {
    const stored = loadFromStorage(STORAGE.customers);
    const parsed = stored ? safeJsonParse(stored, []) : [];
    return Array.isArray(parsed) ? parsed : [];
  }
  function customersSave(list) {
    const clean = Array.isArray(list) ? list : [];
    const ok = saveToStorage(STORAGE.customers, JSON.stringify(clean));
    if (ok) emitChange("customers");
    return ok;
  }
  function customerUpsert(customer) {
    const phone = normalizePhone(customer?.phone);
    if (!isPhone(phone)) return null;
    const list = customersLoad();
    const idx = list.findIndex(c => phoneDigits(c.phone) === phoneDigits(phone));
    const existing = idx >= 0 ? list[idx] : {};
    const next = {
      ...existing,
      ...customer,
      name: cleanName(customer?.name) || existing.name || "",
      phone: phone,
      email: typeof customer?.email === "string" ? customer.email.trim() : existing.email || "",
      city: typeof customer?.city === "string" ? customer.city.trim() : existing.city || "",
      address: typeof customer?.address === "string" ? customer.address.trim() : existing.address || "",
      savedAt: existing.savedAt || (new Date).toISOString(),
      updatedAt: (new Date).toISOString()
    };
    if (idx >= 0) list[idx] = next; else list.unshift(next);
    customersSave(list);
    return next;
  }
  function customerDelete(phone) {
    const clean = normalizePhone(phone);
    if (!clean) return false;
    const list = customersLoad().filter(c => phoneDigits(c.phone) !== phoneDigits(clean));
    return customersSave(list);
  }
  function setAccount(name, phone) {
    const clean = cleanName(name);
    const normalizedPhone = normalizePhone(phone);
    if (!clean || !isPhone(normalizedPhone)) return null;
    const current = getAccount();
    const shouldMergeGuest = current?.phoneKey !== phoneDigits(normalizedPhone);
    const guestCart = shouldMergeGuest ? readCartFromKey(STORAGE.cart) : {
      items: []
    };
    const userKey = cartKeyForPhone(normalizedPhone);
    const userCart = readCartFromKey(userKey);
    writeCartToKey(userKey, shouldMergeGuest ? mergeCarts(userCart, guestCart) : userCart);
    try {
      localStorage.removeItem(STORAGE.cart);
    } catch {}
    const account = {
      name: clean,
      phone: normalizedPhone
    };
    saveToStorage(STORAGE.account, JSON.stringify(account));
    rememberCustomer(account);
    return {
      ...account,
      phoneKey: phoneDigits(normalizedPhone)
    };
  }
  function clearAccount() {
    try {
      localStorage.removeItem(STORAGE.account);
    } catch {}
  }
  function moneyFormatter(config) {
    const locale = config?.locale || "ar-EG";
    const currency = config?.currency || "EGP";
    try {
      return new Intl.NumberFormat(locale, {
        style: "currency",
        currency: currency
      });
    } catch {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD"
      });
    }
  }
  function setText(sel, text) {
    const el = typeof sel === "string" ? document.querySelector(sel) : sel;
    if (!el) return;
    el.textContent = text;
  }
  function getConfig() {
    const stored = loadFromStorage(STORAGE.config);
    const override = stored ? safeJsonParse(stored, null) : null;
    const base = window.STORE_CONFIG || {};
    return {
      ...base,
      ...override,
      name: typeof override?.name === "string" ? override.name : base.name || "متجر",
      tagline: typeof override?.tagline === "string" ? override.tagline : base.tagline || "",
      title: typeof override?.title === "string" ? override.title : base.title || "",
      locale: typeof override?.locale === "string" ? override.locale : base.locale || "ar-EG",
      currency: typeof override?.currency === "string" ? override.currency : base.currency || "EGP",
      whatsappPhone: typeof override?.whatsappPhone === "string" && override.whatsappPhone.trim() ? override.whatsappPhone : base.whatsappPhone || "",
      whatsappLink: typeof override?.whatsappLink === "string" && override.whatsappLink.trim() ? override.whatsappLink : base.whatsappLink || "",
      adminPassword: typeof override?.adminPassword === "string" ? override.adminPassword : base.adminPassword || "admin123",
      shipping: {
        flatFee: Number.isFinite(Number(override?.shipping?.flatFee)) ? Number(override.shipping.flatFee) : Number(base?.shipping?.flatFee || 0),
        freeOver: Number.isFinite(Number(override?.shipping?.freeOver)) ? Number(override.shipping.freeOver) : Number(base?.shipping?.freeOver || 0)
      }
    };
  }
  function configSave(partial) {
    if (!partial || typeof partial !== "object") return false;
    const stored = loadFromStorage(STORAGE.config);
    const current = stored ? safeJsonParse(stored, {}) : {};
    const next = {
      ...current || {},
      ...partial
    };
    const ok = saveToStorage(STORAGE.config, JSON.stringify(next));
    if (ok) emitChange("config");
    return ok;
  }
  function loadProducts() {
    const stored = loadFromStorage(STORAGE.products);
    const parsed = stored ? safeJsonParse(stored, null) : null;
    const base = Array.isArray(window.STORE_PRODUCTS) ? window.STORE_PRODUCTS : [];
    const list = Array.isArray(parsed) ? parsed : base;
    return list.map(p => ({
      id: String(p?.id || "").trim(),
      name: String(p?.name || "").trim(),
      sku: p?.sku ? String(p.sku).trim() : "",
      stock: p?.stock == null ? null : finiteNumber(p.stock, null),
      price: finiteNumber(p?.price, 0),
      compareAt: p?.compareAt == null ? null : finiteNumber(p.compareAt, null),
      category: String(p?.category || "أخرى").trim(),
      badge: p?.badge ? String(p.badge) : "",
      images: normalizeImages(p?.images),
      description: String(p?.description || "").trim(),
      highlights: Array.isArray(p?.highlights) ? p.highlights.map(s => String(s).trim()).filter(Boolean) : [],
      specs: Array.isArray(p?.specs) ? p.specs.map(it => ({
        label: String(it?.label || "").trim(),
        value: String(it?.value || "").trim()
      })).filter(it => it.label && it.value) : [],
      colors: Array.isArray(p?.colors) ? p.colors.slice() : [],
      sizes: Array.isArray(p?.sizes) ? p.sizes.slice() : [],
      featured: !!p?.featured
    })).filter(p => p.id && p.name);
  }
  function getProductById(products, id) {
    return products.find(p => p.id === id) || null;
  }
  function productsSave(products) {
    const list = Array.isArray(products) ? products : [];
    const ok = saveToStorage(STORAGE.products, JSON.stringify(list));
    if (ok) emitChange("products");
    return ok;
  }
  function productUpsert(product) {
    if (!product || !product.id) return null;
    const list = loadProducts();
    const idx = list.findIndex(p => p.id === product.id);
    if (idx >= 0) list[idx] = {
      ...list[idx],
      ...product
    }; else list.unshift(product);
    productsSave(list);
    return getProductById(loadProducts(), product.id);
  }
  function productDelete(id) {
    const clean = String(id || "").trim();
    if (!clean) return false;
    const list = loadProducts().filter(p => p.id !== clean);
    return productsSave(list);
  }
  function productDuplicate(id) {
    const source = getProductById(loadProducts(), id);
    if (!source) return null;
    const copy = {
      ...source,
      id: "p-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: source.name + " (نسخة)",
      sku: source.sku ? source.sku + "-copy" : ""
    };
    productUpsert(copy);
    return copy;
  }
  function cartLoad() {
    return readCartFromKey(currentCartKey());
  }
  function cartSave(cart) {
    const ok = writeCartToKey(currentCartKey(), cart);
    if (ok) emitChange("cart");
    return ok;
  }
  function cartSetQty(productId, qty) {
    const cart = cartLoad();
    const nextQty = clampInt(qty, 0, 99);
    const idx = cart.items.findIndex(it => it.id === productId);
    if (nextQty <= 0) {
      if (idx >= 0) cart.items.splice(idx, 1);
    } else if (idx >= 0) {
      cart.items[idx].qty = nextQty;
    } else {
      cart.items.push({
        id: productId,
        qty: nextQty
      });
    }
    cartSave(cart);
    return cart;
  }
  function cartAdd(productId, qty) {
    const cart = cartLoad();
    const addQty = clampInt(qty ?? 1, 1, 99);
    const idx = cart.items.findIndex(it => it.id === productId);
    if (idx >= 0) cart.items[idx].qty = clampInt(cart.items[idx].qty + addQty, 1, 99); else cart.items.push({
      id: productId,
      qty: addQty
    });
    cartSave(cart);
    return cart;
  }
  function cartClear() {
    const cart = {
      items: []
    };
    cartSave(cart);
    return cart;
  }
  function cartCount(cart) {
    return cart.items.reduce((sum, it) => sum + (it.qty || 0), 0);
  }
  function cartSubtotal(products, cart) {
    return (cart?.items || []).reduce((sum, it) => {
      const p = getProductById(products, it.id);
      if (!p) return sum;
      const price = Math.max(0, Number(p.price || 0));
      const qty = clampInt(it.qty ?? 1, 1, 99);
      return sum + price * qty;
    }, 0);
  }
  function wishlistKeyForPhone(phone) {
    const clean = phoneDigits(phone);
    return clean ? STORAGE.wishlist + ":phone:" + encodeURIComponent(clean) : STORAGE.wishlist;
  }
  function currentWishlistKey() {
    const account = getAccount();
    return account?.phoneKey ? wishlistKeyForPhone(account.phoneKey) : STORAGE.wishlist;
  }
  function readWishlistFromKey(key) {
    const stored = loadFromStorage(key);
    const parsed = stored ? safeJsonParse(stored, null) : null;
    if (!Array.isArray(parsed)) return [];
    return [ ...new Set(parsed.map(id => String(id || "")).filter(Boolean)) ];
  }
  function writeWishlistToKey(key, ids) {
    return saveToStorage(key, JSON.stringify(Array.isArray(ids) ? ids : []));
  }
  function wishlistLoad() {
    return readWishlistFromKey(currentWishlistKey());
  }
  function wishlistSave(ids) {
    const ok = writeWishlistToKey(currentWishlistKey(), ids);
    if (ok) emitChange("wishlist");
    return ok;
  }
  function wishlistHas(productId) {
    return wishlistLoad().includes(String(productId));
  }
  function wishlistAdd(productId) {
    const ids = wishlistLoad();
    const id = String(productId);
    if (!ids.includes(id)) ids.push(id);
    wishlistSave(ids);
    return ids;
  }
  function wishlistRemove(productId) {
    const id = String(productId);
    const ids = wishlistLoad().filter(existing => existing !== id);
    wishlistSave(ids);
    return ids;
  }
  function wishlistToggle(productId) {
    const id = String(productId);
    const wasSaved = wishlistHas(id);
    const ids = wasSaved ? wishlistLoad().filter(existing => existing !== id) : [ ...wishlistLoad(), id ];
    wishlistSave(ids);
    return !wasSaved;
  }
  function wishlistClear() {
    wishlistSave([]);
  }
  function wishlistCount() {
    return wishlistLoad().length;
  }
  function shippingFee(config, subtotal) {
    if (Number(subtotal || 0) <= 0) return 0;
    const flat = Number(config?.shipping?.flatFee || 0);
    const freeOver = Number(config?.shipping?.freeOver || 0);
    if (freeOver > 0 && subtotal >= freeOver) return 0;
    return Math.max(0, flat);
  }
  const ORDER_STATUSES = {
    pending: "قيد المراجعة",
    approved: "تم قبول الطلب",
    rejected: "مرفوض",
    shipped: "تم الشحن",
    delivered: "تم التسليم",
    cancelled: "ملغي"
  };
  function normalizeOrder(order) {
    if (!order || typeof order !== "object") return null;
    const id = String(order.id || "").trim();
    if (!id) return null;
    const customer = order.customer || {};
    const status = ORDER_STATUSES[order.status] ? order.status : "pending";
    return {
      ...order,
      id: id,
      status: status,
      archived: Boolean(order.archived),
      createdAt: order.createdAt || (new Date).toISOString(),
      updatedAt: order.updatedAt || order.createdAt || (new Date).toISOString(),
      customer: {
        ...customer,
        name: cleanName(customer.name),
        phone: normalizePhone(customer.phone),
        phoneKey: phoneDigits(customer.phone)
      },
      items: Array.isArray(order.items) ? order.items : [],
      history: Array.isArray(order.history) ? order.history : []
    };
  }
  function ordersLoad() {
    const stored = loadFromStorage(STORAGE.orders);
    const parsed = stored ? safeJsonParse(stored, []) : [];
    return (Array.isArray(parsed) ? parsed : []).map(normalizeOrder).filter(Boolean);
  }
  function ordersSave(orders) {
    const list = (Array.isArray(orders) ? orders : []).map(normalizeOrder).filter(Boolean);
    const ok = saveToStorage(STORAGE.orders, JSON.stringify(list));
    if (ok) emitChange("orders");
    return ok;
  }
  function orderGet(id) {
    const clean = String(id || "").trim();
    return ordersLoad().find(order => order.id === clean) || null;
  }
  function orderUpsert(order) {
    const next = normalizeOrder(order);
    if (!next) return null;
    const list = ordersLoad();
    const idx = list.findIndex(it => it.id === next.id);
    if (idx >= 0) list[idx] = next; else list.unshift(next);
    ordersSave(list);
    saveToStorage(STORAGE.lastOrder, JSON.stringify(next));
    return next;
  }
  function orderSetStatus(id, status, note) {
    if (!ORDER_STATUSES[status]) return null;
    const order = orderGet(id);
    if (!order) return null;
    const now = (new Date).toISOString();
    const history = Array.isArray(order.history) ? order.history.slice() : [];
    history.push({
      status: status,
      note: String(note || "").trim(),
      at: now
    });
    return orderUpsert({
      ...order,
      status: status,
      updatedAt: now,
      history: history
    });
  }
  function orderDelete(id) {
    const clean = String(id || "").trim();
    if (!clean) return false;
    const list = ordersLoad().filter(o => o.id !== clean);
    return ordersSave(list);
  }
  function orderArchive(id) {
    const order = orderGet(id);
    if (!order) return null;
    return orderUpsert({
      ...order,
      archived: true,
      updatedAt: (new Date).toISOString()
    });
  }
  function orderRestore(id) {
    const order = orderGet(id);
    if (!order) return null;
    return orderUpsert({
      ...order,
      archived: false,
      updatedAt: (new Date).toISOString()
    });
  }
  function ordersForAccount(account) {
    const acc = account || getAccount();
    if (!acc?.phoneKey) return [];
    return ordersLoad().filter(order => phoneDigits(order.customer?.phone) === acc.phoneKey);
  }
  function orderStatusLabel(status) {
    return ORDER_STATUSES[status] || ORDER_STATUSES.pending;
  }
  function couponsLoad() {
    const stored = loadFromStorage(STORAGE.coupons);
    const parsed = stored ? safeJsonParse(stored, []) : [];
    return Array.isArray(parsed) ? parsed : [];
  }
  function couponsSave(list) {
    const clean = Array.isArray(list) ? list : [];
    const ok = saveToStorage(STORAGE.coupons, JSON.stringify(clean));
    if (ok) emitChange("coupons");
    return ok;
  }
  function couponUpsert(coupon) {
    const code = String(coupon?.code || "").trim().toUpperCase();
    if (!code) return null;
    const list = couponsLoad();
    const idx = list.findIndex(c => String(c.code).toUpperCase() === code);
    const existing = idx >= 0 ? list[idx] : {};
    const next = {
      ...existing,
      ...coupon,
      code: code,
      type: coupon?.type === "fixed" ? "fixed" : "percent",
      value: finiteNumber(coupon?.value, existing.value || 0),
      name: typeof coupon?.name === "string" ? coupon.name : existing.name || "",
      minOrder: coupon?.minOrder == null || coupon.minOrder === "" ? existing.minOrder ?? null : finiteNumber(coupon.minOrder, null),
      maxDiscount: coupon?.maxDiscount == null || coupon.maxDiscount === "" ? existing.maxDiscount ?? null : finiteNumber(coupon.maxDiscount, null),
      startDate: coupon?.startDate || existing.startDate || null,
      active: coupon?.active !== false,
      expiresAt: coupon?.expiresAt !== undefined ? coupon.expiresAt : existing.expiresAt || null,
      usageLimit: coupon?.usageLimit === undefined ? existing.usageLimit ?? null : coupon.usageLimit === "" || coupon.usageLimit == null ? null : finiteNumber(coupon.usageLimit, null),
      usedCount: finiteNumber(existing.usedCount, 0),
      createdAt: existing.createdAt || (new Date).toISOString()
    };
    if (idx >= 0) list[idx] = next; else list.unshift(next);
    couponsSave(list);
    return next;
  }
  function couponDelete(code) {
    const clean = String(code || "").trim().toUpperCase();
    if (!clean) return false;
    const list = couponsLoad().filter(c => String(c.code).toUpperCase() !== clean);
    return couponsSave(list);
  }
  function couponSetActive(code, active) {
    const clean = String(code || "").trim().toUpperCase();
    const list = couponsLoad();
    const idx = list.findIndex(c => String(c.code).toUpperCase() === clean);
    if (idx < 0) return null;
    list[idx] = {
      ...list[idx],
      active: !!active
    };
    couponsSave(list);
    return list[idx];
  }
  function couponValidate(code, subtotal) {
    const clean = String(code || "").trim().toUpperCase();
    if (!clean) return {
      ok: false,
      reason: "NOT_FOUND"
    };
    const coupon = couponsLoad().find(c => String(c.code).toUpperCase() === clean);
    if (!coupon) return {
      ok: false,
      reason: "NOT_FOUND"
    };
    if (!coupon.active) return {
      ok: false,
      reason: "INACTIVE"
    };
    if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
      return {
        ok: false,
        reason: "EXPIRED"
      };
    }
    if (coupon.startDate && new Date(coupon.startDate).getTime() > Date.now()) {
      return {
        ok: false,
        reason: "NOT_STARTED"
      };
    }
    if (coupon.usageLimit != null && finiteNumber(coupon.usedCount, 0) >= coupon.usageLimit) {
      return {
        ok: false,
        reason: "LIMIT_REACHED"
      };
    }
    const base = Math.max(0, finiteNumber(subtotal, 0));
    if (coupon.minOrder != null && base < coupon.minOrder) {
      return {
        ok: false,
        reason: "MIN_ORDER",
        minOrder: coupon.minOrder
      };
    }
    let discount = coupon.type === "fixed" ? Math.min(base, Math.max(0, coupon.value)) : Math.round(base * (Math.max(0, coupon.value) / 100));
    if (coupon.maxDiscount != null) discount = Math.min(discount, coupon.maxDiscount);
    return {
      ok: true,
      coupon: coupon,
      discount: discount
    };
  }
  function couponRedeem(code) {
    const clean = String(code || "").trim().toUpperCase();
    const list = couponsLoad();
    const idx = list.findIndex(c => String(c.code).toUpperCase() === clean);
    if (idx < 0) return null;
    list[idx] = {
      ...list[idx],
      usedCount: finiteNumber(list[idx].usedCount, 0) + 1
    };
    couponsSave(list);
    return list[idx];
  }
  const REVIEW_STATUSES = new Set([ "pending", "approved", "rejected" ]);
  function reviewsLoad() {
    const stored = loadFromStorage(STORAGE.reviews);
    const parsed = stored ? safeJsonParse(stored, []) : [];
    return Array.isArray(parsed) ? parsed : [];
  }
  function reviewsSave(list) {
    const clean = Array.isArray(list) ? list : [];
    const ok = saveToStorage(STORAGE.reviews, JSON.stringify(clean));
    if (ok) emitChange("reviews");
    return ok;
  }
  function reviewUpsert(review) {
    const list = reviewsLoad();
    const id = review?.id || "rv-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const idx = list.findIndex(r => r.id === id);
    const next = {
      id: id,
      productId: review?.productId || null,
      customerName: cleanName(review?.customerName) || "عميل",
      rating: Math.min(5, Math.max(1, Math.round(finiteNumber(review?.rating, 5)))),
      text: String(review?.text || "").trim(),
      status: REVIEW_STATUSES.has(review?.status) ? review.status : "pending",
      createdAt: idx >= 0 ? list[idx].createdAt : (new Date).toISOString()
    };
    if (idx >= 0) list[idx] = next; else list.unshift(next);
    reviewsSave(list);
    return next;
  }
  function reviewSetStatus(id, status) {
    if (!REVIEW_STATUSES.has(status)) return null;
    const list = reviewsLoad();
    const idx = list.findIndex(r => r.id === id);
    if (idx < 0) return null;
    list[idx] = {
      ...list[idx],
      status: status
    };
    reviewsSave(list);
    return list[idx];
  }
  function reviewDelete(id) {
    const list = reviewsLoad().filter(r => r.id !== id);
    return reviewsSave(list);
  }
  function setTheme(theme) {
    const next = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    saveToStorage(STORAGE.theme, next);
    return next;
  }
  function initTheme() {
    const stored = loadFromStorage(STORAGE.theme);
    if (stored === "dark" || stored === "light") return setTheme(stored);
    const prefersDark = typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;
    return setTheme(prefersDark ? "dark" : "light");
  }
  function toast(title, subtitle) {
    const host = document.getElementById("toastHost");
    if (!host) return;
    const wrap = document.createElement("div");
    wrap.className = "toast";
    const strong = document.createElement("strong");
    strong.textContent = title;
    const span = document.createElement("span");
    span.textContent = subtitle || "";
    wrap.appendChild(strong);
    wrap.appendChild(span);
    host.appendChild(wrap);
    window.setTimeout(() => wrap.remove(), 2200);
  }
  function iconSvg(name) {
    const stroke = "currentColor";
    const common = 'fill="none" stroke="' + stroke + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
    switch (name) {
     case "search":
      return '<svg viewBox="0 0 24 24" ' + common + '><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/></svg>';

     case "zoom":
      return '<svg viewBox="0 0 24 24" ' + common + '><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/><path d="M11 8v6"/><path d="M8 11h6"/></svg>';

     case "cart":
      return '<svg viewBox="0 0 24 24" ' + common + '><path d="M6 7h15l-1.5 8H8L6 4H3"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></svg>';

     case "orders":
      return '<svg viewBox="0 0 24 24" ' + common + '><path d="M4 7l8-4 8 4-8 4-8-4z"/><path d="M4 7v10l8 4 8-4V7"/><path d="M12 11v10"/></svg>';

     case "close":
      return '<svg viewBox="0 0 24 24" ' + common + '><path d="M18 6L6 18"/><path d="M6 6l12 12"/></svg>';

     case "theme":
      return '<svg viewBox="0 0 24 24" ' + common + '><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

     case "user":
      return '<svg viewBox="0 0 24 24" ' + common + '><path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="7" r="4"/></svg>';

     case "minus":
      return '<svg viewBox="0 0 24 24" ' + common + '><path d="M5 12h14"/></svg>';

     case "plus":
      return '<svg viewBox="0 0 24 24" ' + common + '><path d="M12 5v14"/><path d="M5 12h14"/></svg>';

     case "trash":
      return '<svg viewBox="0 0 24 24" ' + common + '><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 16H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>';

     case "back":
      return '<svg viewBox="0 0 24 24" ' + common + '><path d="M15 18l-6-6 6-6"/></svg>';

     case "reset":
      return '<svg viewBox="0 0 24 24" ' + common + '><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 3v6h6"/></svg>';

     case "menu":
      return '<svg viewBox="0 0 24 24" ' + common + '><path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/></svg>';

     case "heart":
      return '<svg viewBox="0 0 24 24" ' + common + '><path d="M12 21s-7.5-4.6-10-9.3C.5 8.1 2.3 5 5.6 5c1.9 0 3.4 1 4.4 2.5C11 6 12.5 5 14.4 5c3.3 0 5.1 3.1 3.6 6.7C19.5 16.4 12 21 12 21z"/></svg>';

     default:
      return "";
    }
  }
  function hydrateIcons() {
    document.querySelectorAll("[data-icon]").forEach(el => {
      const name = el.getAttribute("data-icon");
      const svg = iconSvg(name);
      if (!svg) return;
      el.innerHTML = svg;
    });
  }
  function hydrateBrand() {
    const config = getConfig();
    setText("[data-store-name]", config.name);
    setText("[data-store-tagline]", config.tagline);
    setText("[data-store-title]", config.title || "المنتجات");
    document.title = config.name || document.title;
    return config;
  }
  function wireAccount() {
    const openBtn = document.getElementById("accountOpen");
    if (!openBtn || document.body.dataset.accountWired === "true") return;
    document.body.dataset.accountWired = "true";
    const overlay = document.createElement("div");
    overlay.className = "account-overlay";
    overlay.hidden = true;
    overlay.innerHTML = '<form class="account-box" id="accountForm" novalidate>' + '<div class="drawer-head">' + '<h2 class="drawer-title">الحساب</h2>' + '<button class="icon-btn" type="button" id="accountClose" aria-label="إغلاق" title="إغلاق"><span class="icon" data-icon="close"></span></button>' + "</div>" + '<div class="account-body">' + '<label class="field"><span class="field-label">اسم العميل</span><input id="accountName" type="text" autocomplete="name" placeholder="اسمك" required /></label>' + '<label class="field"><span class="field-label">رقم الموبايل</span><input id="accountPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+2010..." required /></label>' + '<div class="drawer-actions account-actions"><button class="btn btn-primary" type="submit">حفظ</button><button class="btn btn-ghost" type="button" id="accountLogout">خروج</button></div>' + '<p class="muted tiny" id="accountStatus"></p>' + "</div>" + "</form>";
    document.body.appendChild(overlay);
    const form = document.getElementById("accountForm");
    const closeBtn = document.getElementById("accountClose");
    const logoutBtn = document.getElementById("accountLogout");
    const nameInput = document.getElementById("accountName");
    const phoneInput = document.getElementById("accountPhone");
    const status = document.getElementById("accountStatus");
    function refresh() {
      const account = getAccount();
      openBtn.classList.toggle("is-active", Boolean(account));
      openBtn.title = account ? account.name + " - " + account.phone : "الحساب";
      if (nameInput) nameInput.value = account?.name || "";
      if (phoneInput) phoneInput.value = account?.phone || "";
      if (status) status.textContent = account ? "السلة محفوظة على: " + account.name : "السلة الحالية محفوظة كزائر.";
      if (logoutBtn) logoutBtn.hidden = !account;
    }
    function setOpen(isOpen) {
      overlay.hidden = !isOpen;
      overlay.setAttribute("aria-hidden", isOpen ? "false" : "true");
      if (isOpen) {
        refresh();
        nameInput?.focus();
        hydrateIcons();
      }
    }
    openBtn.addEventListener("click", () => setOpen(true));
    closeBtn?.addEventListener("click", () => setOpen(false));
    overlay.addEventListener("click", e => {
      if (e.target === overlay) setOpen(false);
    });
    form?.addEventListener("submit", e => {
      e.preventDefault();
      const account = setAccount(nameInput?.value, phoneInput?.value);
      if (!account) {
        toast("بيانات ناقصة", "اكتب الاسم ورقم الموبايل");
        return;
      }
      refresh();
      setOpen(false);
      toast("تم حفظ الحساب", account.name);
      window.dispatchEvent(new CustomEvent("storefront:accountchange", {
        detail: account
      }));
    });
    logoutBtn?.addEventListener("click", () => {
      clearAccount();
      refresh();
      setOpen(false);
      toast("تم الخروج", "السلة الحالية رجعت كزائر");
      window.dispatchEvent(new CustomEvent("storefront:accountchange"));
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") setOpen(false);
    });
    refresh();
    hydrateIcons();
  }
  function wireMobileNav() {
    const toggles = document.querySelectorAll(".menu-toggle, #mobileNavOpen");
    if (!toggles.length || document.body.dataset.mobileNavWired === "true") return;
    document.body.dataset.mobileNavWired = "true";
    const overlay = document.createElement("div");
    overlay.className = "mnav-overlay";
    overlay.hidden = true;
    const panel = document.createElement("aside");
    panel.className = "mnav-panel";
    panel.setAttribute("aria-hidden", "true");
    panel.setAttribute("aria-label", "قائمة التنقل");
    panel.innerHTML = '<div class="drawer-head">' + '<span class="brand-name" id="mnavStoreName">متجري</span>' + '<button class="icon-btn" type="button" id="mobileNavClose" aria-label="إغلاق القائمة" title="إغلاق"><span class="icon" data-icon="close"></span></button>' + "</div>" + '<nav class="mnav-links" aria-label="روابط الموقع">' + '<a href="index.html"><span class="icon" data-icon="back" aria-hidden="true"></span>الرئيسية</a>' + '<a href="index.html#products"><span class="icon" data-icon="search" aria-hidden="true"></span>المنتجات</a>' + '<a href="index.html#categories"><span class="icon" data-icon="orders" aria-hidden="true"></span>التصنيفات</a>' + '<a href="track.html"><span class="icon" data-icon="orders" aria-hidden="true"></span>تتبع الطلب</a>' + '<a href="contact.html"><span class="icon" data-icon="user" aria-hidden="true"></span>تواصل معنا</a>' + "</nav>" + '<div class="mnav-foot">' + '<a href="terms.html">الشروط والأحكام</a>' + '<a href="privacy.html">سياسة الخصوصية</a>' + '<a href="shipping-returns.html">الشحن والإرجاع</a>' + "</div>";
    document.body.appendChild(overlay);
    document.body.appendChild(panel);
    const nameEl = panel.querySelector("#mnavStoreName");
    if (nameEl) nameEl.textContent = getConfig().name || nameEl.textContent;
    const closeBtn = panel.querySelector("#mobileNavClose");
    function setOpen(isOpen) {
      overlay.hidden = !isOpen;
      overlay.classList.toggle("active", isOpen);
      panel.classList.toggle("active", isOpen);
      panel.setAttribute("aria-hidden", isOpen ? "false" : "true");
      document.body.style.overflow = isOpen ? "hidden" : "";
      if (isOpen) hydrateIcons();
    }
    toggles.forEach(btn => btn.addEventListener("click", () => setOpen(true)));
    closeBtn?.addEventListener("click", () => setOpen(false));
    overlay.addEventListener("click", () => setOpen(false));
    panel.querySelectorAll("a").forEach(a => a.addEventListener("click", () => setOpen(false)));
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") setOpen(false);
    });
    hydrateBrand();
    hydrateIcons();
  }
  function wireCursor() {
    if (document.body.dataset.cursorWired === "true") return;
    if (typeof window.matchMedia !== "function") return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    document.body.dataset.cursorWired = "true";
    const dot = document.createElement("span");
    const ring = document.createElement("span");
    dot.className = "custom-cursor-dot";
    ring.className = "custom-cursor-ring";
    dot.setAttribute("aria-hidden", "true");
    ring.setAttribute("aria-hidden", "true");
    document.body.appendChild(dot);
    document.body.appendChild(ring);
    document.body.classList.add("has-custom-cursor");
    let x = window.innerWidth / 2;
    let y = window.innerHeight / 2;
    let raf = 0;
    function render() {
      raf = 0;
      dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      ring.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
    function schedule(e) {
      x = e.clientX;
      y = e.clientY;
      if (!raf) raf = window.requestAnimationFrame(render);
    }
    document.addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") return;
      schedule(e);
      dot.classList.add("is-visible");
      ring.classList.add("is-visible");
      const interactive = e.target?.closest?.("a, button, input, textarea, select, summary, .card, .product-slider");
      ring.classList.toggle("is-interactive", Boolean(interactive));
    });
    document.addEventListener("pointerdown", () => ring.classList.add("is-down"));
    document.addEventListener("pointerup", () => ring.classList.remove("is-down"));
    document.addEventListener("pointerleave", () => {
      dot.classList.remove("is-visible");
      ring.classList.remove("is-visible");
    });
  }
  function createGallery(container, imageList, options) {
    options = options || {};
    const images = Array.isArray(imageList) && imageList.length ? imageList.slice(0, 6) : [ undefined ];
    const multi = images.length > 1;
    const galleryWrap = document.createElement("div");
    galleryWrap.className = "pc-gallery";
    const imgEls = images.map((src, idx) => {
      const im = document.createElement("img");
      im.className = "pc-img" + (idx === 0 ? " pc-img--active" : "");
      im.loading = "lazy";
      im.decoding = "async";
      im.alt = options.alt || "";
      if (idx === 0 && typeof options.onFirstLoad === "function") {
        im.addEventListener("load", options.onFirstLoad);
        im.addEventListener("error", options.onFirstLoad);
      }
      setImage(im, src);
      galleryWrap.appendChild(im);
      return im;
    });
    let mediaLink = galleryWrap;
    if (options.href) {
      mediaLink = document.createElement("a");
      mediaLink.className = "pc-media-link";
      mediaLink.href = options.href;
      mediaLink.setAttribute("aria-label", options.alt || "فتح المنتج");
      mediaLink.appendChild(galleryWrap);
      if (typeof options.onNavigate === "function") {
        mediaLink.addEventListener("click", e => {
          e.preventDefault();
          options.onNavigate();
        });
      }
    }
    let dotEls = null;
    let frame = 0;
    function showFrame(i) {
      const total = images.length;
      frame = (i % total + total) % total;
      imgEls.forEach((im, idx) => im.classList.toggle("pc-img--active", idx === frame));
      if (dotEls) dotEls.forEach((d, idx) => d.classList.toggle("active", idx === frame));
    }
    function next() {
      showFrame(frame + 1);
    }
    function prev() {
      showFrame(frame - 1);
    }
    let dotsWrap = null;
    let arrowsWrap = null;
    if (multi) {
      dotsWrap = document.createElement("div");
      dotsWrap.className = "pc-gallery-dots";
      dotEls = images.map((_, idx) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = "pc-gallery-dot" + (idx === 0 ? " active" : "");
        dot.setAttribute("aria-label", "صورة " + (idx + 1));
        dot.addEventListener("click", e => {
          e.preventDefault();
          e.stopPropagation();
          showFrame(idx);
        });
        dotsWrap.appendChild(dot);
        return dot;
      });
      if (options.arrows !== false) {
        arrowsWrap = document.createElement("div");
        arrowsWrap.className = "pc-gallery-arrows";
        const prevBtn = document.createElement("button");
        prevBtn.type = "button";
        prevBtn.className = "pc-gallery-arrow pc-gallery-arrow--prev";
        prevBtn.setAttribute("aria-label", "الصورة السابقة");
        prevBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        prevBtn.addEventListener("click", e => {
          e.preventDefault();
          e.stopPropagation();
          prev();
        });
        const nextBtn = document.createElement("button");
        nextBtn.type = "button";
        nextBtn.className = "pc-gallery-arrow pc-gallery-arrow--next";
        nextBtn.setAttribute("aria-label", "الصورة التالية");
        nextBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        nextBtn.addEventListener("click", e => {
          e.preventDefault();
          e.stopPropagation();
          next();
        });
        arrowsWrap.appendChild(prevBtn);
        arrowsWrap.appendChild(nextBtn);
      }
      container.tabIndex = container.tabIndex && container.tabIndex > -1 ? container.tabIndex : 0;
      container.addEventListener("keydown", e => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          e.stopPropagation();
          prev();
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          e.stopPropagation();
          next();
        }
      });
      let touchStartX = null;
      galleryWrap.addEventListener("touchstart", e => {
        touchStartX = e.touches[0].clientX;
      }, {
        passive: true
      });
      galleryWrap.addEventListener("touchend", e => {
        if (touchStartX == null) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        if (Math.abs(dx) > 30) {
          if (dx < 0) next(); else prev();
        }
        touchStartX = null;
      });
      if (options.autoplay !== false) {
        let cycleTimer = null;
        container.addEventListener("mouseenter", () => {
          cycleTimer = window.setInterval(next, 900);
        });
        container.addEventListener("mouseleave", () => {
          if (cycleTimer) window.clearInterval(cycleTimer);
          showFrame(0);
        });
      }
    }
    return {
      mediaLink: mediaLink,
      dotsWrap: dotsWrap,
      arrowsWrap: arrowsWrap,
      imgEls: imgEls,
      showFrame: showFrame,
      next: next,
      prev: prev
    };
  }
  function productRatingSeed(product) {
    const seed = String(product?.id || product?.name || "").split("").reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
    const rating = 4.4 + seed % 5 / 10;
    const count = 18 + seed % 74;
    return {
      rating: Math.min(4.9, rating),
      count: count
    };
  }
  function buildProductCard(product, formatter, options) {
    options = options || {};
    const productUrl = "product.html?id=" + encodeURIComponent(product.id);
    const card = document.createElement("article");
    card.className = "product-card" + (options.variant === "compact" ? " product-card--compact" : "");
    card.tabIndex = 0;
    card.setAttribute("role", "link");
    card.setAttribute("aria-label", "فتح " + product.name);
    card.dataset.productId = product.id;
    function openProduct() {
      window.location.assign(productUrl);
    }
    const media = document.createElement("div");
    media.className = "pc-media";
    const skeleton = document.createElement("div");
    skeleton.className = "pc-skeleton";
    media.appendChild(skeleton);
    const imageList = Array.isArray(product.images) && product.images.length ? product.images.slice(0, 6) : [ undefined ];
    const gallery = createGallery(media, imageList, {
      alt: product.name,
      href: productUrl,
      onNavigate: openProduct,
      onFirstLoad: () => card.classList.add("pc-loaded")
    });
    if (gallery.imgEls[0]?.complete) card.classList.add("pc-loaded");
    media.appendChild(gallery.mediaLink);
    if (gallery.dotsWrap) media.appendChild(gallery.dotsWrap);
    if (gallery.arrowsWrap) media.appendChild(gallery.arrowsWrap);
    const discountPct = product.compareAt != null && Number.isFinite(product.compareAt) && product.compareAt > product.price ? Math.round((product.compareAt - product.price) / product.compareAt * 100) : null;
    if (discountPct) {
      const badge = document.createElement("span");
      badge.className = "pc-badge pc-badge--sale";
      badge.textContent = "-" + discountPct + "%";
      media.appendChild(badge);
    } else if (product.badge) {
      const badge = document.createElement("span");
      badge.className = "pc-badge";
      badge.textContent = product.badge;
      media.appendChild(badge);
    }
    if (options.showWishlist !== false) {
      const wishBtn = document.createElement("button");
      wishBtn.type = "button";
      wishBtn.className = "pc-wish-btn";
      const saved = options.showRemove ? true : wishlistHas(product.id);
      wishBtn.classList.toggle("is-saved", saved);
      wishBtn.setAttribute("aria-label", saved ? "إزالة من المفضلة" : "أضف للمفضلة");
      wishBtn.innerHTML = '<span class="pc-heart" aria-hidden="true">' + iconSvg("heart") + "</span>";
      wishBtn.addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        wishBtn.classList.add("pc-pulse");
        window.setTimeout(() => wishBtn.classList.remove("pc-pulse"), 320);
        if (options.showRemove) {
          wishlistRemove(product.id);
          wishBtn.classList.remove("is-saved");
          if (typeof options.onRemove === "function") options.onRemove(product.id);
          return;
        }
        const nowSaved = wishlistToggle(product.id);
        wishBtn.classList.toggle("is-saved", nowSaved);
        wishBtn.setAttribute("aria-label", nowSaved ? "إزالة من المفضلة" : "أضف للمفضلة");
        toast(nowSaved ? "أضيف للمفضلة" : "أُزيل من المفضلة", product.name);
      });
      media.appendChild(wishBtn);
    }
    const body = document.createElement("div");
    body.className = "pc-body";
    const cat = document.createElement("span");
    cat.className = "pc-category";
    cat.textContent = product.category || "";
    const title = document.createElement("h3");
    title.className = "pc-title";
    const titleLink = document.createElement("a");
    titleLink.href = productUrl;
    titleLink.textContent = product.name;
    titleLink.addEventListener("click", e => {
      e.preventDefault();
      openProduct();
    });
    title.appendChild(titleLink);
    const ratingData = productRatingSeed(product);
    const rating = document.createElement("div");
    rating.className = "pc-rating";
    rating.setAttribute("aria-label", "تقييم " + ratingData.rating.toFixed(1) + " من 5");
    const stars = document.createElement("span");
    stars.className = "pc-stars";
    stars.setAttribute("aria-hidden", "true");
    stars.textContent = "★★★★★";
    const score = document.createElement("span");
    score.className = "pc-score";
    score.textContent = ratingData.rating.toFixed(1);
    const count = document.createElement("span");
    count.className = "pc-count";
    count.textContent = "(" + ratingData.count + ")";
    rating.append(stars, score, count);
    const priceRow = document.createElement("div");
    priceRow.className = "pc-price-row";
    const price = document.createElement("span");
    price.className = "pc-price";
    price.textContent = formatter.format(product.price || 0);
    priceRow.appendChild(price);
    if (discountPct) {
      const old = document.createElement("span");
      old.className = "pc-price-old";
      old.textContent = formatter.format(product.compareAt);
      priceRow.appendChild(old);
    }
    const actions = document.createElement("div");
    actions.className = "pc-actions";
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "pc-add-btn btn btn-primary";
    addBtn.textContent = "إضافة للسلة";
    if (product.stock != null && product.stock <= 0) {
      addBtn.disabled = true;
      addBtn.textContent = "غير متاح";
    }
    addBtn.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();
      addBtn.classList.add("pc-pulse");
      window.setTimeout(() => addBtn.classList.remove("pc-pulse"), 300);
      if (typeof options.onAddToCart === "function") options.onAddToCart(product.id);
    });
    actions.appendChild(addBtn);
    body.append(cat, title, rating, priceRow, actions);
    card.append(media, body);
    card.addEventListener("click", e => {
      if (e.target.closest("button, input, select, textarea, a")) return;
      openProduct();
    });
    card.addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      if (e.target.closest("button, input, select, textarea, a")) return;
      e.preventDefault();
      openProduct();
    });
    return card;
  }
  function normalizeImagePath(path) {
    if (!path) return "../assets/products/placeholder.png";
    if (path.startsWith("http") || path.startsWith("data:") || path.startsWith("/")) {
      return path;
    }
    if (path.startsWith("assets/")) {
      return "../" + path;
    }
    return path;
  }
  window.Storefront = {
    STORAGE: STORAGE,
    FALLBACK_IMAGE: FALLBACK_IMAGE,
    buildProductCard: buildProductCard,
    createGallery: createGallery,
    productRatingSeed: productRatingSeed,
    safeJsonParse: safeJsonParse,
    loadFromStorage: loadFromStorage,
    saveToStorage: saveToStorage,
    clampInt: clampInt,
    finiteNumber: finiteNumber,
    normalizeImagePath: normalizeImagePath,
    normalizeImages: normalizeImages,
    normalizeVariantColors: normalizeVariantColors,
    normalizeVariantSizes: normalizeVariantSizes,
    resolveVariantImages: resolveVariantImages,
    resolveVariantCover: resolveVariantCover,
    resolveVariantStock: resolveVariantStock,
    resolveVariantSku: resolveVariantSku,
    setImage: setImage,
    normalizePhone: normalizePhone,
    phoneDigits: phoneDigits,
    isPhone: isPhone,
    cleanName: cleanName,
    getAccount: getAccount,
    setAccount: setAccount,
    clearAccount: clearAccount,
    rememberCustomer: rememberCustomer,
    customersLoad: customersLoad,
    customersSave: customersSave,
    customerUpsert: customerUpsert,
    customerDelete: customerDelete,
    moneyFormatter: moneyFormatter,
    getConfig: getConfig,
    configSave: configSave,
    configReset: configReset,
    loadProducts: loadProducts,
    getProductById: getProductById,
    productsSave: productsSave,
    productUpsert: productUpsert,
    productDelete: productDelete,
    productDuplicate: productDuplicate,
    emitChange: emitChange,
    cartLoad: cartLoad,
    cartSave: cartSave,
    cartAdd: cartAdd,
    cartSetQty: cartSetQty,
    cartClear: cartClear,
    cartCount: cartCount,
    cartSubtotal: cartSubtotal,
    wishlistLoad: wishlistLoad,
    wishlistSave: wishlistSave,
    wishlistHas: wishlistHas,
    wishlistAdd: wishlistAdd,
    wishlistRemove: wishlistRemove,
    wishlistToggle: wishlistToggle,
    wishlistClear: wishlistClear,
    wishlistCount: wishlistCount,
    shippingFee: shippingFee,
    ORDER_STATUSES: ORDER_STATUSES,
    ordersLoad: ordersLoad,
    ordersSave: ordersSave,
    orderGet: orderGet,
    orderUpsert: orderUpsert,
    orderSetStatus: orderSetStatus,
    orderDelete: orderDelete,
    orderArchive: orderArchive,
    orderRestore: orderRestore,
    ordersForAccount: ordersForAccount,
    orderStatusLabel: orderStatusLabel,
    couponsLoad: couponsLoad,
    couponsSave: couponsSave,
    couponUpsert: couponUpsert,
    couponDelete: couponDelete,
    couponSetActive: couponSetActive,
    couponValidate: couponValidate,
    couponRedeem: couponRedeem,
    reviewsLoad: reviewsLoad,
    reviewUpsert: reviewUpsert,
    reviewSetStatus: reviewSetStatus,
    reviewDelete: reviewDelete,
    initTheme: initTheme,
    setTheme: setTheme,
    toast: toast,
    hydrateIcons: hydrateIcons,
    hydrateBrand: hydrateBrand,
    wireAccount: wireAccount,
    wireMobileNav: wireMobileNav,
    wireCursor: wireCursor,
    wireLiveSync: wireLiveSync
  };
  wireLiveSync();
  document.addEventListener("DOMContentLoaded", () => {
    hydrateIcons();
    hydrateBrand();
    initTheme();
    wireAccount();
    wireMobileNav();
    wireCursor();
  });
})();