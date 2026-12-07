/**
 * ==================================================
 * MOODY  AI
 * ==================================================

 */

(() => {
  function qs(id) {
    return document.getElementById(id);
  }

  function el(tag, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    return node;
  }

  /*==================================================
    DOM INJECTION
  ==================================================*/

  function buildWidget(quickActions) {
    const root = el("div", "store-ai-widget");
    root.id = "moodyAiWidget";

    const toggle = el("input", "ai-toggle-check");
    toggle.type = "checkbox";
    toggle.id = "ai-toggle";

    const win = el("div", "ai-window");

    const header = el("header", "ai-header");
    header.innerHTML =
      '<div class="ai-header-info">' +
      '<div class="ai-avatar">🤖</div>' +
      '<div class="ai-header-text">' +
      "<h3>مساعد MOODY</h3>" +
      '<span class="ai-status"><span class="ai-dot"></span> متصل الآن</span>' +
      "</div>" +
      "</div>" +
      '<div class="ai-header-actions">' +
      '<button type="button" class="ai-icon-btn" id="aiThemeBtn" aria-label="تبديل المظهر">' +
      '<i class="ai-theme-icon-dark">🌙</i><i class="ai-theme-icon-light">☀️</i>' +
      "</button>" +
      '<label for="ai-toggle" class="ai-icon-btn" aria-label="إغلاق الشات">✕</label>' +
      "</div>";

    const body = el("div", "ai-body");
    body.id = "aiBody";

    const chips = el("div", "ai-suggestions-row");
    chips.innerHTML = quickActions
      .map((a) => '<button type="button" class="ai-chip" data-intent="' + a.intent + '">' + a.label + "</button>")
      .join("");

    const form = el("form", "ai-input-bar");
    form.id = "aiForm";
    form.innerHTML =
      '<input type="text" id="aiInput" placeholder="اسأل عن منتج أو اطلب تنسيق إطلالة..." autocomplete="off">' +
      '<button type="submit" class="ai-send-btn" aria-label="إرسال"><i>➤</i></button>';

    win.appendChild(header);
    win.appendChild(body);
    win.appendChild(chips);
    win.appendChild(form);

    root.appendChild(toggle);
    root.appendChild(win);

    document.body.appendChild(root);
    return { root, body, form, chips, header, toggle };
  }



  const INTENT_PATTERNS = {
    addToCart: /(ضيف|اضف|أضف|حط).*(سله|سلة|عربيت|عربية|كارت)|^add\b.*cart|^add\b/i,
    removeFromCart: /(شيل|احذف|امسح|الغي).*(سله|سلة|عربيت|عربية|كارت|اول|أول|first)|remove.*(cart|item)/i,
    clearCart: /(فضي|امسح كل|افرغ).*(سله|سلة)|clear cart/i,
    cartSummary: /(ايه|إيه|عندي ايه).*(سله|سلة)|فيها ايه|what.?s in my cart|my cart/i,
    wishlist: /(مفضل|wishlist|فيفوريت)/i,
    compare: /(قارن|مقارن|compare)/i,
    openCart: /(افتح|فتح|روح ل|وديني ل).*(سله|سلة|عربيت|عربية)|open cart/i,
    openShop: /(افتح|فتح|روح ل|وديني ل).*(متجر|منتجات|شوب)|open shop/i,
    openCheckout: /(اكمل|روح ل|وديني ل).*(شيك اوت|الدفع|checkout)|go to checkout/i,
    openTrack: /(افتح|فتح|روح ل|وديني ل).*(تتبع|تراك)|open track/i,
    openContact: /(افتح|فتح|روح ل|وديني ل).*(تواصل|كونتاكت|contact)/i,
    openAbout: /(افتح|فتح|روح ل|وديني ل).*(نبذه|نبذة|عننا|about)/i,
    openWishlist: /(افتح|فتح|روح ل|وديني ل).*(مفضل|wishlist)/i,
    trackOrder: /(تتبع|فين طلبي|وين طلبي|track.*(order)|where.*(order|shipment))/i,
    cheaper: /(ارخص|اوفر|أوفر|cheaper)/i,
    premium: /(ارقى|أرقى|احسن|أحسن|premium|افخم|أفخم)/i,
    similar: /(زي ده|شبه ده|شبهه|similar)/i,
    outfit: /(إطلاله|اطلاله|إطلالة|اطلالة|outfit|لبس كامل|تنسيقة)/i
  };

  function detectIntent(text) {
    const t = String(text || "");
    for (const [intent, re] of Object.entries(INTENT_PATTERNS)) {
      if (re.test(t)) return intent;
    }
    return null;
  }

 

  function renderProducts(body, products, formatter, ctx, introText) {
    const UI = window.MoodyAIUI;
    if (introText) UI.addBotText(body, introText);
    products.forEach((p) =>
      UI.addProductCard(body, p, formatter, {
        onAdd: ctx.onAdd,
        onToggleWishlist: ctx.onToggleWishlist,
        onToggleCompare: ctx.onToggleCompare
      })
    );
  }

  function handleAddToCart(text, ctx) {
    const { body, products, Search, Prompts, UI, onAdd } = ctx;
    const matches = Search.search(products, text, { limit: 1 });
    const product = matches[0];
    if (!product) {
      UI.addBotText(body, Prompts.CART_PROMPT.notFound);
      return;
    }
    onAdd(product);
    UI.addBotText(body, Prompts.CART_PROMPT.added(product.name));
  }

  function handleRemoveFromCart(text, ctx) {
    const { body, products, Search, Prompts, UI, Actions } = ctx;
    const wantsFirst = /اول|أول|first/i.test(text);
    if (wantsFirst) {
      const removed = Actions.removeFirstCartItem();
      if (!removed) {
        UI.addBotText(body, Prompts.CART_PROMPT.empty);
        return;
      }
      UI.addBotText(body, Prompts.CART_PROMPT.removed(""));
      return;
    }
    const matches = Search.search(products, text, { limit: 1 });
    const product = matches[0];
    if (!product) {
      UI.addBotText(body, Prompts.CART_PROMPT.notFound);
      return;
    }
    Actions.removeFromCart(product.id);
    UI.addBotText(body, Prompts.CART_PROMPT.removed(product.name));
  }

  function handleClearCart(ctx) {
    const { body, Actions, Prompts, UI } = ctx;
    Actions.clearCart();
    UI.addBotText(body, Prompts.CART_PROMPT.cleared);
  }

  function handleCartSummary(ctx) {
    const { body, products, Actions, Prompts, UI, formatter } = ctx;
    const summary = Actions.getCartSummary(products);
    if (!summary.count) {
      UI.addBotText(body, Prompts.CART_PROMPT.empty);
      return;
    }
    UI.addBotText(body, Prompts.CART_PROMPT.summary(summary.count, formatter.format(summary.subtotal)));
    summary.items.forEach((line) =>
      UI.addProductCard(body, line.product, formatter, {
        onAdd: ctx.onAdd,
        onToggleWishlist: ctx.onToggleWishlist,
        onToggleCompare: ctx.onToggleCompare
      })
    );
  }

  function handleWishlistQuery(text, ctx) {
    const { body, products, Actions, Prompts, UI, formatter } = ctx;
    if (/(ضيف|اضف|أضف).*مفضل/i.test(text)) {
      const product = ctx.Search.search(products, text, { limit: 1 })[0];
      if (!product) {
        UI.addBotText(body, Prompts.CART_PROMPT.notFound);
        return;
      }
      Actions.addToWishlist(product.id);
      UI.addBotText(body, Prompts.WISHLIST_PROMPT.added(product.name));
      return;
    }
    const wl = window.MoodyContext.getWishlistContext(products);
    if (!wl.count) {
      UI.addBotText(body, Prompts.WISHLIST_PROMPT.empty);
      return;
    }
    UI.addBotText(body, Prompts.WISHLIST_PROMPT.summary(wl.count));
    wl.items.forEach((p) =>
      UI.addProductCard(body, p, formatter, {
        onAdd: ctx.onAdd,
        onToggleWishlist: ctx.onToggleWishlist,
        onToggleCompare: ctx.onToggleCompare
      })
    );
  }

  function handleCompareQuery(text, ctx) {
    const { body, products, Actions, Prompts, UI, formatter } = ctx;
    if (/(ضيف|اضف|أضف)/i.test(text)) {
      const product = ctx.Search.search(products, text, { limit: 1 })[0];
      if (!product) {
        UI.addBotText(body, Prompts.CART_PROMPT.notFound);
        return;
      }
      const result = Actions.toggleCompare(product.id);
      if (result.full) {
        UI.addBotText(body, Prompts.COMPARE_PROMPT.full);
        return;
      }
      UI.addBotText(
        body,
        result.added ? Prompts.COMPARE_PROMPT.added(product.name) : Prompts.COMPARE_PROMPT.removed(product.name)
      );
      return;
    }
    const list = Actions.getCompareList(products);
    if (!list.length) {
      UI.addBotText(body, Prompts.COMPARE_PROMPT.empty);
      return;
    }
    list.forEach((p) =>
      UI.addProductCard(body, p, formatter, {
        onAdd: ctx.onAdd,
        onToggleWishlist: ctx.onToggleWishlist,
        onToggleCompare: ctx.onToggleCompare
      })
    );
  }

  async function handleNavigation(intent, ctx) {
    const { body, Actions, Prompts, UI } = ctx;
    const map = {
      openCart: "cart",
      openShop: "shop",
      openCheckout: "checkout",
      openTrack: "track",
      openContact: "contact",
      openAbout: "about",
      openWishlist: "wishlist"
    };
    const result = await Actions.navigateTo(map[intent]);
    UI.addBotText(body, Prompts.NAV_PROMPT[result.status] || Prompts.NAV_PROMPT.unavailable);
  }

  function handleTrackOrder(text, ctx) {
    const { body, Actions, Prompts, UI } = ctx;
    const phoneMatch = text.match(/01[0-25][0-9]{8}/);
    const idMatch = text.match(/#?([A-Za-z0-9-]{5,})/);

    if (!phoneMatch && !ctx.snapshot.customer) {
      UI.addBotText(body, Prompts.TRACK_ORDER_PROMPT.needInfo);
      return;
    }

    const orders = Actions.trackOrder({
      phone: phoneMatch ? phoneMatch[0] : undefined,
      id: !phoneMatch && idMatch ? idMatch[1] : undefined
    });

    if (!orders.length) {
      UI.addBotText(body, Prompts.TRACK_ORDER_PROMPT.notFound);
      return;
    }

    UI.addBotText(body, Prompts.TRACK_ORDER_PROMPT.found(orders.length));
    orders.slice(0, 3).forEach((order) => {
      const label = window.Storefront.orderStatusLabel(order.status);
      UI.addBotText(body, "**#" + order.id + "** — " + Prompts.TRACK_ORDER_PROMPT.status(label));
    });
  }

  function handleRecommendation(intent, ctx) {
    const { body, products, Search, Prompts, UI, formatter, snapshot } = ctx;
    const product = snapshot.product;

    if (!product) {
      UI.addBotText(body, Prompts.NO_RESULTS_PROMPT);
      return;
    }

    if (intent === "cheaper") {
      renderProducts(
        body,
        Search.cheaperAlternatives(product, products),
        formatter,
        ctx,
        Prompts.PRODUCT_PROMPT.cheaperIntro
      );
      return;
    }
    if (intent === "premium") {
      renderProducts(
        body,
        Search.premiumAlternatives(product, products),
        formatter,
        ctx,
        Prompts.PRODUCT_PROMPT.premiumIntro
      );
      return;
    }
    renderProducts(body, Search.similarProducts(product, products), formatter, ctx, Prompts.PRODUCT_PROMPT.similarIntro);
  }

  function generateReply(intentOrText, ctx) {
    const { body } = ctx;
    const UI = window.MoodyAIUI;

    const typingEl = UI.addTyping(body);

    window.setTimeout(async () => {
      UI.removeTyping(typingEl);
      await routeReply(intentOrText, ctx);
    }, 550 + Math.random() * 300);
  }

  async function routeReply(intentOrText, ctx) {
    const { body, products, formatter, Prompts, Search, UI } = ctx;

    // Fixed chip intents (existing behavior, preserved + extended)
    if (intentOrText === "outfit") {
      const summary = window.MoodyMemory.describePreferences();
      UI.addBotText(body, summary ? Prompts.OUTFIT_BUILDER_PROMPT.withPreferences(summary) : Prompts.OUTFIT_PROMPT);
      UI.addOutfitCard(body, Search.pickOutfit(products));
      return;
    }
    if (intentOrText === "bestsellers") {
      renderProducts(body, Search.bestSellers(products), formatter, ctx, Prompts.PRODUCT_PROMPT.bestsellersIntro);
      return;
    }
    if (intentOrText === "new_arrivals") {
      renderProducts(body, Search.newArrivals(products), formatter, ctx, Prompts.PRODUCT_PROMPT.newArrivalsIntro);
      return;
    }
    if (intentOrText === "deals") {
      const deals = Search.todaysDeals(products);
      if (!deals.length) {
        UI.addBotText(body, Prompts.DEALS_PROMPT.empty);
        return;
      }
      renderProducts(body, deals, formatter, ctx, Prompts.DEALS_PROMPT.intro);
      return;
    }
    if (intentOrText === "track") {
      UI.addBotText(body, Prompts.TRACK_ORDER_PROMPT.needInfo);
      return;
    }

    // Free-text intent detection
    const detected = detectIntent(intentOrText);

    if (detected === "addToCart") return handleAddToCart(intentOrText, ctx);
    if (detected === "removeFromCart") return handleRemoveFromCart(intentOrText, ctx);
    if (detected === "clearCart") return handleClearCart(ctx);
    if (detected === "cartSummary") return handleCartSummary(ctx);
    if (detected === "wishlist") return handleWishlistQuery(intentOrText, ctx);
    if (detected === "compare") return handleCompareQuery(intentOrText, ctx);
    if (["openCart", "openShop", "openCheckout", "openTrack", "openContact", "openAbout", "openWishlist"].includes(detected)) {
      return handleNavigation(detected, ctx);
    }
    if (detected === "trackOrder") return handleTrackOrder(intentOrText, ctx);
    if (detected === "cheaper" || detected === "premium" || detected === "similar") {
      return handleRecommendation(detected, ctx);
    }
    if (detected === "outfit") {
      return routeReply("outfit", ctx);
    }

    // Fallback: product search (color/size/price/AR-EN handled inside ai-search.js)
    const matches = Search.search(products, intentOrText, { limit: 3 });
    if (matches.length) {
      renderProducts(body, matches, formatter, ctx, Prompts.SEARCH_PROMPT.resultsIntro);
      return;
    }

    UI.addBotText(body, Prompts.NO_RESULTS_PROMPT);
  }


  function getStorefront() {
    return window.Storefront || null;
  }

  function safeConfig() {
    const Storefront = getStorefront();
    try {
      return Storefront && typeof Storefront.getConfig === "function" ? Storefront.getConfig() : {};
    } catch {
      return {};
    }
  }

  function safeProducts() {
    const Storefront = getStorefront();
    try {
      return Storefront && typeof Storefront.loadProducts === "function" ? Storefront.loadProducts() : [];
    } catch {
      return [];
    }
  }

  function safeFormatter(config) {
    const Storefront = getStorefront();
    try {
      if (Storefront && typeof Storefront.moneyFormatter === "function") return Storefront.moneyFormatter(config);
    } catch {
      // fall through to default below
    }
    try {
      return new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP" });
    } catch {
      return { format: (n) => String(n) };
    }
  }

  // context.js reads cart/wishlist/account straight from Storefront
  // with no guards of its own — wrap it so a missing/broken Storefront
  // can never abort widget init, it just yields an empty snapshot.
  function safeSnapshot(Context, products) {
    try {
      return Context.getSnapshot(products);
    } catch (err) {
      console.error("[MOODY AI] snapshot read failed, continuing without store data:", err);
      return {
        page: "other",
        product: null,
        category: null,
        cart: { items: [], count: 0, subtotal: 0 },
        wishlist: { items: [], count: 0 },
        customer: null
      };
    }
  }

  /*==================================================
    INIT
  ==================================================*/

  function init() {
    const UI = window.MoodyAIUI;
    const Prompts = window.MoodyPrompts;
    const Search = window.MoodyAISearch;
    const Context = window.MoodyContext;
    const Actions = window.MoodyActions;

    const config = safeConfig();
    const products = safeProducts();
    const formatter = safeFormatter(config);

    const initialSnapshot = safeSnapshot(Context, products);
    const quickActions = initialSnapshot.page === "home" ? Prompts.QUICK_ACTIONS_HOME : Prompts.QUICK_ACTIONS_DEFAULT;

    const { body, form, chips, header, toggle } = buildWidget(quickActions);

    // Permanent launcher button lives statically in the page HTML
    // (id="aiLauncher") so it always exists even if this init() runs
    // late or the widget rebuilds. Clicking it just flips the same
    // hidden checkbox the CSS already keys off of — no new open/close
    // logic, no modal changes. It must never silently do nothing.
    const launcherBtn = qs("aiLauncher");
    if (launcherBtn) {
      launcherBtn.addEventListener("click", () => {
        toggle.checked = !toggle.checked;
        if (toggle.checked) {
          window.setTimeout(() => qs("aiInput")?.focus(), 60);
        }
      });
    } else {
      console.error("[MOODY AI] #aiLauncher not found on this page — widget cannot be opened.");
    }

    function updateCartBadge() {
      const Storefront = getStorefront();
      if (!Storefront) return;
      const badge = qs("cartCount");
      if (badge) badge.textContent = String(Storefront.cartCount(Storefront.cartLoad()));
    }

    function onAdd(product) {
      const Storefront = getStorefront();
      if (!Storefront) return;
      Actions.addToCart(product, 1);
      updateCartBadge();
      Storefront.toast("تمت الإضافة", product.name);
    }

    function onToggleWishlist(product, btnEl) {
      const Storefront = getStorefront();
      if (!Storefront) return;
      const nowSaved = Actions.toggleWishlist(product.id);
      if (btnEl) {
        btnEl.classList.toggle("is-active", nowSaved);
        btnEl.innerHTML = nowSaved ? "<i>❤️</i>" : "<i>🤍</i>";
      }
      Storefront.toast(nowSaved ? "أضيف للمفضلة" : "اتشال من المفضلة", product.name);
    }

    function onToggleCompare(product, btnEl) {
      const Storefront = getStorefront();
      if (!Storefront) return;
      const result = Actions.toggleCompare(product.id);
      if (result.full) {
        Storefront.toast("قائمة المقارنة مليانة", "شيل منتج الأول");
        return;
      }
      if (btnEl) btnEl.classList.toggle("is-active", result.added);
      Storefront.toast(result.added ? "أضيف للمقارنة" : "اتشال من المقارنة", product.name);
    }

    function freshCtx() {
      return {
        body,
        products,
        formatter,
        Prompts,
        Search,
        UI,
        Actions,
        onAdd,
        onToggleWishlist,
        onToggleCompare,
        snapshot: safeSnapshot(Context, products)
      };
    }

    // Page-aware greeting — knows the current product/page without asking.
    const accountStorefront = getStorefront();
    const account = accountStorefront ? accountStorefront.getAccount() : null;
    if (initialSnapshot.page === "product" && initialSnapshot.product) {
      UI.addBotText(body, Prompts.PRODUCT_PAGE_GREETING(initialSnapshot.product));
    } else if (initialSnapshot.page === "cart") {
      UI.addBotText(body, Prompts.CART_PAGE_GREETING);
    } else if (initialSnapshot.page === "track") {
      UI.addBotText(body, Prompts.TRACK_PAGE_GREETING);
    } else if (initialSnapshot.page === "home") {
      UI.addBotText(body, account ? Prompts.WELCOME_PROMPT(account.name) : Prompts.HOME_GREETING);
    } else {
      UI.addBotText(body, Prompts.WELCOME_PROMPT(account?.name));
    }

    chips.querySelectorAll(".ai-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        UI.addUserMessage(body, chip.textContent);
        generateReply(chip.dataset.intent, freshCtx());
      });
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = qs("aiInput");
      const value = (input?.value || "").trim();
      if (!value) return;
      UI.addUserMessage(body, value);
      input.value = "";
      window.MoodyMemory.rememberFromText(value);
      generateReply(value, freshCtx());
    });

    const themeBtn = header.querySelector("#aiThemeBtn");
    themeBtn?.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "light";
      const next = current === "dark" ? "light" : "dark";
      const Storefront = getStorefront();
      if (Storefront && typeof Storefront.setTheme === "function") {
        Storefront.setTheme(next);
      } else {
        document.documentElement.setAttribute("data-theme", next);
      }
    });

    window.addEventListener("storefront:accountchange", updateCartBadge);
  }

  const REQUIRED_MODULES = ["MoodyAISearch", "MoodyAIUI", "MoodyPrompts", "MoodyContext", "MoodyActions"];
  const MAX_BOOT_RETRIES = 40; // ~6s at 150ms, generous for slow connections
  const BOOT_RETRY_DELAY_MS = 150;

  function missingModules() {
    return REQUIRED_MODULES.filter((name) => !window[name]);
  }

  function boot(attempt) {
    const missing = missingModules();
    if (!missing.length) {
      init();
      return;
    }
    if (attempt >= MAX_BOOT_RETRIES) {
      console.error("[MOODY AI] Failed to initialize — missing modules after retrying:", missing);
      return;
    }
    window.setTimeout(() => boot(attempt + 1), BOOT_RETRY_DELAY_MS);
  }

  function whenDomReady(callback) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", callback);
    } else {
      callback();
    }
  }

  whenDomReady(() => boot(0));
})();