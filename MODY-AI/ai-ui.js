/**
 * ==================================================
 * MOODY AI — UI Renderer (frontend)
 * ==================================================
 * File: MODY-AI/ai-ui.js
 *
 * Responsible ONLY for rendering: chat bubbles, typing
 * indicator, loading state, scrolling, light markdown
 * formatting, and product/outfit cards. No search logic,
 * no fetch calls, no prompt copy — those come in as plain
 * arguments from ai-chat.js.
 *
 * Exposed as window.MoodyAIUI.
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

  function nowLabel() {
    return new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
  }

  function scrollToBottom(body) {
    if (!body) return;
    body.scrollTop = body.scrollHeight;
  }

  // Purely additive entrance animation — defined in ai-chat.css as
  // .ai-anim-in, it does not alter any existing layout/colors/sizing.
  function animateIn(node) {
    if (!node) return node;
    node.classList.add("ai-anim-in");
    return node;
  }

  /*==================================================
    LIGHT MARKDOWN
    Supports **bold**, *italic*, and line breaks only —
    kept intentionally minimal, output is inserted via
    textContent-safe DOM building (no raw HTML injection
    from AI/user text).
  ==================================================*/

  function markdownToFragment(text) {
    const frag = document.createDocumentFragment();
    const raw = String(text || "");
    const lines = raw.split("\n");

    lines.forEach((line, idx) => {
      let rest = line;
      const tokenRe = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
      let lastIndex = 0;
      let match;
      while ((match = tokenRe.exec(rest)) !== null) {
        if (match.index > lastIndex) {
          frag.appendChild(document.createTextNode(rest.slice(lastIndex, match.index)));
        }
        const token = match[0];
        if (token.startsWith("**")) {
          const strong = el("strong");
          strong.textContent = token.slice(2, -2);
          frag.appendChild(strong);
        } else {
          const em = el("em");
          em.textContent = token.slice(1, -1);
          frag.appendChild(em);
        }
        lastIndex = tokenRe.lastIndex;
      }
      if (lastIndex < rest.length) {
        frag.appendChild(document.createTextNode(rest.slice(lastIndex)));
      }
      if (idx < lines.length - 1) frag.appendChild(document.createElement("br"));
    });

    return frag;
  }

  /*==================================================
    MESSAGES
  ==================================================*/

  function addUserMessage(body, text) {
    const msg = el("div", "ai-msg user");
    const bubble = el("div", "ai-bubble");
    bubble.textContent = text;
    const time = el("span", "ai-time");
    time.textContent = nowLabel();
    msg.appendChild(bubble);
    msg.appendChild(time);
    body.appendChild(animateIn(msg));
    scrollToBottom(body);
    return msg;
  }

  function addBotText(body, text) {
    const msg = el("div", "ai-msg bot");
    const bubble = el("div", "ai-bubble");
    bubble.appendChild(markdownToFragment(text));
    const time = el("span", "ai-time");
    time.textContent = nowLabel();
    msg.appendChild(bubble);
    msg.appendChild(time);
    body.appendChild(animateIn(msg));
    scrollToBottom(body);
    return msg;
  }

  function addErrorMessage(body, text) {
    const msg = el("div", "ai-msg bot ai-msg-error");
    const bubble = el("div", "ai-bubble");
    bubble.textContent = text;
    msg.appendChild(bubble);
    body.appendChild(animateIn(msg));
    scrollToBottom(body);
    return msg;
  }

  /*==================================================
    TYPING / LOADING STATE
  ==================================================*/

  function addTyping(body) {
    const msg = el("div", "ai-msg bot");
    msg.id = "aiTyping";
    const typing = el("div", "ai-typing");
    typing.innerHTML = "<span></span><span></span><span></span>";
    msg.appendChild(typing);
    body.appendChild(msg);
    scrollToBottom(body);
    return msg;
  }

  function removeTyping(typingEl) {
    if (typingEl && typingEl.parentNode) typingEl.remove();
  }

  function setSendingState({ input, sendBtn }, isSending) {
    if (sendBtn) sendBtn.disabled = isSending;
    if (input) input.disabled = isSending;
  }

  /*==================================================
    PRODUCT / OUTFIT CARDS
  ==================================================*/

  /**
   * @param {HTMLElement} body
   * @param {object} product
   * @param {Intl.NumberFormat} formatter
   * @param {{
   *   onAdd: (product) => void,
   *   onToggleWishlist?: (product) => void,
   *   onToggleCompare?: (product) => void
   * }} handlers
   */
  function addProductCard(body, product, formatter, handlers) {
    const search = window.MoodyAISearch;
    const actions = window.MoodyActions;
    const { onAdd, onToggleWishlist, onToggleCompare } = handlers || {};

    const msg = el("div", "ai-msg bot");
    const card = el("div", "ai-product-card");

    const goToProduct = () => window.location.assign("product.html?id=" + encodeURIComponent(product.id));

    const img = el("img");
    img.alt = product.name;
    img.loading = "lazy";
    window.Storefront.setImage(img, product.images?.[0]);
    img.addEventListener("click", goToProduct);

    const info = el("div", "ai-product-info");
    const rating = search ? search.ratingFor(product) : { rating: 4.5, count: 20 };
    const hasCompare = product.compareAt != null && product.compareAt > product.price;
    const stockLabel = product.stock != null && product.stock <= 0 ? "نفذت الكمية" : null;
    info.innerHTML =
      "<h4>" +
      product.name +
      "</h4>" +
      '<div class="ai-product-rating"><i>★</i> ' +
      rating.rating.toFixed(1) +
      "<span>(" +
      rating.count +
      " تقييم)</span></div>" +
      '<div class="ai-product-price">' +
      (hasCompare ? '<span class="ai-price-old">' + formatter.format(product.compareAt) + "</span>" : "") +
      '<span class="ai-price-new">' +
      formatter.format(product.price || 0) +
      "</span></div>" +
      (stockLabel ? '<div class="ai-product-stock">' + stockLabel + "</div>" : "");
    info.addEventListener("click", goToProduct);

    const addBtn = el("button", "ai-add-btn");
    addBtn.type = "button";
    addBtn.innerHTML = "<i>🛒</i> أضف للسلة";
    if (product.stock != null && product.stock <= 0) {
      addBtn.disabled = true;
      addBtn.innerHTML = "<i>🛒</i> نفذت الكمية";
    } else {
      addBtn.addEventListener("click", () => onAdd?.(product));
    }

    // Additive action row — View / Wishlist / Compare — styled with the
    // same design tokens as the rest of the widget (see ai-chat.css).
    const actionsRow = el("div", "ai-card-actions");

    const viewBtn = el("button", "ai-icon-action");
    viewBtn.type = "button";
    viewBtn.title = "عرض المنتج";
    viewBtn.innerHTML = "<i>👁</i>";
    viewBtn.addEventListener("click", goToProduct);

    const wishBtn = el("button", "ai-icon-action");
    wishBtn.type = "button";
    wishBtn.title = "إضافة للمفضلة";
    const inWishlist = actions ? actions.isInWishlist(product.id) : false;
    wishBtn.classList.toggle("is-active", inWishlist);
    wishBtn.innerHTML = inWishlist ? "<i>❤️</i>" : "<i>🤍</i>";
    wishBtn.addEventListener("click", () => onToggleWishlist?.(product, wishBtn));

    const compareBtn = el("button", "ai-icon-action");
    compareBtn.type = "button";
    compareBtn.title = "إضافة للمقارنة";
    const inCompare = actions ? actions.isInCompare(product.id) : false;
    compareBtn.classList.toggle("is-active", inCompare);
    compareBtn.innerHTML = "<i>⚖️</i>";
    compareBtn.addEventListener("click", () => onToggleCompare?.(product, compareBtn));

    actionsRow.appendChild(viewBtn);
    actionsRow.appendChild(wishBtn);
    actionsRow.appendChild(compareBtn);

    card.appendChild(img);
    card.appendChild(info);
    card.appendChild(addBtn);
    card.appendChild(actionsRow);
    msg.appendChild(card);
    body.appendChild(animateIn(msg));
    scrollToBottom(body);
    return msg;
  }

  function addOutfitCard(body, products) {
    const msg = el("div", "ai-msg bot");
    const card = el("div", "ai-outfit-card");

    const items = el("div", "ai-outfit-items");
    products.forEach((p) => {
      const item = el("div", "ai-outfit-item");
      const img = el("img");
      img.alt = p.name;
      img.loading = "lazy";
      window.Storefront.setImage(img, p.images?.[0]);
      item.appendChild(img);
      item.addEventListener("click", () => {
        window.location.assign("product.html?id=" + encodeURIComponent(p.id));
      });
      items.appendChild(item);
    });

    const info = el("div", "ai-outfit-info");
    const infoH4 = el("h4");
    infoH4.textContent = "إطلالة مقترحة من MOODY";
    const infoSpan = el("span");
    infoSpan.textContent = products.length + " قطع مختارة بالذكاء الاصطناعي";
    info.appendChild(infoH4);
    info.appendChild(infoSpan);

    const btn = el("button", "ai-outfit-btn");
    btn.type = "button";
    btn.textContent = "عرض الإطلالة كاملة";
    btn.addEventListener("click", () => {
      window.location.assign("product.html?id=" + encodeURIComponent(products[0].id));
    });

    card.appendChild(items);
    card.appendChild(info);
    card.appendChild(btn);
    msg.appendChild(card);
    body.appendChild(animateIn(msg));
    scrollToBottom(body);
    return msg;
  }

  window.MoodyAIUI = {
    qs,
    el,
    nowLabel,
    scrollToBottom,
    animateIn,
    markdownToFragment,
    addUserMessage,
    addBotText,
    addErrorMessage,
    addTyping,
    removeTyping,
    setSendingState,
    addProductCard,
    addOutfitCard
  };
})();
