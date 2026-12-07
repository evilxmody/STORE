(() => {
  function qs(id) {
    return document.getElementById(id);
  }
  function uniq(arr) {
    return [ ...new Set(arr) ];
  }
  function normalizeText(s) {
    return String(s || "").trim().toLowerCase();
  }
  function getRealRating(p) {
    const rating = Number(p?.rating ?? p?.avgRating ?? p?.ratingAverage);
    if (!Number.isFinite(rating) || rating <= 0) return null;
    const countRaw = p?.reviewCount ?? p?.reviewsCount ?? p?.ratingCount ?? p?.reviews;
    const count = Number(countRaw);
    return {
      rating: rating,
      count: Number.isFinite(count) ? count : null
    };
  }
  const HEART_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' + '<path d="M12 20.5s-7.2-4.6-10-9.3C.3 8.1 1.6 4.5 5 3.4c2.3-.7 4.4.2 6 2.1 1.6-1.9 3.7-2.8 6-2.1 3.4 1.1 4.7 4.7 3 7.8-2.8 4.7-10 9.3-10 9.3z" ' + 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  function productImageFallback(p) {
    return p.image || p.thumbnail || p.img || null;
  }
  function sameVariant(item, color, size) {
    return (item.color || null) === (color || null) && (item.size || null) === (size || null);
  }
  (function patchLoadProductsForVariants() {
    const coreLoadProducts = Storefront.loadProducts;
    if (typeof coreLoadProducts !== "function") return;
    Storefront.loadProducts = function() {
      const sanitized = coreLoadProducts();
      if (!Array.isArray(sanitized) || !sanitized.length) return sanitized;
      const stored = Storefront.loadFromStorage(Storefront.STORAGE.products);
      const parsed = stored ? Storefront.safeJsonParse(stored, null) : null;
      const rawList = Array.isArray(parsed) ? parsed : Array.isArray(window.STORE_PRODUCTS) ? window.STORE_PRODUCTS : [];
      const rawById = new Map(rawList.map(p => [ String(p?.id || ""), p ]));
      sanitized.forEach(p => {
        const raw = rawById.get(p.id);
        if (!raw) return;
        if (p.colors == null && raw.colors != null) p.colors = raw.colors;
        if (p.sizes == null && raw.sizes != null) p.sizes = raw.sizes;
        if (p.variants == null && raw.variants != null) p.variants = raw.variants;
      });
      return sanitized;
    };
  })();
  Storefront.cartAddVariant = function(productId, qty, variant) {
    const cart = Storefront.cartLoad();
    const addQty = Storefront.clampInt(qty ?? 1, 1, 99);
    const color = variant?.color || null;
    const size = variant?.size || null;
    const idx = cart.items.findIndex(it => it.id === productId && sameVariant(it, color, size));
    if (idx >= 0) {
      cart.items[idx].qty = Storefront.clampInt(cart.items[idx].qty + addQty, 1, 99);
      if (variant?.coverImage) cart.items[idx].coverImage = variant.coverImage;
      if (Array.isArray(variant?.images)) cart.items[idx].images = variant.images;
      if (variant?.sku) cart.items[idx].sku = variant.sku;
    } else {
      const item = {
        id: productId,
        qty: addQty
      };
      if (color) item.color = color;
      if (size) item.size = size;
      if (variant?.coverImage) item.coverImage = variant.coverImage;
      if (Array.isArray(variant?.images)) item.images = variant.images;
      if (variant?.price != null) item.price = variant.price;
      if (variant?.name) item.name = variant.name;
      if (variant?.sku) item.sku = variant.sku;
      cart.items.push(item);
    }
    Storefront.cartSave(cart);
    return cart;
  };
  Storefront.cartSetQtyVariant = function(productId, qty, variant) {
    const cart = Storefront.cartLoad();
    const nextQty = Storefront.clampInt(qty, 0, 99);
    const color = variant?.color || null;
    const size = variant?.size || null;
    const idx = cart.items.findIndex(it => it.id === productId && sameVariant(it, color, size));
    if (idx >= 0) {
      if (nextQty <= 0) cart.items.splice(idx, 1); else cart.items[idx].qty = nextQty;
    }
    Storefront.cartSave(cart);
    return cart;
  };
  Storefront.cartSaveVariant = function(productId, originalVariant, nextItem) {
    const cart = Storefront.cartLoad();
    const oldColor = originalVariant?.color || null;
    const oldSize = originalVariant?.size || null;
    const originalIdx = cart.items.findIndex(it => it.id === productId && sameVariant(it, oldColor, oldSize));
    const nextQty = Storefront.clampInt(nextItem?.qty ?? 1, 1, 99);
    const nextColor = nextItem?.color || null;
    const nextSize = nextItem?.size || null;
    if (originalIdx < 0) {
      return Storefront.cartAddVariant(productId, nextQty, nextItem);
    }
    const collisionIdx = cart.items.findIndex((it, i) => i !== originalIdx && it.id === productId && sameVariant(it, nextColor, nextSize));
    if (collisionIdx >= 0) {
      cart.items[collisionIdx].qty = Storefront.clampInt(cart.items[collisionIdx].qty + nextQty, 1, 99);
      if (nextItem?.coverImage) cart.items[collisionIdx].coverImage = nextItem.coverImage;
      if (Array.isArray(nextItem?.images)) cart.items[collisionIdx].images = nextItem.images;
      if (nextItem?.sku) cart.items[collisionIdx].sku = nextItem.sku;
      cart.items.splice(originalIdx, 1);
    } else {
      const item = cart.items[originalIdx];
      item.qty = nextQty;
      if (nextColor) item.color = nextColor; else delete item.color;
      if (nextSize) item.size = nextSize; else delete item.size;
      if (nextItem?.coverImage) item.coverImage = nextItem.coverImage;
      if (Array.isArray(nextItem?.images)) item.images = nextItem.images;
      if (nextItem?.price != null) item.price = nextItem.price;
      if (nextItem?.name) item.name = nextItem.name;
      if (nextItem?.sku) item.sku = nextItem.sku;
    }
    Storefront.cartSave(cart);
    return cart;
  };
  function variantLabel(item) {
    const parts = [];
    if (item.color) parts.push("اللون: " + item.color);
    if (item.size) parts.push("المقاس: " + item.size);
    return parts.join(" • ");
  }
  /* These delegate straight to the shared variant system in store-core.js
     (Storefront.normalizeVariantColors / normalizeVariantSizes) — same
     function the product page uses. No second implementation. */
  function normalizeCardColors(p) {
    return Storefront.normalizeVariantColors(p);
  }
  function normalizeCardSizes(p) {
    return Storefront.normalizeVariantSizes(p);
  }
  const ARROW_ICON_PREV = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ARROW_ICON_NEXT = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function buildCardMedia(p, options = {}) {
    const frame = document.createElement("div");
    frame.className = "card-media-frame";
    const images = Array.isArray(p.images) && p.images.length ? p.images : [ productImageFallback(p) ];
    const multi = images.length > 1;
    const skeleton = document.createElement("div");
    skeleton.className = "card-media-skeleton";
    frame.appendChild(skeleton);
    const track = document.createElement("div");
    track.className = "card-slider-track";
    track.style.direction = "ltr";
    frame.appendChild(track);
    const slideImgs = images.map((src, i) => {
      const slide = document.createElement("div");
      slide.className = "card-slide";
      slide.style.cssText = "flex:0 0 100%;width:100%;height:100%;position:relative;";
      track.appendChild(slide);
      const img = document.createElement("img");
      img.className = "card-slide-img";
      img.alt = p.name + (multi ? " - " + (i + 1) : "");
      img.decoding = "async";
      if (i === 0) {
        img.loading = "eager";
        img.setAttribute("fetchpriority", "high");
      } else {
        img.loading = "lazy";
      }
      const reveal = () => {
        img.classList.add("is-loaded");
        if (i === 0) skeleton.classList.add("is-hidden");
      };
      img.addEventListener("load", reveal, {
        once: true
      });
      img.addEventListener("error", reveal, {
        once: true
      });
      slide.appendChild(img);
      Storefront.setImage(img, src);
      if (img.complete && img.naturalWidth > 0) reveal();
      return img;
    });
    if (!multi) {
      if (typeof options.onChange === "function") options.onChange(0, images[0]);
      return {
        frame: frame,
        goTo: () => {},
        getCurrentImage: () => images[0],
        getCurrentIndex: () => 0
      };
    }
    const dots = document.createElement("div");
    dots.className = "card-dots";
    const dotEls = images.map((_, i) => {
      const dot = document.createElement("span");
      dot.className = "card-dot" + (i === 0 ? " active" : "");
      dots.appendChild(dot);
      return dot;
    });
    frame.appendChild(dots);
    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "card-slider-arrow prev";
    prevBtn.setAttribute("aria-label", "الصورة السابقة");
    prevBtn.innerHTML = ARROW_ICON_PREV;
    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "card-slider-arrow next";
    nextBtn.setAttribute("aria-label", "الصورة التالية");
    nextBtn.innerHTML = ARROW_ICON_NEXT;
    frame.appendChild(prevBtn);
    frame.appendChild(nextBtn);
    let current = 0;
    function updateDots() {
      dotEls.forEach((d, i) => d.classList.toggle("active", i === current));
    }
    function goTo(index, animate = true) {
      current = (index % images.length + images.length) % images.length;
      // Same transition as the Product Details gallery (goToSlide() in
      // product.js): "transform .45s ease". Cards loop past the ends
      // (index wraps via modulo above) instead of clamping, per the
      // card-slider spec.
      track.style.transition = animate ? "transform .45s ease" : "none";
      track.style.transform = "translate3d(" + current * -100 + "%,0,0)";
      updateDots();
      if (typeof options.onChange === "function") options.onChange(current, images[current]);
    }
    prevBtn.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();
      goTo(current - 1);
    });
    nextBtn.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();
      goTo(current + 1);
    });
    dotEls.forEach((dot, i) => {
      dot.addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        goTo(i);
      });
    });
    let startX = 0;
    let startY = 0;
    let deltaX = 0;
    let dragging = false;
    let horizontal = null;
    track.addEventListener("touchstart", e => {
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      deltaX = 0;
      dragging = true;
      horizontal = null;
      track.style.transition = "none";
    }, {
      passive: true
    });
    track.addEventListener("touchmove", e => {
      if (!dragging) return;
      const t = e.touches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      if (horizontal === null) horizontal = Math.abs(dx) > Math.abs(dy);
      if (!horizontal) return;
      e.preventDefault();
      deltaX = dx;
      const width = track.clientWidth || 1;
      const percent = deltaX / width * 100;
      track.style.transform = "translate3d(" + (current * -100 + percent) + "%,0,0)";
    }, {
      passive: false
    });
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      track.style.transition = "transform .45s ease";
      const width = track.clientWidth || 1;
      if (horizontal && Math.abs(deltaX) > width * .18) {
        goTo(current + (deltaX < 0 ? 1 : -1));
      } else {
        goTo(current);
      }
      deltaX = 0;
      horizontal = null;
    }
    track.addEventListener("touchend", endDrag);
    track.addEventListener("touchcancel", endDrag);
    frame.tabIndex = 0;
    frame.setAttribute("role", "group");
    frame.setAttribute("aria-label", "معرض صور المنتج");
    frame.addEventListener("keydown", e => {
      // Same RTL keyboard convention as Product Details' bindGallery() in
      // product.js: ArrowLeft moves to the next slide, ArrowRight to the
      // previous one (reading direction is right-to-left, so "forward"
      // is left). The click arrows themselves are unaffected — prevBtn
      // stays physically on the left / goes back, nextBtn stays on the
      // right / goes forward, per the card-slider spec.
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goTo(current + 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goTo(current - 1);
      }
    });
    const startIndex = Number.isInteger(options.startIndex) ? options.startIndex : 0;
    goTo(startIndex, false);
    return {
      frame: frame,
      goTo: goTo,
      getCurrentImage: () => images[current],
      getCurrentIndex: () => current
    };
  }
  function openVariantModal(product, formatter, config, opts = {}) {
    const mode = opts.mode === "edit" ? "edit" : "add";
    const existing = opts.existing || {};
    const images = Array.isArray(product.images) && product.images.length ? product.images : [ productImageFallback(product) ];
    const colors = normalizeCardColors(product);
    const sizes = normalizeCardSizes(product);
    let selectedColor = existing.color || (colors[0]?.name ?? null);
    let selectedSize = existing.size || (sizes[0]?.name ?? null);
    let selectedEntry = colors.find(c => c.name === selectedColor) || null;
    let selectedSizeEntry = sizes.find(s => s.name === selectedSize) || null;
    let qty = Storefront.clampInt(existing.qty ?? 1, 1, 99);
    let currentImage = existing.coverImage || images[0];
    const overlay = document.createElement("div");
    overlay.className = "variant-modal-overlay";
    const modal = document.createElement("div");
    modal.className = "variant-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", (mode === "edit" ? "تعديل " : "إضافة ") + product.name);
    overlay.appendChild(modal);
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "variant-modal-close";
    closeBtn.setAttribute("aria-label", "إغلاق");
    closeBtn.innerHTML = "&times;";
    modal.appendChild(closeBtn);
    const layout = document.createElement("div");
    layout.className = "variant-modal-layout";
    modal.appendChild(layout);
    const mediaCol = document.createElement("div");
    mediaCol.className = "variant-modal-media";
    let thumbEls = [];
    let gallery = null;

    /* Rebuilds the gallery + thumb strip for a given image list, so the
       media column never keeps showing another color's photos. Used for
       both the permanent (click) switch and the temporary (hover) preview. */
    function mountGallery(imgList, startIdx, opts = {}) {
      const list = imgList && imgList.length ? imgList : images;
      const idx = Math.max(0, Math.min(startIdx || 0, list.length - 1));
      mediaCol.innerHTML = "";
      gallery = buildCardMedia(Object.assign({}, product, {
        images: list
      }), {
        startIndex: idx,
        onChange: (i, src) => {
          currentImage = src;
          thumbEls.forEach((t, ti) => t.classList.toggle("active", ti === i));
        }
      });
      // Committed color switches get a subtle fade + scale transition on
      // the media frame instead of an instant swap; hover previews and the
      // initial mount stay instant so browsing colors still feels snappy.
      if (opts.animate) {
        gallery.frame.classList.add("variant-media-swap");
        gallery.frame.addEventListener("animationend", () => {
          gallery.frame.classList.remove("variant-media-swap");
        }, { once: true });
      }
      mediaCol.appendChild(gallery.frame);
      thumbEls = [];
      if (list.length > 1) {
        const strip = document.createElement("div");
        strip.className = "variant-modal-thumbs";
        thumbEls = list.map((src, i) => {
          const t = document.createElement("button");
          t.type = "button";
          t.className = "variant-modal-thumb" + (i === idx ? " active" : "");
          t.setAttribute("aria-label", "صورة " + (i + 1));
          const timg = document.createElement("img");
          timg.loading = "lazy";
          timg.alt = "";
          Storefront.setImage(timg, src);
          t.appendChild(timg);
          t.addEventListener("click", () => gallery.goTo(i));
          strip.appendChild(t);
          return t;
        });
        mediaCol.appendChild(strip);
      }
      currentImage = list[idx];
    }

    /* Restores the gallery to whichever color is actually SELECTED
       (not just hovered) — this is what makes hover previews revert. */
    function mountSelectedGallery() {
      const list = Storefront.resolveVariantImages(product, selectedEntry);
      const startIdx = existing.coverImage ? Math.max(0, list.indexOf(existing.coverImage)) : 0;
      mountGallery(list, startIdx);
    }

    mountSelectedGallery();
    layout.appendChild(mediaCol);
    const infoCol = document.createElement("div");
    infoCol.className = "variant-modal-info";
    layout.appendChild(infoCol);
    const infoScroll = document.createElement("div");
    infoScroll.className = "variant-modal-info-scroll";
    infoCol.appendChild(infoScroll);
    if (product.category) {
      const cat = document.createElement("span");
      cat.className = "variant-modal-category";
      cat.textContent = product.category;
      infoScroll.appendChild(cat);
    }
    const name = document.createElement("h2");
    name.className = "variant-modal-name";
    name.textContent = product.name;
    infoScroll.appendChild(name);
    const price = document.createElement("div");
    price.className = "variant-modal-price";
    price.textContent = formatter.format(product.price || 0);
    infoScroll.appendChild(price);

    if (product.description) {
      const desc = document.createElement("p");
      desc.className = "variant-modal-desc";
      desc.textContent = product.description;
      infoScroll.appendChild(desc);
    }

    function divider() {
      const hr = document.createElement("div");
      hr.className = "variant-modal-divider";
      infoScroll.appendChild(hr);
    }

    const stockNote = document.createElement("div");
    stockNote.className = "variant-modal-stock muted tiny";
    stockNote.hidden = true;
    infoScroll.appendChild(stockNote);

    function updateStockUI() {
      const stock = Storefront.resolveVariantStock(product, selectedEntry, selectedSizeEntry);
      stockNote.classList.remove("is-out");
      if (stock == null) {
        stockNote.hidden = true;
        confirmBtn.disabled = false;
        return;
      }
      stockNote.hidden = false;
      if (stock <= 0) {
        stockNote.textContent = "غير متاح";
        stockNote.classList.add("is-out");
        confirmBtn.disabled = true;
      } else {
        stockNote.textContent = stock <= 5 ? "متبقي " + stock + " فقط" : "متاح";
        confirmBtn.disabled = false;
        if (qty > stock) setQty(stock);
      }
    }

    let colorError = null;
    if (colors.length) {
      divider();
      const section = document.createElement("div");
      section.className = "variant-section";
      const label = document.createElement("span");
      label.className = "variant-section-label";
      label.textContent = "اللون" + (selectedColor ? ": " + selectedColor : "");
      section.appendChild(label);
      const filters = document.createElement("div");
      filters.className = "color-filters";
      colors.forEach(c => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "color-chip" + (c.name === selectedColor ? " active" : "");
        chip.style.setProperty("--chip-color", c.hex);
        chip.title = c.name;
        chip.setAttribute("aria-label", c.name);
        chip.disabled = c.available === false;
        chip.addEventListener("click", () => {
          selectedColor = c.name;
          selectedEntry = c;
          label.textContent = "اللون: " + c.name;
          filters.querySelectorAll(".color-chip").forEach(el => el.classList.remove("active"));
          chip.classList.add("active");
          colorError = null;
          section.classList.remove("has-error");
          mountGallery(Storefront.resolveVariantImages(product, c), 0, { animate: true });
          updateStockUI();

          // Premium micro-interaction: the clicked swatch scales down then
          // settles back with a subtle bounce, plus a quick ripple pulse
          // out from the circle. Purely additive — no layout, color, size
          // or functional change to the chip itself.
          chip.classList.remove("chip-pop");
          void chip.offsetWidth; // restart the animation on repeat clicks
          chip.classList.add("chip-pop");
          chip.addEventListener("animationend", () => {
            chip.classList.remove("chip-pop");
          }, { once: true });

          const ripple = document.createElement("span");
          ripple.className = "chip-ripple";
          ripple.setAttribute("aria-hidden", "true");
          chip.appendChild(ripple);
          ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
        });
        // Hover preview: swap the gallery to this color's photos without
        // committing to it. Reverts to the actually-selected color on
        // mouseleave, so the gallery never gets stuck on a hovered color.
        chip.addEventListener("mouseenter", () => {
          if (chip.disabled) return;
          mountGallery(Storefront.resolveVariantImages(product, c), 0);
        });
        chip.addEventListener("mouseleave", () => {
          mountSelectedGallery();
        });
        chip.addEventListener("focus", () => {
          if (chip.disabled) return;
          mountGallery(Storefront.resolveVariantImages(product, c), 0);
        });
        chip.addEventListener("blur", () => {
          mountSelectedGallery();
        });
        filters.appendChild(chip);
      });
      section.appendChild(filters);
      infoScroll.appendChild(section);
      colorError = section;
    }
    let sizeError = null;
    if (sizes.length) {
      divider();
      const section = document.createElement("div");
      section.className = "variant-section";
      const label = document.createElement("span");
      label.className = "variant-section-label";
      label.textContent = "المقاس" + (selectedSize ? ": " + selectedSize : "");
      section.appendChild(label);
      const filters = document.createElement("div");
      filters.className = "size-filters";
      sizes.forEach(s => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "size-chip" + (s.name === selectedSize ? " active" : "");
        chip.textContent = s.name;
        chip.disabled = s.available === false;
        chip.addEventListener("click", () => {
          selectedSize = s.name;
          selectedSizeEntry = s;
          label.textContent = "المقاس: " + s.name;
          filters.querySelectorAll(".size-chip").forEach(el => el.classList.remove("active"));
          chip.classList.add("active");
          sizeError = null;
          section.classList.remove("has-error");
          updateStockUI();
        });
        filters.appendChild(chip);
      });
      section.appendChild(filters);
      infoScroll.appendChild(section);
      sizeError = section;
    }
    divider();
    const qtySection = document.createElement("div");
    qtySection.className = "variant-section";
    const qtyLabel = document.createElement("span");
    qtyLabel.className = "variant-section-label";
    qtyLabel.textContent = "الكمية";
    qtySection.appendChild(qtyLabel);
    const stepper = document.createElement("div");
    stepper.className = "stepper";
    const minus = document.createElement("button");
    minus.type = "button";
    minus.textContent = "−";
    minus.setAttribute("aria-label", "إنقاص الكمية");
    const qtyInput = document.createElement("input");
    qtyInput.type = "text";
    qtyInput.inputMode = "numeric";
    qtyInput.value = String(qty);
    qtyInput.setAttribute("aria-label", "الكمية");
    const plus = document.createElement("button");
    plus.type = "button";
    plus.textContent = "+";
    plus.setAttribute("aria-label", "زيادة الكمية");
    function setQty(next) {
      qty = Storefront.clampInt(next, 1, 99);
      qtyInput.value = String(qty);
    }
    minus.addEventListener("click", () => setQty(qty - 1));
    plus.addEventListener("click", () => setQty(qty + 1));
    qtyInput.addEventListener("change", () => setQty(parseInt(qtyInput.value, 10) || 1));
    stepper.appendChild(minus);
    stepper.appendChild(qtyInput);
    stepper.appendChild(plus);
    qtySection.appendChild(stepper);
    infoScroll.appendChild(qtySection);
    divider();
    const actions = document.createElement("div");
    actions.className = "variant-modal-actions";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn btn-outline btn-wide";
    cancelBtn.textContent = "إلغاء";
    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "btn btn-primary btn-wide";
    confirmBtn.textContent = mode === "edit" ? "حفظ التعديلات" : "أضف للسلة";
    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);
    infoCol.appendChild(actions);
    function onKeydown(e) {
      if (e.key === "Escape") close();
    }
    function close() {
      document.removeEventListener("keydown", onKeydown);
      overlay.remove();
      document.body.style.overflow = "";
    }
    overlay.addEventListener("click", e => {
      if (e.target === overlay) close();
    });
    closeBtn.addEventListener("click", close);
    cancelBtn.addEventListener("click", close);
    document.addEventListener("keydown", onKeydown);
    confirmBtn.addEventListener("click", () => {
      if (colors.length && !selectedColor) {
        colorError?.classList.add("has-error");
        Storefront.toast("اختار اللون", "لازم تحدد اللون الأول");
        return;
      }
      if (sizes.length && !selectedSize) {
        sizeError?.classList.add("has-error");
        Storefront.toast("اختار المقاس", "لازم تحدد المقاس الأول");
        return;
      }
      const stock = Storefront.resolveVariantStock(product, selectedEntry, selectedSizeEntry);
      if (stock != null && stock <= 0) {
        Storefront.toast("غير متاح", "المقاس/اللون ده خلص من المخزون");
        return;
      }
      const variantImages = Storefront.resolveVariantImages(product, selectedEntry);
      const payload = {
        color: selectedColor,
        size: selectedSize,
        qty: qty,
        coverImage: currentImage || Storefront.resolveVariantCover(product, selectedEntry),
        images: variantImages,
        price: product.price,
        name: product.name,
        sku: Storefront.resolveVariantSku(product, selectedEntry, selectedSizeEntry)
      };
      let cart;
      if (mode === "edit") {
        cart = Storefront.cartSaveVariant(product.id, {
          color: existing.color,
          size: existing.size
        }, payload);
      } else {
        cart = Storefront.cartAddVariant(product.id, qty, payload);
      }
      close();
      Storefront.toast(mode === "edit" ? "تم الحفظ" : "تمت الإضافة", product.name);
      opts.onSaved?.(cart);
    });
    updateStockUI();
    document.body.appendChild(overlay);
    document.body.style.overflow = "hidden";
    window.requestAnimationFrame(() => {
      (colors.length ? layout.querySelector(".color-chip") : sizes.length ? layout.querySelector(".size-chip") : confirmBtn)?.focus();
    });
    return {
      close: close
    };
  }
  function buildProductCard(product, formatter, options = {}) {
    const p = product;
    const productUrl = "product.html?id=" + encodeURIComponent(p.id);
    function openProduct() {
      window.location.assign(productUrl);
    }
    const outOfStock = p.stock != null && Number(p.stock) <= 0;
    const hasCompare = p.compareAt != null && Number.isFinite(p.compareAt) && p.compareAt > p.price;
    const card = document.createElement("article");
    card.className = "card product-card" + (options.variant === "compact" ? " is-compact" : "") + (outOfStock ? " is-out-of-stock" : "");
    card.dataset.id = p.id;
    card.tabIndex = 0;
    card.setAttribute("role", "link");
    card.setAttribute("aria-label", "فتح " + p.name);
    const media = document.createElement("a");
    media.className = "card-media";
    media.href = productUrl;
    media.setAttribute("aria-label", "فتح المنتج");
    media.addEventListener("click", e => {
      e.preventDefault();
      openProduct();
    });
    let imgWrap = buildCardMedia(p);
    imgWrap.__images = Array.isArray(p.images) && p.images.length ? p.images : [ productImageFallback(p) ];
    media.appendChild(imgWrap.frame);
    const badges = document.createElement("div");
    badges.className = "card-badges";
    if (outOfStock) {
      const stockTag = document.createElement("span");
      stockTag.className = "tag tag-outofstock";
      stockTag.textContent = "نفذ من المخزون";
      badges.appendChild(stockTag);
    } else if (p.badge) {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = p.badge;
      badges.appendChild(tag);
    }
    if (badges.childElementCount) media.appendChild(badges);
    const wishlistBtn = document.createElement("button");
    wishlistBtn.type = "button";
    wishlistBtn.setAttribute("aria-label", options.showRemove ? "إزالة من المفضلة" : "إضافة للمفضلة");
    wishlistBtn.innerHTML = HEART_ICON;
    if (options.showRemove) {
      wishlistBtn.className = "wishlist-toggle active";
      wishlistBtn.addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        options.onRemove?.(p.id);
      });
    } else {
      wishlistBtn.className = "wishlist-toggle" + (isWishlisted(p.id) ? " active" : "");
      wishlistBtn.addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        const added = toggleWishlist(p.id);
        wishlistBtn.classList.toggle("active", added);
        Storefront.toast(added ? "أُضيف للمفضلة" : "أُزيل من المفضلة", p.name);
      });
    }
    media.appendChild(wishlistBtn);
    const body = document.createElement("div");
    body.className = "card-body";
    if (p.category) {
      const cat = document.createElement("span");
      cat.className = "card-category";
      cat.textContent = p.category;
      body.appendChild(cat);
    }
    const title = document.createElement("h3");
    title.className = "card-title";
    const titleLink = document.createElement("a");
    titleLink.href = productUrl;
    titleLink.textContent = p.name;
    titleLink.addEventListener("click", e => {
      e.preventDefault();
      openProduct();
    });
    title.appendChild(titleLink);
    body.appendChild(title);
    const realRating = getRealRating(p);
    if (realRating) {
      const rating = document.createElement("div");
      rating.className = "rating-row";
      rating.setAttribute("aria-label", "تقييم " + realRating.rating.toFixed(1) + " من 5");
      const stars = document.createElement("span");
      stars.className = "rating-stars";
      stars.setAttribute("aria-hidden", "true");
      stars.textContent = "★★★★★";
      const score = document.createElement("span");
      score.className = "rating-score";
      score.textContent = realRating.rating.toFixed(1);
      rating.appendChild(stars);
      rating.appendChild(score);
      if (realRating.count != null) {
        const reviews = document.createElement("span");
        reviews.className = "muted tiny";
        reviews.textContent = "(" + realRating.count + " تقييم)";
        rating.appendChild(reviews);
      }
      body.appendChild(rating);
    }
    const priceRow = document.createElement("div");
    priceRow.className = "price-row";
    if (hasCompare) {
      const compare = document.createElement("span");
      compare.className = "compare";
      compare.textContent = formatter.format(p.compareAt);
      priceRow.appendChild(compare);
    }
    const price = document.createElement("span");
    price.className = "price";
    price.textContent = formatter.format(p.price || 0);
    priceRow.appendChild(price);
    body.appendChild(priceRow);
    const cardColors = normalizeCardColors(p);
    if (cardColors.length) {
      const swatches = document.createElement("div");
      swatches.className = "card-colors";
      const VISIBLE = 5;

      // Resolves the color's own images via the SAME shared resolver
      // product.html uses (Storefront.resolveVariantImages), then rebuilds
      // the card media with buildCardMedia — the exact slider already used
      // for the base gallery above — instead of a second image system.
      // No-op if the color doesn't actually change the resolved images.
      function swapCardMedia(colorEntry) {
        const nextImages = Storefront.resolveVariantImages(p, colorEntry);
        const current = imgWrap.__images || [];
        const same = current.length === nextImages.length && current.every((src, i) => src === nextImages[i]);
        if (same) return;
        const freshWrap = buildCardMedia(Object.assign({}, p, { images: nextImages }));
        freshWrap.__images = nextImages;
        media.replaceChild(freshWrap.frame, imgWrap.frame);
        imgWrap = freshWrap;
      }

      const dotEls = cardColors.slice(0, VISIBLE).map(c => {
        const dot = document.createElement("span");
        dot.className = "card-color-dot" + (c.available === false ? " is-unavailable" : "");
        dot.style.background = c.hex;
        dot.title = c.name + (c.available === false ? " (غير متاح)" : "");
        swatches.appendChild(dot);
        return {
          el: dot,
          color: c
        };
      });

      // Delegated click handler (mirrors product.html's colorHost click
      // binding): commits the selection, updates the active indicator,
      // and swaps the gallery. Must never let the click bubble to the
      // card's own "open product" handler.
      let committedColor = null;
      swatches.addEventListener("click", e => {
        const dot = e.target.closest(".card-color-dot");
        if (!dot) return;
        e.preventDefault();
        e.stopPropagation();
        const match = dotEls.find(d => d.el === dot);
        if (!match || match.color.available === false) return;
        dotEls.forEach(d => d.el.classList.toggle("active", d.el === dot));
        committedColor = match.color;
        swapCardMedia(match.color);
      });

      // Hover preview: standing on a swatch shows that color's photo the
      // same way clicking it does, without committing to it. Leaving the
      // swatch (without clicking) reverts the media to whichever color is
      // actually selected — or the base images if none is selected yet —
      // so the card never gets stuck on a hovered color.
      dotEls.forEach(d => {
        d.el.addEventListener("mouseenter", () => {
          if (d.color.available === false) return;
          swapCardMedia(d.color);
        });
        d.el.addEventListener("mouseleave", () => {
          swapCardMedia(committedColor);
        });
        d.el.addEventListener("focus", () => {
          if (d.color.available === false) return;
          swapCardMedia(d.color);
        });
        d.el.addEventListener("blur", () => {
          swapCardMedia(committedColor);
        });
      });

      if (cardColors.length > VISIBLE) {
        const more = document.createElement("span");
        more.className = "card-color-more";
        more.textContent = "+" + (cardColors.length - VISIBLE);
        swatches.appendChild(more);
      }
      body.appendChild(swatches);
    }
    const spacer = document.createElement("div");
    spacer.className = "card-spacer";
    body.appendChild(spacer);
    const actions = document.createElement("div");
    actions.className = "card-actions";
    const add = document.createElement("button");
    add.className = "btn btn-primary btn-wide";
    add.type = "button";
    add.textContent = outOfStock ? "غير متاح" : "إضافة للسلة";
    add.disabled = outOfStock;
    add.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();
      if (outOfStock) return;
      options.onAddToCart?.(p.id);
    });
    actions.appendChild(add);
    body.appendChild(actions);
    card.appendChild(media);
    card.appendChild(body);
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
  function buildCategoryOptions(selectEl, products) {
    if (!selectEl) return;
    const categories = uniq(products.map(p => p.category).filter(Boolean)).sort((a, b) => a.localeCompare(b, "ar"));
    selectEl.innerHTML = "";
    const all = document.createElement("option");
    all.value = "";
    all.textContent = "الكل";
    selectEl.appendChild(all);
    categories.forEach(c => {
      const opt = document.createElement("option");
      opt.value = c;
      opt.textContent = c;
      selectEl.appendChild(opt);
    });
  }
  const WISHLIST_KEY = "storefront_wishlist_v1";
  function loadWishlist() {
    const raw = Storefront.loadFromStorage(WISHLIST_KEY);
    const parsed = raw ? Storefront.safeJsonParse(raw, []) : [];
    return Array.isArray(parsed) ? parsed : [];
  }
  function isWishlisted(id) {
    return loadWishlist().includes(id);
  }
  function toggleWishlist(id) {
    const list = loadWishlist();
    const idx = list.indexOf(id);
    if (idx >= 0) list.splice(idx, 1); else list.push(id);
    Storefront.saveToStorage(WISHLIST_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent("storefront:change", {
      detail: {
        kind: "wishlist"
      }
    }));
    return idx < 0;
  }
  function renderProducts(gridEl, products, formatter, onAddToCart) {
    if (!gridEl) return;
    gridEl.innerHTML = "";
    const frag = document.createDocumentFragment();
    products.forEach(p => {
      frag.appendChild(buildProductCard(p, formatter, {
        onAddToCart: onAddToCart
      }));
    });
    gridEl.appendChild(frag);
  }
  Storefront.buildProductCard = buildProductCard;
  Storefront.buildCardMedia = buildCardMedia;
  Storefront.openVariantModal = openVariantModal;
  function applyFilters(products, query, category, sortKey) {
    const q = normalizeText(query);
    let list = products.slice();
    if (category) list = list.filter(p => p.category === category);
    if (q) {
      list = list.filter(p => {
        const hay = normalizeText(p.name + " " + (p.description || "") + " " + (p.category || ""));
        return hay.includes(q);
      });
    }
    switch (sortKey) {
     case "priceAsc":
      list.sort((a, b) => (a.price || 0) - (b.price || 0));
      break;

     case "priceDesc":
      list.sort((a, b) => (b.price || 0) - (a.price || 0));
      break;

     case "nameAsc":
      list.sort((a, b) => a.name.localeCompare(b.name, "ar"));
      break;

     case "newest":
      list.reverse();
      break;

     default:
      break;
    }
    return list;
  }
  function wireCartDrawer(products, config, formatter) {
    const overlay = qs("drawerOverlay");
    const drawer = qs("cartDrawer");
    const openBtn = qs("cartOpen");
    const closeBtn = qs("cartClose");
    const clearBtn = qs("cartClear");
    const itemsHost = qs("cartItems");
    const cartTotalEl = qs("cartTotal");
    const countEl = qs("cartCount");
    function setOpen(isOpen) {
      if (!overlay || !drawer) return;
      overlay.hidden = !isOpen;
      drawer.classList.toggle("active", isOpen);
      overlay.classList.toggle("active", isOpen);
      drawer.setAttribute("aria-hidden", isOpen ? "false" : "true");
      document.body.style.overflow = isOpen ? "hidden" : "";
      if (isOpen) {
        renderCart();
      }
    }
    function renderCart() {
      const cart = Storefront.cartLoad();
      const count = Storefront.cartCount(cart);
      if (countEl) countEl.textContent = String(count);
      const subtotal = Storefront.cartSubtotal(products, cart);
      if (cartTotalEl) cartTotalEl.textContent = formatter.format(subtotal);
      if (!itemsHost) return;
      itemsHost.innerHTML = "";
      if (!cart.items.length) {
        const empty = document.createElement("div");
        empty.className = "empty-state";
        const p1 = document.createElement("p");
        p1.className = "empty-title";
        p1.textContent = "السلة فاضية.";
        const p2 = document.createElement("p");
        p2.className = "empty-subtitle";
        p2.textContent = "اختار منتج واضفه للسلة.";
        empty.appendChild(p1);
        empty.appendChild(p2);
        itemsHost.appendChild(empty);
        Storefront.hydrateIcons();
        return;
      }
      cart.items.forEach(it => {
        const product = Storefront.getProductById(products, it.id);
        if (!product) return;
        const row = document.createElement("div");
        row.className = "cart-item";
        const productUrl = "product.html?id=" + encodeURIComponent(product.id);
        const mediaBox = document.createElement("div");
        mediaBox.className = "cart-item-media";
        const itemImages = Array.isArray(it.images) && it.images.length ? it.images : (product.images || []);
        const startCover = it.coverImage || itemImages[0];
        const startIdx = Math.max(0, itemImages.findIndex(src => src === startCover));
        const gallery = buildCardMedia(Object.assign({}, product, { images: itemImages }), { startIndex: startIdx });
        mediaBox.appendChild(gallery.frame);

        if (itemImages.length > 1) {
          const thumbs = document.createElement("div");
          thumbs.className = "cart-item-thumbs";
          itemImages.forEach((src, i) => {
            const t = document.createElement("button");
            t.type = "button";
            t.className = "cart-item-thumb" + (i === startIdx ? " active" : "");
            t.setAttribute("aria-label", "صورة " + (i + 1));
            const timg = document.createElement("img");
            timg.loading = "lazy";
            timg.alt = "";
            Storefront.setImage(timg, src);
            t.appendChild(timg);
            t.addEventListener("click", e => {
              e.preventDefault();
              e.stopPropagation();
              gallery.goTo(i);
              thumbs.querySelectorAll(".cart-item-thumb").forEach(el => el.classList.remove("active"));
              t.classList.add("active");
            });
            thumbs.appendChild(t);
          });
          mediaBox.appendChild(thumbs);
        }

        function openEdit(e) {
          e.preventDefault();
          openVariantModal(product, formatter, config, {
            mode: "edit",
            existing: {
              color: it.color,
              size: it.size,
              qty: it.qty,
              coverImage: it.coverImage || product.images?.[0]
            },
            onSaved: () => renderCart()
          });
        }
        mediaBox.addEventListener("click", openEdit);
        const meta = document.createElement("div");
        meta.className = "cart-meta";
        const titleRow = document.createElement("div");
        titleRow.className = "cart-title";
        const link = document.createElement("a");
        link.href = productUrl;
        link.textContent = product.name;
        titleRow.appendChild(link);
        meta.appendChild(titleRow);
        if (product.category) {
          const catEl = document.createElement("span");
          catEl.className = "cart-item-category muted tiny";
          catEl.textContent = product.category;
          meta.appendChild(catEl);
        }
        if (it.color) {
          const colorEl = document.createElement("span");
          colorEl.className = "cart-item-variant-line muted tiny";
          colorEl.textContent = "اللون: " + it.color;
          meta.appendChild(colorEl);
        }
        if (it.size) {
          const sizeEl = document.createElement("span");
          sizeEl.className = "cart-item-variant-line muted tiny";
          sizeEl.textContent = "المقاس: " + it.size;
          meta.appendChild(sizeEl);
        }
        const price = document.createElement("div");
        price.className = "cart-item-price";
        price.textContent = formatter.format(product.price || 0);
        meta.appendChild(price);
        const qtyRow = document.createElement("div");
        qtyRow.className = "qty-row";
        const stepper = document.createElement("div");
        stepper.className = "stepper";
        const minus = document.createElement("button");
        minus.type = "button";
        minus.setAttribute("aria-label", "تقليل");
        minus.innerHTML = '<span class="icon" data-icon="minus"></span>';
        const input = document.createElement("input");
        input.type = "number";
        input.min = "1";
        input.max = "99";
        input.value = String(it.qty);
        input.inputMode = "numeric";
        const plus = document.createElement("button");
        plus.type = "button";
        plus.setAttribute("aria-label", "زيادة");
        plus.innerHTML = '<span class="icon" data-icon="plus"></span>';
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "btn btn-ghost";
        remove.title = "حذف";
        remove.setAttribute("aria-label", "حذف");
        remove.innerHTML = '<span class="icon" data-icon="trash"></span>';
        function setQty(nextQty) {
          Storefront.cartSetQtyVariant(product.id, nextQty, {
            color: it.color,
            size: it.size
          });
          renderCart();
          Storefront.hydrateIcons();
        }
        minus.addEventListener("click", () => setQty(Number(input.value) - 1));
        plus.addEventListener("click", () => setQty(Number(input.value) + 1));
        input.addEventListener("change", () => setQty(Number(input.value)));
        remove.addEventListener("click", () => setQty(0));
        stepper.appendChild(minus);
        stepper.appendChild(input);
        stepper.appendChild(plus);
        qtyRow.appendChild(stepper);
        meta.appendChild(qtyRow);
        const rowActions = document.createElement("div");
        rowActions.className = "cart-item-actions";
        rowActions.appendChild(remove);
        meta.appendChild(rowActions);
        row.appendChild(mediaBox);
        row.appendChild(meta);
        itemsHost.appendChild(row);
      });
      Storefront.hydrateIcons();
    }
    if (openBtn) openBtn.addEventListener("click", () => setOpen(true));
    if (closeBtn) closeBtn.addEventListener("click", () => setOpen(false));
    if (overlay) overlay.addEventListener("click", () => setOpen(false));
    if (clearBtn) clearBtn.addEventListener("click", () => {
      Storefront.cartClear();
      renderCart();
      Storefront.toast(config.name || "تم", "اتمسحت السلة");
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") setOpen(false);
    });
    renderCart();
    return {
      renderCart: renderCart,
      setOpen: setOpen
    };
  }
  document.addEventListener("DOMContentLoaded", () => {
    if (!qs("productsGrid")) return;
    const config = Storefront.getConfig();
    let products = Storefront.loadProducts();
    const formatter = Storefront.moneyFormatter(config);
    const grid = qs("productsGrid");
    const emptyState = qs("emptyState");
    const searchInput = qs("searchInput");
    const categorySelect = qs("categorySelect");
    const sortSelect = qs("sortSelect");
    const themeToggle = qs("themeToggle");
    buildCategoryOptions(categorySelect, products);
    const cartUI = wireCartDrawer(products, config, formatter);
    window.addEventListener("storefront:accountchange", () => cartUI?.renderCart?.());
    function onAddToCart(productId) {
      const p = Storefront.getProductById(products, productId);
      if (!p) return;
      openVariantModal(p, formatter, config, {
        mode: "add",
        onSaved: () => {
          cartUI?.renderCart?.();
          cartUI?.setOpen?.(true);
        }
      });
    }
    function rerender() {
      const list = applyFilters(products, searchInput?.value, categorySelect?.value, sortSelect?.value);
      renderProducts(grid, list, formatter, onAddToCart);
      Storefront.hydrateIcons();
      if (emptyState) emptyState.hidden = list.length !== 0;
    }
    let t = null;
    function scheduleRender() {
      if (t) window.clearTimeout(t);
      t = window.setTimeout(rerender, 80);
    }
    if (searchInput) searchInput.addEventListener("input", scheduleRender);
    if (categorySelect) categorySelect.addEventListener("change", rerender);
    if (sortSelect) sortSelect.addEventListener("change", rerender);
    if (themeToggle) {
      themeToggle.addEventListener("click", () => {
        const current = document.documentElement.getAttribute("data-theme") || "light";
        Storefront.setTheme(current === "dark" ? "light" : "dark");
      });
    }
    window.addEventListener("storefront:change", e => {
      const kind = e.detail?.kind;
      if (kind === "products") {
        products = Storefront.loadProducts();
        buildCategoryOptions(categorySelect, products);
        rerender();
        return;
      }
      if (kind === "wishlist") {
        grid?.querySelectorAll(".card").forEach(card => {
          const btn = card.querySelector(".wishlist-toggle");
          if (btn) btn.classList.toggle("active", isWishlisted(card.dataset.id));
        });
      }
    });
    rerender();
  });
})();