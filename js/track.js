(() => {
  /* =========================
     Small DOM/format helpers
     ========================= */

  function qs(id) {
    return document.getElementById(id);
  }

  function show(el) {
    if (el) el.classList.remove("hidden");
  }

  function hide(el) {
    if (el) el.classList.add("hidden");
  }

  function fmtDate(value) {
    if (!value) return "--";
    try {
      return new Intl.DateTimeFormat("ar-EG", {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(new Date(value));
    } catch {
      return String(value);
    }
  }

  function getParam(name) {
    return new URL(window.location.href).searchParams.get(name);
  }

  /* =========================
     Order lookup 
     ========================= */

  // Orders live in the same storage checkout.js writes to (Storefront.ordersLoad()).
  // We only change HOW they're searched here — never how/where they're saved.
  function findOrdersByPhone(rawPhone) {
    const key = Storefront.phoneDigits(rawPhone);
    if (!key) return [];

    return Storefront.ordersLoad()
      .filter((order) => {
        const orderPhone = order.customer?.phone ?? order.phone ?? "";
        return Storefront.phoneDigits(orderPhone) === key;
      })
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }

  /* ========================
     Orders list
     ========================= */

  function renderOrdersList(orders, host, onView) {
    if (!host) return;
    host.innerHTML = "";

    if (!orders.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.innerHTML =
        '<p class="empty-title">No orders were found for this phone number.</p>' +
        '<p class="empty-subtitle">تأكد من كتابة رقم الهاتف المستخدم عند تنفيذ الطلب.</p>';
      host.appendChild(empty);
      show(host);
      return;
    }

    const heading = document.createElement("h2");
    heading.className = "track-orders-list-title";
    heading.textContent = `الطلبات الموجودة (${orders.length})`;
    host.appendChild(heading);

    orders.forEach((order) => {
      const card = document.createElement("article");
      card.className = "track-card order-summary-card";

      const info = document.createElement("div");
      info.className = "info-list";
      info.innerHTML =
        "<div><span>رقم الطلب</span><strong>" + order.id + "</strong></div>" +
        "<div><span>التاريخ</span><strong>" + fmtDate(order.createdAt) + "</strong></div>" +
        "<div><span>الحالة</span><strong>" + Storefront.orderStatusLabel(order.status) + "</strong></div>" +
        "<div><span>الإجمالي</span><strong>" + (order.totals?.total ?? "--") + "</strong></div>";

      const actions = document.createElement("div");
      actions.className = "track-actions";
      const viewBtn = document.createElement("button");
      viewBtn.type = "button";
      viewBtn.className = "btn btn-primary";
      viewBtn.textContent = "View Details";
      viewBtn.addEventListener("click", () => onView(order));
      actions.appendChild(viewBtn);

      card.appendChild(info);
      card.appendChild(actions);
      host.appendChild(card);
    });

    show(host);
  }

  /* =========================
     Order detail
     ========================= */

  const TIMELINE_STEPS = ["pending", "approved", "shipped", "delivered"];

  function applyTimeline(status, timelineEl, progressFillEl) {
    if (!timelineEl) return;
    const items = timelineEl.querySelectorAll(".timeline-item");

    if (status === "cancelled" || status === "rejected") {
      items.forEach((item) => item.classList.remove("done", "active"));
      if (progressFillEl) progressFillEl.style.width = "0%";
      return;
    }

    let stepIndex = TIMELINE_STEPS.indexOf(status);
    if (stepIndex === -1) stepIndex = 0; // unknown/pending -> just received
    // "approved" shares the same visual step as "pending" (still preparing).
    if (status === "approved") stepIndex = 1;

    items.forEach((item, idx) => {
      item.classList.remove("done", "active");
      if (idx < stepIndex) item.classList.add("done");
      else if (idx === stepIndex) item.classList.add("active");
    });

    if (progressFillEl) {
      const pct = (stepIndex / (items.length - 1)) * 100;
      progressFillEl.style.width = Math.max(0, Math.min(100, pct)) + "%";
    }
  }

  function renderOrderDetail(order, refs) {
    if (!order) return;

    if (refs.orderNumber) refs.orderNumber.textContent = order.id;
    if (refs.orderStatus) refs.orderStatus.textContent = Storefront.orderStatusLabel(order.status);
    if (refs.orderDate) refs.orderDate.textContent = fmtDate(order.createdAt);
    if (refs.paymentMethod) {
      refs.paymentMethod.textContent = order.customer?.payment || order.customer?.paymentMethod || "--";
    }
    if (refs.orderTotal) refs.orderTotal.textContent = order.totals?.total ?? "0";

    applyTimeline(order.status, refs.timeline, refs.progressFill);

    if (refs.orderItems) {
      refs.orderItems.innerHTML = "";
      (order.items || []).forEach((it) => {
        const row = document.createElement("div");
        row.className = "order-item-row";
        row.innerHTML =
          "<span>" + it.name + " × " + it.qty + "</span><strong>" + it.lineTotal + "</strong>";
        refs.orderItems.appendChild(row);
      });
    }

    if (refs.customerName) refs.customerName.textContent = order.customer?.name || "--";
    if (refs.customerPhone) refs.customerPhone.textContent = order.customer?.phone || "--";
    if (refs.customerCity) refs.customerCity.textContent = order.customer?.city || "--";
    if (refs.customerAddress) refs.customerAddress.textContent = order.customer?.address || "--";
  }

  /* =========================
     Wiring
     ========================= */

  document.addEventListener("DOMContentLoaded", () => {
    const themeToggle = qs("themeToggle");
    if (themeToggle) {
      themeToggle.addEventListener("click", () => {
        const current = document.documentElement.getAttribute("data-theme") || "light";
        Storefront.setTheme(current === "dark" ? "light" : "dark");
      });
    }

    const form = qs("trackForm");
    const phoneInput = qs("trackKeyword");
    const ordersListHost = qs("trackOrdersList");
    const resultHost = qs("trackResult");
    const backBtn = qs("backToOrdersList");

    const detailRefs = {
      orderNumber: qs("orderNumber"),
      orderStatus: qs("orderStatus"),
      orderDate: qs("orderDate"),
      paymentMethod: qs("paymentMethod"),
      orderTotal: qs("orderTotal"),
      progressFill: qs("progressFill"),
      timeline: document.querySelector("#trackResult .timeline"),
      orderItems: qs("orderItems"),
      customerName: qs("customerName"),
      customerPhone: qs("customerPhone"),
      customerCity: qs("customerCity"),
      customerAddress: qs("customerAddress")
    };

    function showDetail(order) {
      renderOrderDetail(order, detailRefs);
      hide(ordersListHost);
      show(resultHost);
      resultHost?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function runSearch(rawPhone) {
      hide(resultHost);
      const orders = findOrdersByPhone(rawPhone);
      renderOrdersList(orders, ordersListHost, showDetail);

      // Only auto-open the detail view when there's exactly one match.
      if (orders.length === 1) {
        showDetail(orders[0]);
      }
    }

    backBtn?.addEventListener("click", () => {
      hide(resultHost);
      show(ordersListHost);
    });

    form?.addEventListener("submit", (e) => {
      e.preventDefault();
      runSearch(phoneInput?.value || "");
    });

    // Optional deep-link support: /track.html?phone=010...
    const phoneParam = getParam("phone");
    if (phoneParam) {
      if (phoneInput) phoneInput.value = phoneParam;
      runSearch(phoneParam);
    }
  });
})();