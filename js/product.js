"use strict";

/**
 * ==================================================
 * MOODY STORE V2 — PRODUCT PAGE ENGINE
 * ==================================================
 * File: product.js
 * Scope: product.html + product-page.css only.
 * Depends on (already loaded before this script, in this order):
 *   1) js/store-data.js   -> window.STORE_CONFIG, window.STORE_PRODUCTS
 *   2) js/store-core.js   -> window.Storefront (cart, account, theme, toasts...)
 *
 * This file does NOT touch the DOM structure or CSS. It only reads the
 * existing markup (ids/classes already present in product.html) and
 * hydrates it with data + behaviour.
 * ==================================================
 */

(() => {
  /*==================================================
    CONFIG
  ==================================================*/

  const config = Storefront.getConfig();
  const products = Storefront.loadProducts();
  const formatter = Storefront.moneyFormatter(config);

  // Canonical site root (GitHub Pages project root) — used to build
  // absolute URLs for canonical/OG/Twitter/JSON-LD tags.
  const SITE_URL = "https://evilxmody.github.io/STORE/";

  // Central mutable state for this page instance.
  const state = {
    product: null,
    images: [],
    galleryIndex: 0,
    selectedSize: null,
    selectedColor: null,
    selectedColorEntry: null,
    selectedSizeEntry: null,
    activeTab: "description"
  };

  const RECENT_KEY = "storefront_recent_products_v1";
  const RECENT_LIMIT = 8;

  /*==================================================
    HELPERS
  ==================================================*/

  /** Shorthand for document.getElementById. */
  function qs(id) {
    return document.getElementById(id);
  }

  /** Shorthand for querySelector scoped to document. */
  function qsa(selector, scope = document) {
    return Array.from(scope.querySelectorAll(selector));
  }

  /** Reads a query-string parameter from the current URL. */
  function getParam(name) {
    return new URL(window.location.href).searchParams.get(name);
  }

  /** Clamps a number between min/max, tolerant of bad input. */
  function clamp(value, min, max) {
    const n = Number(value);
    if (!Number.isFinite(n)) return min;
    return Math.max(min, Math.min(max, n));
  }

  /** Debounce: delays invocation until calls stop for `wait` ms. */
  function debounce(fn, wait) {
    let timer = null;
    return (...args) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => fn(...args), wait);
    };
  }

  /** Throttle: guarantees fn runs at most once per `wait` ms via rAF. */
  function throttleRaf(fn) {
    let ticking = false;
    return (...args) => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
        fn(...args);
      });
    };
  }

  /** Escapes text for safe innerHTML interpolation. */
  function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[ch]));
  }

  /** Safe toast wrapper — falls back silently if Storefront.toast is missing. */
  function notify(title, subtitle) {
    if (typeof Storefront?.toast === "function") {
      Storefront.toast(title, subtitle);
    }
  }

  /*==================================================
    PRODUCT LOADER
  ==================================================*/

  /** Resolves the current product from the `id` query param. */
  function loadCurrentProduct() {
    const id = getParam("id");
    if (!id) return null;
    return Storefront.getProductById(products, id) || null;
  }

  /*==================================================
    PRODUCT RENDER
  ==================================================*/

  function renderNotFound() {
    const titleEl = qs("productTitle");
    const descEl = qs("productDesc");
    const priceEl = qs("productPrice");
    const compareEl = qs("productCompare");
    const skuEl = qs("productSku");
    const stockEl = qs("productStock");

    if (titleEl) titleEl.textContent = "المنتج غير موجود";
    if (descEl) descEl.textContent = "تأكد من الرابط أو ارجع لصفحة المتجر.";
    if (priceEl) priceEl.textContent = "";
    if (compareEl) compareEl.textContent = "";
    if (skuEl) skuEl.textContent = "-";
    if (stockEl) stockEl.textContent = "-";

    const addBtn = qs("addToCartBtn");
    if (addBtn) addBtn.disabled = true;

    document.title = "منتج غير موجود | " + (config.name || "MOODY STORE");

    const robotsEl = qs("metaRobots");
    if (robotsEl) robotsEl.setAttribute("content", "noindex, follow");
  }

  function renderBreadcrumb(product) {
    const crumbEl = qs("breadcrumbCategory");
    if (crumbEl) crumbEl.textContent = product.category || "";
  }

  function renderCategory(product) {
    const el = qs("productCategory");
    if (el) el.textContent = product.category || "";
  }

  function renderTitle(product) {
    const el = qs("productTitle");
    if (el) el.textContent = product.name || "";
    document.title = (product.name || "منتج") + " | " + (config.name || "MOODY STORE");
  }

  function renderPrice(product) {
    const priceEl = qs("productPrice");
    const compareEl = qs("productCompare");
    if (priceEl) priceEl.textContent = formatter.format(product.price || 0);

    const hasCompare = product.compareAt != null && Number.isFinite(product.compareAt) && product.compareAt > product.price;
    if (compareEl) compareEl.textContent = hasCompare ? formatter.format(product.compareAt) : "";
  }

  /** SKU is variant-aware: a color/size can carry its own sku, otherwise
   *  falls back to the product's sku/id (shared resolver in store-core.js). */
  function renderSku(product) {
    const el = qs("productSku");
    if (el) el.textContent = Storefront.resolveVariantSku(product, state.selectedColorEntry, state.selectedSizeEntry);
  }

  /** Stock is variant-aware too: whichever color/size is currently
   *  selected can carry its own stock number; falls back to the
   *  product's overall stock when neither variant defines one. Called
   *  on load AND every time the color/size selection changes, so
   *  Available / Out of Stock / Only X left is always in sync. */
  function renderStock(product) {
    const el = qs("productStock");
    if (!el) return;
    el.classList.remove("stock-in", "stock-out", "stock-unknown");

    const stock = Storefront.resolveVariantStock(product, state.selectedColorEntry, state.selectedSizeEntry);

    if (stock == null) {
      el.textContent = "متاح";
      el.classList.add("stock-unknown");
      return;
    }
    if (stock > 0) {
      el.textContent = stock <= 5 ? "متبقي " + stock + " فقط" : "متاح (" + stock + ")";
      el.classList.add("stock-in");
    } else {
      el.textContent = "غير متاح حاليًا";
      el.classList.add("stock-out");
    }
  }

  /** Re-runs stock + sku + add-to-cart/qty bounds for the CURRENT
   *  color/size selection. Single entry point called after every
   *  color or size chip click so nothing gets out of sync. */
  function refreshVariantAvailability(product) {
    renderStock(product);
    renderSku(product);
    const stock = Storefront.resolveVariantStock(product, state.selectedColorEntry, state.selectedSizeEntry);
    const addBtn = qs("addToCartBtn");
    const qtyInput = qs("qtyInput");
    const outOfStock = stock != null && stock <= 0;
    if (addBtn) {
      addBtn.disabled = outOfStock;
      addBtn.textContent = outOfStock ? "غير متاح" : "أضف للسلة";
    }
    if (qtyInput) {
      const max = stock == null ? 99 : Math.max(0, Math.min(99, stock));
      qtyInput.disabled = max <= 0;
      if (Number(qtyInput.value) > max) qtyInput.value = String(Math.max(max <= 0 ? 0 : 1, max));
      if (max <= 0) qtyInput.value = "0";
    }
  }

  function renderDescription(product) {
    const el = qs("productDesc");
    if (el) el.textContent = product.description || "";
  }

  /** Renders the currently active tab's rich content into #productLongDescription. */
  function renderTabContent(product, tab) {
    const host = qs("productLongDescription");
    if (!host) return;

    if (tab === "specifications") {
      const specs = Array.isArray(product.specs) ? product.specs : [];
      if (!specs.length) {
        host.innerHTML = '<p class="text-light">لا توجد مواصفات إضافية لهذا المنتج.</p>';
        return;
      }
      host.innerHTML =
        '<div class="specs">' +
        specs
          .map(
            (s) =>
              '<div class="spec-row"><span>' +
              escapeHtml(s.label) +
              "</span><strong>" +
              escapeHtml(s.value) +
              "</strong></div>"
          )
          .join("") +
        "</div>";
      return;
    }

    if (tab === "shipping") {
      host.innerHTML =
        '<p>القاهرة والجيزة: 2-3 أيام عمل. باقي المحافظات: 3-5 أيام عمل.</p>' +
        '<p>يمكن استبدال المقاس أو المنتج خلال 14 يوم من الاستلام بشرط أن يكون بحالته الأصلية.</p>' +
        '<p>تفاصيل الشحن والاسترجاع كاملة متاحة في صفحة <a href="shipping-returns.html" class="link-btn">الشحن والاسترجاع</a>.</p>';
      return;
    }

    // Default: description tab.
    const highlights = Array.isArray(product.highlights) ? product.highlights : [];
    const highlightsHtml = highlights.length
      ? '<ul class="bullets">' + highlights.map((h) => "<li>" + escapeHtml(h) + "</li>").join("") + "</ul>"
      : "";
    host.innerHTML = "<p>" + escapeHtml(product.description || "لا يوجد وصف تفصيلي.") + "</p>" + highlightsHtml;
  }

  /** Bundles all static product field renders together. */
  function renderProductDetails(product) {
    renderBreadcrumb(product);
    renderCategory(product);
    renderTitle(product);
    renderPrice(product);
    renderSku(product);
    renderStock(product);
    renderDescription(product);
    renderTabContent(product, state.activeTab);
  }

  /*==================================================
    DYNAMIC SEO
    (meta description / canonical / OG / Twitter / JSON-LD,
     driven by the currently loaded product)
  ==================================================*/

  /** Resolves any product image path to an absolute URL for OG/Twitter/schema. */
  function absoluteImageUrl(src) {
    const path = Storefront.normalizeImagePath ? Storefront.normalizeImagePath(src) : src;
    const clean = String(path || Storefront.FALLBACK_IMAGE || "").trim();
    if (/^https?:\/\//i.test(clean)) return clean;
    return SITE_URL + clean.replace(/^\/+/, "");
  }

  /** Builds a short, single-line description safe for meta/OG/Twitter tags. */
  function buildMetaDescription(product) {
    const firstLine = String(product.description || "").split(/\r?\n/)[0].trim();
    const base = firstLine || ("تسوق " + (product.name || "المنتج") + " الآن من " + (config.name || "MOODY STORE"));
    return base.length > 160 ? base.slice(0, 157).trim() + "…" : base;
  }

  /** Updates document.title, meta/OG/Twitter tags, canonical link, and JSON-LD for `product`. */
  function updateSEO(product) {
    const siteName = config.name || "MOODY STORE";
    const title = (product.name || "منتج") + " | " + siteName;
    const description = buildMetaDescription(product);
    const images = (Array.isArray(product.images) && product.images.length ? product.images : [Storefront.FALLBACK_IMAGE])
      .map(absoluteImageUrl);
    const image = images[0];
    const url = SITE_URL + "product.html?id=" + encodeURIComponent(product.id);

    document.title = title;

    qs("metaDescription")?.setAttribute("content", description);
    qs("metaRobots")?.setAttribute("content", "index, follow");
    qs("canonicalLink")?.setAttribute("href", url);

    qs("ogTitle")?.setAttribute("content", title);
    qs("ogDescription")?.setAttribute("content", description);
    qs("ogUrl")?.setAttribute("content", url);
    qs("ogImage")?.setAttribute("content", image);

    qs("twitterTitle")?.setAttribute("content", title);
    qs("twitterDescription")?.setAttribute("content", description);
    qs("twitterImage")?.setAttribute("content", image);

    const productSchemaEl = qs("productSchema");
    if (productSchemaEl) {
      productSchemaEl.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Product",
        "name": product.name || "",
        "description": description,
        "image": images,
        "sku": product.sku || product.id || "",
        "brand": { "@type": "Brand", "name": siteName },
        "url": url,
        "offers": {
          "@type": "Offer",
          "url": url,
          "priceCurrency": config.currency || "EGP",
          "price": Number(product.price) || 0,
          "availability": Number(product.stock) > 0
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock"
        }
      });
    }

    const breadcrumbSchemaEl = qs("breadcrumbSchema");
    if (breadcrumbSchemaEl) {
      breadcrumbSchemaEl.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": SITE_URL },
          { "@type": "ListItem", "position": 2, "name": "Shop", "item": SITE_URL + "shop.html" },
          { "@type": "ListItem", "position": 3, "name": product.name || "Product", "item": url }
        ]
      });
    }
  }

  /*==================================================
    GALLERY
  ==================================================*/

  const gallery = {
    sliderEl: null,
    trackEl: null,
    dotsEl: null,
    thumbsEl: null,
    prevBtn: null,
    nextBtn: null
  };

  /** Builds the slider track + dots + thumbnails for the given image list. */
  function renderGallery(images, alt) {
    gallery.sliderEl = qs("productSlider");
    gallery.trackEl = qs("sliderTrack");
    gallery.dotsEl = qs("sliderDots");
    gallery.thumbsEl = qs("thumbs");
    gallery.prevBtn = qs("slidePrev");
    gallery.nextBtn = qs("slideNext");

    if (!gallery.trackEl) return;

    // The whole page is dir="rtl", which flips the visual order of flex
    // children (image 0 would render on the right instead of the left).
    // Our slide math (translateX(-index * 100%)) assumes LTR order, so we
    // force this specific container to LTR — purely in JS, no CSS edits.
    gallery.trackEl.style.direction = "ltr";

    const frag = document.createDocumentFragment();
    images.forEach((src, idx) => {
      const img = document.createElement("img");
      img.alt = alt || "";
      img.draggable = false;
      img.loading = idx === 0 ? "eager" : "lazy";
      img.decoding = "async";
      if (idx === 0) img.fetchPriority = "high";
      Storefront.setImage(img, src);
      frag.appendChild(img);
    });
    gallery.trackEl.innerHTML = "";
    gallery.trackEl.appendChild(frag);

    renderDots(images.length);
    renderThumbs(images, alt);
    bindThumbClicks();
    goToSlide(0, false);
  }

  function renderDots(count) {
    if (!gallery.dotsEl) return;
    gallery.dotsEl.innerHTML = "";
    if (count <= 1 || count > 10) {
      gallery.dotsEl.hidden = true;
      return;
    }
    gallery.dotsEl.hidden = false;
    for (let i = 0; i < count; i += 1) {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "dot";
      dot.style.cssText = "width:8px;height:8px;border-radius:50%;border:none;background:rgba(255,255,255,.35);cursor:pointer;transition:.25s;";
      dot.setAttribute("aria-label", "صورة " + (i + 1));
      dot.addEventListener("click", () => goToSlide(i, true));
      gallery.dotsEl.appendChild(dot);
    }
  }

  function renderThumbs(images, alt) {
    if (!gallery.thumbsEl) return;
    gallery.thumbsEl.innerHTML = "";
    if (images.length <= 1) {
      gallery.thumbsEl.hidden = true;
      return;
    }
    gallery.thumbsEl.hidden = false;
    images.forEach((src, idx) => {
      const img = document.createElement("img");
      img.alt = (alt || "") + " thumbnail " + (idx + 1);
      img.loading = "lazy";
      img.decoding = "async";
      img.dataset.index = String(idx); // used by the delegated click handler below
      img.style.cursor = "pointer";
      Storefront.setImage(img, src);
      gallery.thumbsEl.appendChild(img);
    });
  }

  /**
   * Delegated click handler for thumbnails.
   * A single listener on the container (attached once) is far more reliable
   * than per-image listeners: it survives re-renders and can't silently
   * fail to bind if renderThumbs runs before the container is fully ready.
   */
  function bindThumbClicks() {
    if (!gallery.thumbsEl || gallery.thumbsEl.dataset.wired === "true") return;
    gallery.thumbsEl.dataset.wired = "true";
    gallery.thumbsEl.addEventListener("click", (e) => {
      const img = e.target.closest("img[data-index]");
      if (!img) return;
      goToSlide(Number(img.dataset.index), true);
    });
  }

  /** Moves the slider to a given index, syncing dots + thumbs. */
  function goToSlide(index, animate) {
    const max = Math.max(0, state.images.length - 1);
    state.galleryIndex = clamp(index, 0, max);

    if (gallery.trackEl) {
      gallery.trackEl.style.transition = animate ? "transform .45s ease" : "none";
      gallery.trackEl.style.transform = `translate3d(${-state.galleryIndex * 100}%, 0, 0)`;
    }

    if (gallery.prevBtn) gallery.prevBtn.disabled = state.galleryIndex <= 0;
    if (gallery.nextBtn) gallery.nextBtn.disabled = state.galleryIndex >= max;

    if (gallery.dotsEl) {
      qsa("button.dot", gallery.dotsEl).forEach((dot, i) => {
        dot.style.background = i === state.galleryIndex ? "var(--primary, #5A1E2D)" : "rgba(255,255,255,.35)";
      });
    }

    if (gallery.thumbsEl) {
      qsa("img", gallery.thumbsEl).forEach((thumb, i) => {
        thumb.classList.toggle("active", i === state.galleryIndex);
      });
    }
  }

  /** Wires slider navigation: buttons, keyboard, swipe/drag. */
  function bindGallery() {
    if (!gallery.sliderEl) return;

    gallery.prevBtn?.addEventListener("click", () => goToSlide(state.galleryIndex - 1, true));
    gallery.nextBtn?.addEventListener("click", () => goToSlide(state.galleryIndex + 1, true));

    // Keyboard navigation (left/right arrows) when the slider is focused/hovered.
    gallery.sliderEl.tabIndex = 0;
    gallery.sliderEl.addEventListener("keydown", (e) => {
      if (state.images.length <= 1) return;
      if (e.key === "ArrowLeft") goToSlide(state.galleryIndex + 1, true); // RTL: left = next
      if (e.key === "ArrowRight") goToSlide(state.galleryIndex - 1, true); // RTL: right = prev
    });

    // Swipe / drag support via Pointer Events.
    let dragging = false;
    let startX = 0;
    let deltaX = 0;

    gallery.sliderEl.addEventListener(
      "pointerdown",
      (e) => {
        if (state.images.length <= 1) return;
        if (e.target?.closest?.("button")) return;
        dragging = true;
        startX = e.clientX;
        deltaX = 0;
        gallery.sliderEl.setPointerCapture(e.pointerId);
        if (gallery.trackEl) gallery.trackEl.style.transition = "none";
      },
      { passive: true }
    );

    gallery.sliderEl.addEventListener(
      "pointermove",
      (e) => {
        if (!dragging || !gallery.trackEl) return;
        deltaX = e.clientX - startX;
        const percent = (deltaX / gallery.sliderEl.clientWidth) * 100;
        gallery.trackEl.style.transform = `translate3d(${-state.galleryIndex * 100 + percent}%, 0, 0)`;
      },
      { passive: true }
    );

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      const width = gallery.sliderEl.clientWidth || 1;
      const threshold = width * 0.15;
      if (Math.abs(deltaX) > threshold) {
        goToSlide(state.galleryIndex + (deltaX < 0 ? 1 : -1), true);
      } else {
        goToSlide(state.galleryIndex, true);
      }
    }

    gallery.sliderEl.addEventListener("pointerup", endDrag);
    gallery.sliderEl.addEventListener("pointercancel", endDrag);

    // Re-align slide position on viewport resize (throttled via rAF).
    window.addEventListener("resize", throttleRaf(() => goToSlide(state.galleryIndex, false)));
  }

  /*==================================================
    ZOOM
  ==================================================*/

  const zoom = {
    overlayEl: null,
    imageEl: null,
    lensEl: null,
    previewEl: null
  };

  /** Opens the fullscreen zoom overlay showing the currently active slide. */
  function openZoom() {
    zoom.overlayEl = zoom.overlayEl || qs("zoomOverlay");
    zoom.imageEl = zoom.imageEl || qs("zoomImage");
    if (!zoom.overlayEl || !zoom.imageEl) return;

    const src = state.images[state.galleryIndex] || state.images[0];
    Storefront.setImage(zoom.imageEl, src);
    zoom.imageEl.alt = state.product?.name || "";
    zoom.overlayEl.hidden = false;
    zoom.overlayEl.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeZoom() {
    if (!zoom.overlayEl) return;
    zoom.overlayEl.hidden = true;
    zoom.overlayEl.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  /** Creates a lightweight hover-magnifier lens over the gallery (desktop, fine pointer only). */
  function bindHoverZoom() {
    const canHover = typeof window.matchMedia === "function" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!canHover || !gallery.sliderEl) return;

    zoom.previewEl = document.createElement("div");
    zoom.previewEl.style.cssText =
      "position:fixed;width:380px;height:440px;pointer-events:none;z-index:5000;" +
      "border-radius:18px;background-repeat:no-repeat;background-color:#0f1012;" +
      "box-shadow:0 25px 60px rgba(0,0,0,.4);opacity:0;transition:opacity .15s ease;";
    document.body.appendChild(zoom.previewEl);

    function place(clientX, clientY) {
      const margin = 20;
      let left = clientX + margin;
      let top = clamp(clientY - 220, 12, window.innerHeight - 452);
      if (left + 380 > window.innerWidth - 12) left = clientX - 380 - margin;
      zoom.previewEl.style.left = left + "px";
      zoom.previewEl.style.top = top + "px";
    }

    const updatePreview = throttleRaf((e) => {
      const img = gallery.trackEl?.children?.[state.galleryIndex];
      if (!img) return;
      const rect = gallery.sliderEl.getBoundingClientRect();
      const x = clamp(e.clientX - rect.left, 0, rect.width);
      const y = clamp(e.clientY - rect.top, 0, rect.height);
      const percentX = (x / rect.width) * 100;
      const percentY = (y / rect.height) * 100;

      zoom.previewEl.style.backgroundImage = `url("${img.currentSrc || img.src}")`;
      zoom.previewEl.style.backgroundSize = "220%";
      zoom.previewEl.style.backgroundPosition = `${percentX}% ${percentY}%`;
      place(e.clientX, e.clientY);
    });

    gallery.sliderEl.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      zoom.previewEl.style.opacity = "1";
      updatePreview(e);
    });
    gallery.sliderEl.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      updatePreview(e);
    });
    gallery.sliderEl.addEventListener("pointerleave", () => {
      zoom.previewEl.style.opacity = "0";
    });
  }

  function bindZoom() {
    const zoomBtn = qs("zoomBtn");
    const zoomClose = qs("zoomClose");
    const overlay = qs("zoomOverlay");

    zoomBtn?.addEventListener("click", openZoom);
    zoomClose?.addEventListener("click", closeZoom);
    overlay?.addEventListener("click", (e) => {
      if (e.target === overlay) closeZoom();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeZoom();
    });

    bindHoverZoom();
  }

  /*==================================================
    PRODUCT OPTIONS (SIZE / COLOR)
  ==================================================*/

  /*==================================================
    VARIANTS (SIZE / COLOR) — DATA NORMALIZATION
    Products may still carry the old plain-string arrays
    (sizes: ["S","M"], colors: ["Black"]) or the new object format
    (sizes: [{name,available}], colors: [{name,hex,available,images}]).
    Everything below normalizes to the new shape once, so the rest of
    the file never has to branch on which format a given product uses.
  ==================================================*/

  /* Both normalizeSizes/normalizeColors delegate to the shared variant
     system in store-core.js (Storefront.normalizeVariantColors /
     normalizeVariantSizes) — the exact same function the quick-add
     modal (store.js) uses. No second implementation. */
  function normalizeSizes(product) {
    return Storefront.normalizeVariantSizes(product);
  }

  function normalizeColors(product) {
    return Storefront.normalizeVariantColors(product);
  }

  /** Resolves the correct gallery image list for the given color (shared
   *  resolver in store-core.js: the color's own images if it has any,
   *  otherwise the product's default gallery), and re-renders the
   *  gallery whenever the image list actually changes. `force` bypasses
   *  the no-op check — used for hover previews so the gallery always
   *  snaps to the hovered color even if it briefly matches the current
   *  list by coincidence. */
  function applyColorGallery(product, colorEntry, force) {
    const nextImages = Storefront.resolveVariantImages(product, colorEntry);

    const current = state.images || [];
    const same = !force && current.length === nextImages.length && current.every((src, i) => src === nextImages[i]);
    if (same) return;

    state.images = nextImages;
    renderGallery(state.images, product.name);
  }

  /** Renders size chips if the product defines a `sizes` array; hides the group otherwise. */
  function renderSizes(product) {
    const host = qs("sizeOptions");
    const group = host?.closest(".option-group");
    const sizes = normalizeSizes(product);

    if (!host) return;
    host.innerHTML = "";

    if (!sizes.length) {
      if (group) group.hidden = true;
      state.selectedSize = null;
      return;
    }

    if (group) group.hidden = false;
    state.selectedSize = null;
    state.selectedSizeEntry = null;
    sizes.forEach((size) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = size.name;
      btn.dataset.size = size.name;
      if (!size.available) {
        btn.classList.add("is-unavailable");
        btn.disabled = true;
        btn.setAttribute("aria-disabled", "true");
        btn.title = size.name + " — غير متاح";
      } else if (!state.selectedSize) {
        // Auto-select the first AVAILABLE size, never an unavailable one.
        btn.classList.add("active");
        state.selectedSize = size.name;
        state.selectedSizeEntry = size;
      }
      host.appendChild(btn);
    });
  }

  /** Renders color swatches if the product defines a `colors` array; hides the group otherwise. */
  function renderColors(product) {
    const host = qs("colorOptions");
    const group = host?.closest(".option-group");
    const colors = normalizeColors(product);

    if (!host) return;
    host.innerHTML = "";

    if (!colors.length) {
      if (group) group.hidden = true;
      state.selectedColor = null;
      return;
    }

    if (group) group.hidden = false;
    state.selectedColor = null;
    state.selectedColorEntry = null;
    colors.forEach((color) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.title = color.name;
      btn.dataset.color = color.name;
      btn.style.background = color.hex;
      if (!color.available) {
        btn.classList.add("is-unavailable");
        btn.disabled = true;
        btn.setAttribute("aria-disabled", "true");
        btn.title = color.name + " — غير متاح";
      } else if (!state.selectedColor) {
        // Auto-select the first AVAILABLE color, never an unavailable one.
        btn.classList.add("active");
        state.selectedColor = color.name;
        state.selectedColorEntry = color;
      }
      host.appendChild(btn);
    });

    // If the initially-selected color ships its own photos, swap the
    // gallery to them right away; otherwise the default gallery stands.
    if (state.selectedColorEntry) applyColorGallery(product, state.selectedColorEntry);
  }

  /** Delegated click + hover handling for size/color option groups.
   *  Click = permanent selection (updates state + gallery + stock/sku).
   *  Hover/focus on a color chip = temporary gallery preview only,
   *  reverting to the actually-selected color on mouseleave/blur. */
  function bindOptionGroups(product) {
    const sizeHost = qs("sizeOptions");
    const colorHost = qs("colorOptions");

    sizeHost?.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-size]");
      if (!btn || btn.disabled || btn.classList.contains("is-unavailable")) return;
      qsa("button", sizeHost).forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.selectedSize = btn.dataset.size;
      state.selectedSizeEntry = normalizeSizes(product).find((s) => s.name === btn.dataset.size) || null;
      refreshVariantAvailability(product);
    });

    colorHost?.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-color]");
      if (!btn || btn.disabled || btn.classList.contains("is-unavailable")) return;
      qsa("button", colorHost).forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.selectedColor = btn.dataset.color;

      const entry = normalizeColors(product).find((c) => c.name === btn.dataset.color);
      state.selectedColorEntry = entry || null;
      if (entry) applyColorGallery(product, entry, true);
      refreshVariantAvailability(product);
    });

    // Hover / keyboard-focus preview: swap the gallery to the hovered
    // color's photos without touching state.selectedColor. Reverts to
    // whichever color is actually selected once the pointer/focus leaves.
    colorHost?.addEventListener(
      "mouseover",
      (e) => {
        const btn = e.target.closest("button[data-color]");
        if (!btn || btn.disabled || btn.classList.contains("is-unavailable")) return;
        const entry = normalizeColors(product).find((c) => c.name === btn.dataset.color);
        if (entry) applyColorGallery(product, entry, true);
      },
      true
    );
    colorHost?.addEventListener("mouseleave", () => {
      if (state.selectedColorEntry) applyColorGallery(product, state.selectedColorEntry, true);
    });
    colorHost?.addEventListener(
      "focusin",
      (e) => {
        const btn = e.target.closest("button[data-color]");
        if (!btn || btn.disabled || btn.classList.contains("is-unavailable")) return;
        const entry = normalizeColors(product).find((c) => c.name === btn.dataset.color);
        if (entry) applyColorGallery(product, entry, true);
      }
    );
    colorHost?.addEventListener("focusout", () => {
      if (state.selectedColorEntry) applyColorGallery(product, state.selectedColorEntry, true);
    });
  }

  /*==================================================
    QUANTITY
  ==================================================*/

  /** Max purchasable qty for whatever color/size is CURRENTLY selected
   *  (falls back to the product's overall stock when neither variant
   *  defines its own). Recomputed on every call, never cached, so it
   *  stays correct as the person switches color/size. */
  function currentMaxQty(product) {
    const stock = Storefront.resolveVariantStock(product, state.selectedColorEntry, state.selectedSizeEntry);
    if (stock == null) return 99;
    return Math.max(0, Math.min(99, stock));
  }

  function bindQuantity(product) {
    const input = qs("qtyInput");
    const minus = qs("qtyMinus");
    const plus = qs("qtyPlus");
    if (!input) return;

    const max = currentMaxQty(product);
    input.min = "1";
    input.value = max <= 0 ? "0" : "1";
    input.disabled = max <= 0;

    function setQty(next) {
      const liveMax = currentMaxQty(product);
      input.value = String(clamp(next, liveMax <= 0 ? 0 : 1, Math.max(liveMax, 0)));
    }

    minus?.addEventListener("click", () => setQty(Number(input.value) - 1));
    plus?.addEventListener("click", () => setQty(Number(input.value) + 1));
    input.addEventListener("change", () => setQty(Number(input.value)));
  }

  /*==================================================
    CART
  ==================================================*/

  const cartUi = {
    overlayEl: null,
    drawerEl: null,
    itemsEl: null,
    totalEl: null,
    countEl: null
  };

  /** Renders the cart drawer contents from Storefront cart state. */
  function renderCartDrawer() {
    cartUi.itemsEl = cartUi.itemsEl || qs("cartItems");
    cartUi.totalEl = cartUi.totalEl || qs("cartTotal");
    cartUi.countEl = cartUi.countEl || qs("cartCount");

    const cart = Storefront.cartLoad();
    const count = Storefront.cartCount(cart);
    if (cartUi.countEl) cartUi.countEl.textContent = String(count);

    const subtotal = Storefront.cartSubtotal(products, cart);
    if (cartUi.totalEl) cartUi.totalEl.textContent = formatter.format(subtotal);

    if (!cartUi.itemsEl) return;
    cartUi.itemsEl.innerHTML = "";

    if (!cart.items.length) {
      cartUi.itemsEl.innerHTML =
        '<div class="empty-state"><p class="empty-title">السلة فاضية.</p>' +
        '<p class="empty-subtitle">اختار منتج واضفه للسلة.</p></div>';
      Storefront.hydrateIcons();
      return;
    }

    const frag = document.createDocumentFragment();
    cart.items.forEach((item) => {
      const p = Storefront.getProductById(products, item.id);
      if (!p) return;
      frag.appendChild(buildCartRow(p, item));
    });
    cartUi.itemsEl.appendChild(frag);
    Storefront.hydrateIcons();
  }

  function buildCartRow(product, item) {
    const qty = item.qty;
    const row = document.createElement("div");
    row.className = "cart-item";

    const thumb = document.createElement("a");
    thumb.className = "thumb";
    thumb.href = "product.html?id=" + encodeURIComponent(product.id);
    const img = document.createElement("img");
    img.alt = product.name;
    img.loading = "lazy";
    // Variant-aware: show the exact color's cover image, not just the
    // product's default photo, so two rows for the same product in
    // different colors are visually distinguishable at a glance.
    Storefront.setImage(img, item.coverImage || product.images?.[0]);
    thumb.appendChild(img);

    const meta = document.createElement("div");
    meta.className = "cart-meta";

    const titleRow = document.createElement("div");
    titleRow.className = "cart-title";
    const link = document.createElement("a");
    link.href = "product.html?id=" + encodeURIComponent(product.id);
    link.textContent = product.name;
    const price = document.createElement("span");
    price.className = "text-muted";
    price.textContent = formatter.format(product.price || 0);
    titleRow.append(link, price);

    const variantParts = [];
    if (item.color) variantParts.push("اللون: " + item.color);
    if (item.size) variantParts.push("المقاس: " + item.size);
    let variantEl = null;
    if (variantParts.length) {
      variantEl = document.createElement("div");
      variantEl.className = "cart-item-variant text-muted";
      variantEl.textContent = variantParts.join(" • ");
    }

    const qtyRow = document.createElement("div");
    qtyRow.className = "qty-row";
    const stepper = document.createElement("div");
    stepper.className = "stepper";

    const minus = document.createElement("button");
    minus.type = "button";
    minus.textContent = "-";
    const qtyInput = document.createElement("input");
    qtyInput.type = "number";
    qtyInput.min = "1";
    qtyInput.max = "99";
    qtyInput.value = String(qty);
    const plus = document.createElement("button");
    plus.type = "button";
    plus.textContent = "+";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-ghost";
    remove.textContent = "حذف";

    // Variant-aware: only touches this exact color+size row.
    function setQty(next) {
      const variant = { color: item.color || null, size: item.size || null };
      if (typeof Storefront.cartSetQtyVariant === "function") {
        Storefront.cartSetQtyVariant(product.id, next, variant);
      } else {
        Storefront.cartSetQty(product.id, next);
      }
      renderCartDrawer();
    }

    minus.addEventListener("click", () => setQty(Number(qtyInput.value) - 1));
    plus.addEventListener("click", () => setQty(Number(qtyInput.value) + 1));
    qtyInput.addEventListener("change", () => setQty(Number(qtyInput.value)));
    remove.addEventListener("click", () => setQty(0));

    stepper.append(minus, qtyInput, plus);

    const lineTotal = document.createElement("strong");
    lineTotal.textContent = formatter.format((product.price || 0) * qty);

    qtyRow.append(stepper, lineTotal);
    meta.append(titleRow);
    if (variantEl) meta.appendChild(variantEl);
    meta.append(qtyRow, remove);
    row.append(thumb, meta);
    return row;
  }

  function setCartDrawerOpen(isOpen) {
    cartUi.overlayEl = cartUi.overlayEl || qs("drawerOverlay");
    cartUi.drawerEl = cartUi.drawerEl || qs("cartDrawer");
    if (!cartUi.overlayEl || !cartUi.drawerEl) return;

    cartUi.overlayEl.hidden = !isOpen;
    cartUi.drawerEl.classList.toggle("active", isOpen);
    cartUi.overlayEl.classList.toggle("active", isOpen);
    cartUi.drawerEl.setAttribute("aria-hidden", isOpen ? "false" : "true");
    document.body.style.overflow = isOpen ? "hidden" : "";
    if (isOpen) renderCartDrawer();
  }

  function bindCartDrawer() {
    qs("cartOpen")?.addEventListener("click", () => setCartDrawerOpen(true));
    qs("cartClose")?.addEventListener("click", () => setCartDrawerOpen(false));
    qs("drawerOverlay")?.addEventListener("click", () => setCartDrawerOpen(false));
    qs("cartClear")?.addEventListener("click", () => {
      Storefront.cartClear();
      renderCartDrawer();
      notify(config.name || "تم", "اتمسحت السلة");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setCartDrawerOpen(false);
    });
    window.addEventListener("storefront:accountchange", renderCartDrawer);
  }

  /** Validates required option selections (size/color) before add-to-cart. */
  function validateSelection(product) {
    const sizeGroup = qs("sizeOptions")?.closest(".option-group");
    const colorGroup = qs("colorOptions")?.closest(".option-group");

    if (sizeGroup && !sizeGroup.hidden && normalizeSizes(product).length && !state.selectedSize) {
      notify("اختار المقاس", "لازم تحدد المقاس الأول");
      return false;
    }
    if (colorGroup && !colorGroup.hidden && normalizeColors(product).length && !state.selectedColor) {
      notify("اختار اللون", "لازم تحدد اللون الأول");
      return false;
    }
    return true;
  }

  /** Reads quantity + note inputs and adds the current product to the cart.
   *  Sends the FULL resolved variant payload (cover image, gallery, sku)
   *  so the cart/checkout never lose track of which color/size was
   *  actually chosen — this was previously stripped down to just
   *  {color, size}, which is why the checkout summary and cart drawer
   *  used to fall back to the product's default photo. */
  function addCurrentProductToCart(product) {
    if (!product) return false;
    const stock = Storefront.resolveVariantStock(product, state.selectedColorEntry, state.selectedSizeEntry);
    if (stock != null && stock <= 0) {
      notify("غير متاح", "المقاس/اللون ده غير متوفر حاليًا");
      return false;
    }
    if (!validateSelection(product)) return false;

    const qtyInput = qs("qtyInput");
    const qty = Storefront.clampInt(qtyInput?.value ?? 1, 1, currentMaxQty(product) || 1);

    const variant = {
      color: state.selectedColor || null,
      size: state.selectedSize || null,
      coverImage: Storefront.resolveVariantCover(product, state.selectedColorEntry),
      images: Storefront.resolveVariantImages(product, state.selectedColorEntry),
      price: product.price,
      name: product.name,
      sku: Storefront.resolveVariantSku(product, state.selectedColorEntry, state.selectedSizeEntry)
    };
    if (typeof Storefront.cartAddVariant === "function") {
      Storefront.cartAddVariant(product.id, qty, variant);
    } else {
      Storefront.cartAdd(product.id, qty);
    }
    renderCartDrawer();
    notify("تمت الإضافة", product.name);
    return true;
  }

  function bindAddToCart(product) {
    const addBtn = qs("addToCartBtn");
    if (!addBtn) return;

    if (product.stock != null && product.stock <= 0) {
      addBtn.disabled = true;
      addBtn.textContent = "غير متاح";
    }

    addBtn.addEventListener("click", () => {
      const wasEmpty = addBtn.disabled;
      if (wasEmpty) return;
      addBtn.classList.add("pulse");
      window.setTimeout(() => addBtn.classList.remove("pulse"), 300);
      addCurrentProductToCart(product);
    });
  }

  /** "Buy Now" adds the item to the cart, then navigates straight to checkout. */
  function bindBuyNow(product) {
    const buyLink = qsa(".action-buttons a.btn").find((a) => a.getAttribute("href") === "checkout.html");
    if (!buyLink) return;

    buyLink.addEventListener("click", (e) => {
      if (product.stock != null && product.stock <= 0) {
        e.preventDefault();
        notify("غير متاح", "المنتج غير متوفر حاليًا");
        return;
      }
      if (!validateSelection(product)) {
        e.preventDefault();
        return;
      }
      addCurrentProductToCart(product);
      // Let navigation proceed naturally to checkout.html.
    });
  }

  /*==================================================
    WISHLIST
  ==================================================*/

  /** Binds the hero wishlist heart button (top-end of the gallery).
   *  Uses Storefront's real wishlist store (same one the shop/wishlist
   *  pages use) so state is correctly per-account and synced live. */
  function bindWishlist(product) {
    const btn = qs("wishlistBtn");
    if (!btn) return;

    function paint() {
      const saved = Storefront.wishlistHas(product.id);
      btn.classList.toggle("is-saved", saved);
      btn.setAttribute("aria-label", saved ? "إزالة من المفضلة" : "أضف للمفضلة");
    }

    paint();

    btn.addEventListener("click", () => {
      btn.classList.add("pc-pulse");
      window.setTimeout(() => btn.classList.remove("pc-pulse"), 320);
      const added = Storefront.wishlistToggle(product.id);
      paint();
      notify(added ? "أُضيف للمفضلة" : "اتشال من المفضلة", product.name);
    });

    // Keep in sync if the wishlist changes elsewhere (another tab, or the
    // similar/recently-viewed cards on this same page).
    window.addEventListener("storefront:change", (e) => {
      if (e.detail?.kind !== "wishlist") return;
      paint();
    });
  }

  /*==================================================
    REVIEWS
  ==================================================*/

  /** Builds the review summary/breakdown/list model from REAL, approved reviews only. */
  function buildReviewModel(product) {
    const all = typeof Storefront.reviewsLoad === "function" ? Storefront.reviewsLoad() : [];
    const approved = all.filter((r) => r.productId === product.id && r.status === "approved");

    const count = approved.length;
    const average = count ? approved.reduce((sum, r) => sum + (r.rating || 0), 0) / count : 0;

    // Rating breakdown 5..1 stars, computed from real approved reviews.
    const breakdown = [5, 4, 3, 2, 1].map((stars) => approved.filter((r) => Math.round(r.rating) === stars).length);

    const reviews = approved
      .slice()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((r) => ({
        name: r.customerName || "عميل",
        stars: clamp(r.rating, 1, 5),
        text: r.text || "",
        createdAt: r.createdAt
      }));

    return { count, average, breakdown, reviews };
  }

  function daysAgoLabel(iso) {
    const created = new Date(iso).getTime();
    if (!Number.isFinite(created)) return "";
    const days = Math.max(0, Math.floor((Date.now() - created) / (24 * 60 * 60 * 1000)));
    if (days === 0) return "اليوم";
    if (days === 1) return "منذ يوم";
    return "منذ " + days + " يوم";
  }

  function starString(n) {
    const full = clamp(Math.round(n), 0, 5);
    return "★".repeat(full) + "☆".repeat(5 - full);
  }

  function renderRatingSummary(model) {
    const avgEl = qs("reviewAverage");
    const starsEl = qs("reviewAverageStars");
    const countEl = qs("reviewCount");
    if (avgEl) avgEl.textContent = model.count ? model.average.toFixed(1) : "0.0";
    if (starsEl) starsEl.textContent = starString(model.average);
    if (countEl) countEl.textContent = model.count + " تقييم";
  }

  function renderRatingBreakdown(model) {
    const host = qs("ratingBreakdown");
    if (!host) return;
    host.innerHTML = "";

    const total = Math.max(1, model.count);
    model.breakdown.forEach((num, idx) => {
      const stars = 5 - idx;
      const percent = Math.round((num / total) * 100);

      const row = document.createElement("div");
      row.className = "rating-bar";
      row.innerHTML =
        "<span>" +
        stars +
        ' نجوم</span><div class="rating-bar-track"><div class="rating-bar-fill" style="width:' +
        percent +
        '%"></div></div><span>' +
        num +
        "</span>";
      host.appendChild(row);
    });
  }

  function renderReviewsList(model) {
    const host = qs("reviewsList");
    if (!host) return;
    host.innerHTML = "";

    if (!model.reviews.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "لسه مفيش تقييمات على المنتج ده. كن أول من يقيّم.";
      host.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    model.reviews.forEach((review) => {
      const card = document.createElement("article");
      card.className = "review-card fade-up";

      const header = document.createElement("div");
      header.className = "review-header";

      const user = document.createElement("div");
      user.className = "review-user";
      const avatar = document.createElement("span");
      avatar.className = "review-avatar";
      avatar.textContent = review.name.charAt(0);
      const nameWrap = document.createElement("div");
      nameWrap.innerHTML =
        "<strong>" + escapeHtml(review.name) + '</strong><br><span class="text-muted">' + daysAgoLabel(review.createdAt) + "</span>";
      user.append(avatar, nameWrap);

      const stars = document.createElement("span");
      stars.className = "rating-stars";
      stars.textContent = starString(review.stars);

      header.append(user, stars);

      const text = document.createElement("p");
      text.className = "review-text";
      text.textContent = review.text;

      card.append(header, text);
      frag.appendChild(card);
    });
    host.appendChild(frag);

    // Trigger fade-up animation on the next frame.
    window.requestAnimationFrame(() => {
      qsa(".review-card", host).forEach((el) => el.classList.add("show"));
    });
  }

  function renderReviews(product) {
    const section = qs("productReviewsSection");
    if (!section) return;
    const model = buildReviewModel(product);
    renderRatingSummary(model);
    renderRatingBreakdown(model);
    renderReviewsList(model);
  }

  /*==================================================
    WRITE A REVIEW
  ==================================================*/

  function setReviewFormMsg(text, kind) {
    const el = qs("reviewFormMsg");
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || "";
    el.classList.remove("is-error", "is-success");
    if (kind) el.classList.add(kind === "error" ? "is-error" : "is-success");
  }

  function bindReviewForm(product) {
    const form = qs("reviewForm");
    if (!form || typeof Storefront.reviewUpsert !== "function") return;

    const starsHost = qs("reviewFormStars");
    const nameInput = qs("reviewFormName");
    const textInput = qs("reviewFormText");
    const submitBtn = qs("reviewFormSubmit");

    let selectedRating = 0;

    function paintStars() {
      qsa(".review-star-btn", starsHost).forEach((btn) => {
        const value = Number(btn.dataset.value);
        const on = value <= selectedRating;
        btn.classList.toggle("active", on);
        btn.textContent = on ? "★" : "☆";
      });
    }

    starsHost?.addEventListener("click", (e) => {
      const btn = e.target.closest(".review-star-btn");
      if (!btn) return;
      selectedRating = Number(btn.dataset.value);
      paintStars();
    });

    const account = typeof Storefront.getAccount === "function" ? Storefront.getAccount() : null;
    if (account?.name && nameInput) nameInput.value = account.name;

    form.addEventListener("submit", (e) => {
      e.preventDefault();

      const name = String(nameInput?.value || "").trim();
      const text = String(textInput?.value || "").trim();

      if (!name) {
        setReviewFormMsg("اكتب اسمك الأول.", "error");
        nameInput?.focus();
        return;
      }
      if (!selectedRating) {
        setReviewFormMsg("اختار تقييم من 1 لـ 5 نجوم.", "error");
        return;
      }
      if (!text || text.length < 3) {
        setReviewFormMsg("اكتب تعليق قصير عن المنتج.", "error");
        textInput?.focus();
        return;
      }

      submitBtn.disabled = true;

      Storefront.reviewUpsert({
        productId: product.id,
        customerName: name,
        rating: selectedRating,
        text,
        status: "pending"
      });

      setReviewFormMsg("تم إرسال تقييمك، هيظهر بعد مراجعته من الإدارة. شكرًا ليك.", "success");
      notify("تم إرسال التقييم", "شكرًا لمشاركة رأيك");

      form.reset();
      if (account?.name && nameInput) nameInput.value = account.name;
      selectedRating = 0;
      paintStars();
      submitBtn.disabled = false;
    });

    paintStars();
  }

  /** Reviews are approved from the Admin Reviews page — re-render live when that happens. */
  function bindReviewsLiveUpdate(product) {
    window.addEventListener("storefront:change", (e) => {
      if (e.detail?.kind === "reviews") renderReviews(product);
    });
  }

  /*==================================================
    SIMILAR PRODUCTS
  ==================================================*/

  /** Quick-adds a similar/recent product straight to the cart (qty 1). */
  function quickAddToCart(id) {
    const p = Storefront.getProductById(products, id);
    if (!p) return;
    Storefront.cartAdd(id, 1);
    renderCartDrawer();
    notify("تمت الإضافة", p.name);
  }

  /** Builds a compact card for similar/recent product grids — same shared
   *  ProductCard component used on the shop grid, just in "compact" size. */
  function buildMiniCard(product) {
    return Storefront.buildProductCard(product, formatter, {
      variant: "compact",
      onAddToCart: quickAddToCart
    });
  }

  function renderSimilarProducts(product) {
    const section = qs("similarSection");
    const host = qs("similarProducts");
    if (!section || !host) return;

    const similar = products.filter((p) => p.id !== product.id && p.category === product.category).slice(0, 8);

    if (!similar.length) {
      section.hidden = true;
      return;
    }

    section.hidden = false;
    host.innerHTML = "";
    const frag = document.createDocumentFragment();
    similar.forEach((p) => frag.appendChild(buildMiniCard(p)));
    host.appendChild(frag);
  }

  /*==================================================
    RECENTLY VIEWED
  ==================================================*/

  function loadRecentIds() {
    const raw = Storefront.loadFromStorage(RECENT_KEY);
    const parsed = raw ? Storefront.safeJsonParse(raw, []) : [];
    return Array.isArray(parsed) ? parsed : [];
  }

  /** Persists the current product id at the front of the recently-viewed list. */
  function saveRecentlyViewed(id) {
    const list = loadRecentIds().filter((existing) => existing !== id);
    list.unshift(id);
    Storefront.saveToStorage(RECENT_KEY, JSON.stringify(list.slice(0, RECENT_LIMIT)));
  }

  function renderRecentlyViewed(currentProduct) {
    const section = qs("recentSection");
    const host = qs("recentProducts");
    if (!section || !host) return;

    const ids = loadRecentIds().filter((id) => id !== currentProduct.id);
    const recent = ids.map((id) => Storefront.getProductById(products, id)).filter(Boolean).slice(0, 8);

    if (!recent.length) {
      section.hidden = true;
      return;
    }

    section.hidden = false;
    host.innerHTML = "";
    const frag = document.createDocumentFragment();
    recent.forEach((p) => frag.appendChild(buildMiniCard(p)));
    host.appendChild(frag);
  }

  /*==================================================
    TABS
  ==================================================*/

  function bindTabs(product) {
    const nav = document.querySelector(".tabs-nav");
    if (!nav) return;

    const buttons = qsa(".tab-btn", nav);
    const keys = ["description", "specifications", "shipping"];

    buttons.forEach((btn, idx) => {
      btn.addEventListener("click", () => {
        buttons.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.activeTab = keys[idx] || "description";
        renderTabContent(product, state.activeTab);
      });
    });
  }

  /*==================================================
    SHARE
  ==================================================*/

  /** Copies the current product URL to the clipboard, if a share control exists. */
  async function copyProductLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      notify("تم النسخ", "لينك المنتج اتنسخ");
    } catch {
      notify("تعذر النسخ", "انسخ اللينك يدويًا من شريط العنوان");
    }
  }

  /** Uses the native Web Share API when available, falling back to copy-link. */
  async function shareProduct(product) {
    const shareData = {
      title: product.name,
      text: product.name + " - " + (config.name || "MOODY STORE"),
      url: window.location.href
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        // User cancelled or share failed — fall through to copy-link.
      }
    }
    copyProductLink();
  }

  function bindShare(product) {
    const shareBtn = qs("shareBtn") || document.querySelector('[data-action="share"]');
    const copyBtn = qs("copyLinkBtn") || document.querySelector('[data-action="copy-link"]');

    shareBtn?.addEventListener("click", () => shareProduct(product));
    copyBtn?.addEventListener("click", copyProductLink);
  }

  /*==================================================
    TOAST
  ==================================================*/
  // Toast rendering itself lives in Storefront.toast (store-core.js).
  // `notify()` above is the safe local wrapper used throughout this file.

  /*==================================================
    EVENTS
  ==================================================*/

  /** Wires the header's theme toggle button (mirrors behaviour on other pages). */
  function bindThemeToggle() {
    const btn = qs("themeToggle");
    btn?.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "light";
      Storefront.setTheme(current === "dark" ? "light" : "dark");
    });
  }

  /** Re-renders cart-dependent UI when the account changes (guest <-> logged in). */
  function bindAccountSync() {
    window.addEventListener("storefront:accountchange", renderCartDrawer);
  }

  /*==================================================
    INIT
  ==================================================*/

  function initProductPage(product) {
    state.product = product;
    state.images = Array.isArray(product.images) && product.images.length ? product.images : [Storefront.FALLBACK_IMAGE];

    renderProductDetails(product);
    updateSEO(product);
    renderGallery(state.images, product.name);
    bindGallery();
    bindZoom();

    // Sizes/colors must be resolved BEFORE the stock/sku refresh below,
    // since renderProductDetails() (above) rendered them against no
    // selection yet — this call re-syncs SKU/stock/add-button/qty-cap
    // to whichever color+size ended up auto-selected.
    renderSizes(product);
    renderColors(product);
    bindOptionGroups(product);
    refreshVariantAvailability(product);

    bindQuantity(product);
    bindAddToCart(product);
    bindBuyNow(product);
    bindWishlist(product);
    bindShare(product);
    bindTabs(product);

    renderReviews(product);
    bindReviewForm(product);
    bindReviewsLiveUpdate(product);
    renderSimilarProducts(product);
    renderRecentlyViewed(product);
    saveRecentlyViewed(product.id);

    Storefront.hydrateIcons();
  }

  function init() {
    bindThemeToggle();
    bindCartDrawer();
    bindAccountSync();
    renderCartDrawer();

    const product = loadCurrentProduct();
    if (!product) {
      renderNotFound();
      Storefront.hydrateIcons();
      return;
    }

    initProductPage(product);

    // Shop Sync: reflect real-time admin edits (price/stock) without a full
    // re-render — renderPrice/renderStock are idempotent DOM setters only,
    // so this is safe to call repeatedly with no duplicate-listener risk.
    window.addEventListener("storefront:change", (e) => {
      if (e.detail?.kind !== "products") return;
      const products = Storefront.loadProducts();
      const fresh = Storefront.getProductById(products, product.id);
      if (!fresh) return;
      Object.assign(product, fresh);
      renderPrice(product);
      renderStock(product);
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
