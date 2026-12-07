(() => {
  function qs(id) {
    return document.getElementById(id);
  }

  function orderId() {
    return "ORD-" + Date.now().toString(36).toUpperCase();
  }

  function buildWhatsAppText(config, order) {
    const lines = [];
    lines.push("طلب جديد: " + order.id);
    lines.push("الاسم: " + (order.customer.name || ""));
    lines.push("الموبايل: " + (order.customer.phone || ""));
    if (order.customer.city) lines.push("المدينة: " + order.customer.city);
    if (order.customer.address) lines.push("العنوان: " + order.customer.address);
    if (order.customer.payment) lines.push("الدفع: " + order.customer.payment);
    if (order.customer.paymentRef) lines.push("رقم العملية: " + order.customer.paymentRef);
    lines.push("");
    lines.push("المنتجات:");
    order.items.forEach((it) => {
      const variantParts = [];
      if (it.color) variantParts.push("اللون: " + it.color);
      if (it.size) variantParts.push("المقاس: " + it.size);
      if (it.sku) variantParts.push("SKU: " + it.sku);
      const variantText = variantParts.length ? " (" + variantParts.join(" | ") + ")" : "";
      lines.push("- " + it.name + variantText + " × " + it.qty + " = " + it.lineTotal);
    });
    lines.push("");
    lines.push("الإجمالي: " + order.totals.subtotal);
    lines.push("الشحن: " + order.totals.shipping);
    lines.push("الإجمالي النهائي: " + order.totals.total);
    if (order.customer.notes) {
      lines.push("");
      lines.push("ملاحظات: " + order.customer.notes);
    }
    if (config?.name) {
      lines.push("");
      lines.push("من متجر: " + config.name);
    }
    return lines.join("\n");
  }

  function buildWhatsAppHref(config, text) {
    const digits = String(config?.whatsappPhone || "").replace(/\D/g, "");
    const phone = digits.startsWith("01") ? "2" + digits : digits.replace(/^00/, "");
    if (phone) return "https://wa.me/" + encodeURIComponent(phone) + "?text=" + encodeURIComponent(text);

    const raw = String(config?.whatsappLink || "").trim();
    if (!raw) return "";
    try {
      if (!/^https?:\/\//i.test(raw)) return "";
      const url = new URL(raw, window.location.href);
      if (url.protocol !== "https:" && url.protocol !== "http:") return "";
      url.searchParams.set("text", text);
      return url.toString();
    } catch {
      return "";
    }
  }

  function renderSummary(products, cart, formatter, config, appliedCoupon) {
    const orderItems = qs("orderItems");
    const subtotalEl = qs("subtotalEl");
    const shippingEl = qs("shippingEl");
    const totalEl = qs("totalEl");
    const emptyPanel = qs("emptyCartPanel");
    const discountRow = qs("discountRow");
    const discountEl = qs("discountEl");

    const lines = (cart?.items || [])
      .map((it) => {
        const product = Storefront.getProductById(products, it.id);
        if (!product) return null;
        const qty = Storefront.clampInt(it.qty ?? 1, 1, 99);
        const price = Math.max(0, Number(product.price || 0));
        return {
          product,
          qty,
          lineTotal: price * qty,
          unitPrice: price,
          color: it.color || null,
          size: it.size || null,
          sku: it.sku || product.sku || null,
          coverImage: it.coverImage || product.images?.[0] || null
        };
      })
      .filter(Boolean);

    const subtotal = lines.reduce((sum, it) => sum + it.lineTotal, 0);
    const isEmpty = lines.length === 0;
    const shipping = isEmpty ? 0 : Storefront.shippingFee(config, subtotal);

    let discount = 0;
    let couponCode = null;
    if (appliedCoupon?.code && !isEmpty) {
      const check = Storefront.couponValidate(appliedCoupon.code, subtotal);
      if (check.ok) {
        discount = check.discount;
        couponCode = check.coupon.code;
      }
    }

    const total = Math.max(0, subtotal + shipping - discount);

    if (subtotalEl) subtotalEl.textContent = formatter.format(subtotal);
    if (shippingEl) shippingEl.textContent = formatter.format(shipping);
    if (totalEl) totalEl.textContent = formatter.format(total);
    if (discountRow) discountRow.hidden = discount <= 0;
    if (discountEl) discountEl.textContent = "-" + formatter.format(discount);

    if (orderItems) {
      orderItems.innerHTML = "";
      lines.forEach((it) => {
        const row = document.createElement("div");
        row.className = "summary-item summary-line";

        const media = document.createElement("div");
        media.className = "summary-line-media";
        const img = document.createElement("img");
        img.alt = it.product.name;
        img.loading = "lazy";
        Storefront.setImage(img, it.coverImage);
        media.appendChild(img);
        row.appendChild(media);

        const body = document.createElement("div");
        body.className = "summary-line-body";

        const title = document.createElement("span");
        title.className = "summary-line-title";
        title.textContent = it.product.name;
        body.appendChild(title);

        if (it.product.category) {
          const cat = document.createElement("span");
          cat.className = "summary-line-category";
          cat.textContent = it.product.category;
          body.appendChild(cat);
        }

        const meta = document.createElement("div");
        meta.className = "summary-line-meta";
        if (it.color) {
          const colorMeta = document.createElement("span");
          colorMeta.innerHTML = "<em>اللون</em>" + it.color;
          meta.appendChild(colorMeta);
        }
        if (it.size) {
          const sizeMeta = document.createElement("span");
          sizeMeta.innerHTML = "<em>المقاس</em>" + it.size;
          meta.appendChild(sizeMeta);
        }
        if (it.sku) {
          const skuMeta = document.createElement("span");
          skuMeta.innerHTML = "<em>SKU</em>" + it.sku;
          meta.appendChild(skuMeta);
        }
        const qtyMeta = document.createElement("span");
        qtyMeta.innerHTML = "<em>الكمية</em>" + it.qty;
        meta.appendChild(qtyMeta);
        body.appendChild(meta);

        row.appendChild(body);

        const right = document.createElement("strong");
        right.className = "summary-line-price";
        right.textContent = formatter.format(it.lineTotal);
        row.appendChild(right);

        orderItems.appendChild(row);
      });
    }

    if (emptyPanel) emptyPanel.hidden = !isEmpty;

    return { subtotal, shipping, discount, couponCode, total, isEmpty };
  }

  const PAYMENT_LABELS = {
    cod: "الدفع عند الاستلام",
    instapay: "Instapay",
    vodafone: "Vodafone Cash"
  };

  function selectedPayment() {
    const checked = document.querySelector('input[name="paymentMethod"]:checked');
    return checked?.value || "cod";
  }

  function paymentCopy(method, config) {
    const phone = String(config?.whatsappPhone || "").trim() || "01096817968";
    if (method === "instapay") {
      return {
        title: "Instapay",
        text: "حوّل إجمالي الطلب على رقم المتجر " + phone + "، وبعدها اكتب رقم العملية أو آخر 4 أرقام في خانة التحويل."
      };
    }
    if (method === "vodafone") {
      return {
        title: "Vodafone Cash",
        text: "حوّل إجمالي الطلب على Vodafone Cash رقم " + phone + "، وبعدها اكتب رقم العملية لو متاح."
      };
    }
    return {
      title: "الدفع عند الاستلام",
      text: "مش محتاج تحويل دلوقتي. هتدفع إجمالي الطلب وقت الاستلام."
    };
  }

  document.addEventListener("DOMContentLoaded", () => {
    const config = Storefront.getConfig();
    const products = Storefront.loadProducts();
    const formatter = Storefront.moneyFormatter(config);

    const themeToggle = qs("themeToggle");
    if (themeToggle) {
      themeToggle.addEventListener("click", () => {
        const current = document.documentElement.getAttribute("data-theme") || "light";
        Storefront.setTheme(current === "dark" ? "light" : "dark");
      });
    }

    
  
    const afterOrder = qs("afterOrder");

    // FIX: this variable was used everywhere below (form.addEventListener,
    // form.querySelectorAll...) but was never declared — that threw
    // "ReferenceError: form is not defined" and silently broke the entire
    // checkout flow (submit button never got wired).
    // ⚠️ Confirm "checkoutForm" matches the actual <form id="..."> in checkout.html.
    const form = qs("checkoutForm");

    const nameInput = qs("nameInput");
    const phoneInput = qs("phoneInput");
    const cityInput = qs("cityInput");
    const addressInput = qs("addressInput");
    const notesInput = qs("notesInput");
    const paymentSelect = qs("paymentSelect");
    const paymentRefInput = qs("paymentRefInput");
    const paymentDetails = qs("paymentDetails");
    const paymentNote = qs("paymentNote");
    const couponInput = qs("couponInput");
    const couponApplyBtn = qs("couponApply");

    let appliedCoupon = null; // { code }
    let cart = Storefront.cartLoad();
    let totals = renderSummary(products, cart, formatter, config, appliedCoupon);

    function applyCoupon() {
      const code = String(couponInput?.value || "").trim();
      if (!code) return;

      const check = Storefront.couponValidate(code, totals.subtotal);
      if (!check.ok) {
        const messages = {
          NOT_FOUND: "الكوبون غير موجود",
          INACTIVE: "الكوبون غير مفعل حاليًا",
          EXPIRED: "الكوبون منتهي الصلاحية",
          NOT_STARTED: "الكوبون لسه ما بدأش",
          LIMIT_REACHED: "الكوبون وصل لحد الاستخدام المسموح",
          MIN_ORDER: "الطلب لازم يكون أكبر من الحد الأدنى لاستخدام الكوبون"
        };
        Storefront.toast("الكوبون", messages[check.reason] || "الكوبون غير صالح");
        appliedCoupon = null;
        totals = renderSummary(products, cart, formatter, config, appliedCoupon);
        return;
      }

      appliedCoupon = { code: check.coupon.code };
      Storefront.toast("تم تطبيق الكوبون", check.coupon.code);
      totals = renderSummary(products, cart, formatter, config, appliedCoupon);
    }

    couponApplyBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      applyCoupon();
    });
    couponInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        applyCoupon();
      }
    });

    const account = Storefront.getAccount();
    if (account) {
      if (nameInput) nameInput.value = account.name;
      if (phoneInput) phoneInput.value = account.phone;
    }

    function disableForm(disabled) {
      if (!form) return;
      form.querySelectorAll("input, textarea, select, button").forEach((el) => {
        el.disabled = disabled;
      });
    }

    if (totals.isEmpty) disableForm(true);

    function syncPaymentUI() {
      const method = selectedPayment();
      const copy = paymentCopy(method, config);
      if (paymentSelect) paymentSelect.value = method;
      if (paymentDetails) paymentDetails.hidden = false;
      if (paymentNote) {
        paymentNote.innerHTML = "";
        const title = document.createElement("strong");
        title.textContent = copy.title;
        const text = document.createElement("span");
        text.textContent = copy.text;
        paymentNote.appendChild(title);
        paymentNote.appendChild(text);
      }
    }

    // Admin (Settings page) can disable individual payment methods; respect that here.
    function applyPaymentMethodAvailability() {
      const freshConfig = Storefront.getConfig();
      const payment = freshConfig.payment || {};
      let firstEnabled = null;

      document.querySelectorAll('input[name="paymentMethod"]').forEach((input) => {
        const enabled = payment[input.value] !== false;
        const card = input.closest(".payment-card");
        if (card) card.hidden = !enabled;
        if (paymentSelect) {
          const opt = paymentSelect.querySelector('option[value="' + input.value + '"]');
          if (opt) opt.hidden = !enabled;
        }
        if (enabled && !firstEnabled) firstEnabled = input;
      });

      const current = document.querySelector('input[name="paymentMethod"]:checked');
      if (current && payment[current.value] === false && firstEnabled) {
        firstEnabled.checked = true;
      }
      syncPaymentUI();
    }

    document.querySelectorAll('input[name="paymentMethod"]').forEach((input) => {
      input.addEventListener("change", syncPaymentUI);
    });
    paymentSelect?.addEventListener("change", () => {
      const radio = document.querySelector('input[name="paymentMethod"][value="' + paymentSelect.value + '"]');
      if (radio) radio.checked = true;
      syncPaymentUI();
    });
    applyPaymentMethodAvailability();

    window.addEventListener("storefront:change", (e) => {
      if (e.detail?.kind === "config") applyPaymentMethodAvailability();
    });

    if (!form) return;
    form.addEventListener("submit", (e) => {
      e.preventDefault();

      const name = String(nameInput?.value || "").trim();
      const phone = Storefront.normalizePhone(phoneInput?.value || "");
      const city = String(cityInput?.value || "").trim();
      const address = String(addressInput?.value || "").trim();
      const notes = String(notesInput?.value || "").trim();
      const paymentMethod = selectedPayment();
      const payment = PAYMENT_LABELS[paymentMethod] || String(paymentSelect?.selectedOptions?.[0]?.textContent || "").trim();
      const paymentRef = String(paymentRefInput?.value || "").trim();

      if (!name || !phone || !address) {
        Storefront.toast("بيانات ناقصة", "الاسم + الموبايل + العنوان مطلوبين");
        return;
      }
      if (!Storefront.isPhone(phone)) {
        Storefront.toast("رقم الموبايل غير صحيح", "اكتب رقم كامل");
        return;
      }

      Storefront.setAccount(name, phone);

      cart = Storefront.cartLoad();
      totals = renderSummary(products, cart, formatter, config, appliedCoupon);
      if (totals.isEmpty) {
        Storefront.toast("السلة فاضية", "ارجع للمتجر واضف منتجات");
        disableForm(true);
        return;
      }
const placeBtn = qs("placeOrderBtn");

placeBtn.disabled = true;

placeBtn.innerHTML = `
<span class="spinner"></span>
جاري تأكيد الطلب...
`;

      const id = orderId();
      const items = cart.items
        .map((it) => {
          const p = Storefront.getProductById(products, it.id);
          if (!p) return null;
          const qty = Storefront.clampInt(it.qty ?? 1, 1, 99);
          const price = Math.max(0, Number(p.price || 0));
          return {
            id: p.id,
            name: p.name,
            qty,
            unitPrice: formatter.format(price),
            unitPriceValue: price,
            lineTotal: formatter.format(price * qty),
            lineTotalValue: price * qty,
            color: it.color || null,
            size: it.size || null,
            sku: it.sku || p.sku || null,
            coverImage: it.coverImage || p.images?.[0] || null
          };
        })
        .filter(Boolean);

      const order = {
        id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: "pending",
        customer: { name, phone, city, address, notes, payment, paymentMethod, paymentRef },
        items,
        totals: {
          subtotal: formatter.format(totals.subtotal),
          subtotalValue: totals.subtotal,
          discount: formatter.format(totals.discount || 0),
          discountValue: totals.discount || 0,
          couponCode: totals.couponCode || null,
          shipping: formatter.format(totals.shipping),
          shippingValue: totals.shipping,
          total: formatter.format(totals.total),
          totalValue: totals.total,
          currency: config.currency || "EGP"
        },
        history: [{ status: "pending", note: "تم استلام الطلب", at: new Date().toISOString() }]
      };

      Storefront.orderUpsert(order);
      if (order.totals.couponCode) Storefront.couponRedeem(order.totals.couponCode);
      Storefront.cartClear();
      Storefront.toast("تم تأكيد الطلب", order.id);

      if (placeBtn) {
        placeBtn.textContent = "تم";
        placeBtn.disabled = true;
      }

      if (afterOrder) {
        afterOrder.hidden = false;
        afterOrder.innerHTML = "";

        const box = document.createElement("div");
        box.className = "empty-state";

        const t = document.createElement("p");
        t.className = "empty-title";
        t.textContent = "تم استلام طلبك.";

        const s = document.createElement("p");
        s.className = "empty-subtitle";
        s.textContent = "رقم الطلب: " + order.id;

        const actions = document.createElement("div");
        actions.className = "drawer-actions";
        actions.style.marginTop = "12px";
        actions.style.gridTemplateColumns = "1fr";

        const track = document.createElement("a");
        track.className = "btn btn-primary btn-wide";
        track.href = "track.html?id=" + encodeURIComponent(order.id);
        track.textContent = "متابعة الطلب";

        const back = document.createElement("a");
        back.className = "btn btn-ghost btn-wide";
        back.href = "index.html";
        back.textContent = "الرجوع للمتجر";
        actions.appendChild(track);
        actions.appendChild(back);

        const msg = buildWhatsAppText(config, order);
        const waHref = buildWhatsAppHref(config, msg);
        if (waHref) {
          const link = document.createElement("a");
          link.className = "btn btn-primary btn-wide";
          link.href = waHref;
          link.target = "_blank";
          link.rel = "noopener";
          link.textContent = "إرسال الطلب على واتساب";
          actions.prepend(link);
          const opened = window.open(waHref, "_blank", "noopener");
          if (!opened) Storefront.toast("افتح واتساب", "اضغط زر إرسال الطلب");
        }

        box.appendChild(t);
        box.appendChild(s);
        box.appendChild(actions);
        afterOrder.appendChild(box);
      }

      appliedCoupon = null;
      if (couponInput) couponInput.value = "";
      cart = Storefront.cartLoad();
      renderSummary(products, cart, formatter, config, appliedCoupon);
      disableForm(true);
      window.setTimeout(() => {
        window.location.href = "track.html?id=" + encodeURIComponent(order.id);
      }, 900);
    });

    window.addEventListener("storefront:accountchange", () => {
      const nextAccount = Storefront.getAccount();
      if (nextAccount) {
        if (nameInput) nameInput.value = nextAccount.name;
        if (phoneInput) phoneInput.value = nextAccount.phone;
      }
      cart = Storefront.cartLoad();
      totals = renderSummary(products, cart, formatter, config, appliedCoupon);
      disableForm(totals.isEmpty);
    });
  });
})();