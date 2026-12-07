/**
 * ==================================================
 * MOODY STORE — ADMIN ORDERS (live)
 * ==================================================
 * Reads/writes orders only through Storefront (js/store-core.js).
 * No private localStorage key. Every write (status change, delete)
 * dispatches storefront:change so this page AND the dashboard
 * re-render immediately, no reload.
 *
 * Scope note: the order-details drawer / invoice template already
 * in this page are left as-is (opening/closing still works) — this
 * file wires the table, stats, filters, status changes and delete,
 * which is where the real data was missing.
 * ==================================================
 */

(() => {
  function qs(id) {
    return document.getElementById(id);
  }

  /*==================================================
    MONEY (same fallback parser as dashboard.js, kept
    local so this file has no load-order dependency on it)
  ==================================================*/

  function parseMoneyFallback(str) {
    if (typeof str !== "string" || !str) return 0;
    const arabicDigits = "٠١٢٣٤٥٦٧٨٩";
    let s = str.replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)));
    s = s.replace(/[^\d.,-]/g, "");
    if (s.includes(",") && s.includes(".")) {
      s = s.replace(/,/g, "");
    } else if (s.includes(",") && !s.includes(".")) {
      const parts = s.split(",");
      s = parts[parts.length - 1].length === 2 ? s.replace(",", ".") : s.replace(/,/g, "");
    }
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : 0;
  }

  function orderTotalValue(order) {
    const v = order?.totals?.totalValue;
    if (typeof v === "number" && Number.isFinite(v)) return v;
    return parseMoneyFallback(order?.totals?.total);
  }

  const PAYMENT_META = {
    cod: { label: "Cash", cls: "cash" },
    instapay: { label: "InstaPay", cls: "instapay" },
    vodafone: { label: "Vodafone Cash", cls: "vodafone" }
  };

  function paymentMeta(order) {
    const method = order?.customer?.paymentMethod || "cod";
    return PAYMENT_META[method] || { label: order?.customer?.payment || method, cls: method };
  }

  function initials(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
  }

  function fmtDate(iso) {
    try {
      return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" }).format(new Date(iso));
    } catch {
      return "-";
    }
  }

  /*==================================================
    STATE
  ==================================================*/

  const state = { search: "", status: "", payment: "" };

  /*==================================================
    OVERVIEW
  ==================================================*/

  function renderOverview(orders) {
    const active = orders.filter((o) => !o.archived);
    const total = active.length;
    const pending = active.filter((o) => o.status === "pending").length;
    const shipping = active.filter((o) => o.status === "shipped").length;
    const delivered = active.filter((o) => o.status === "delivered").length;

    const totalEl = qs("statTotalOrders");
    if (totalEl) totalEl.textContent = String(total);
    const pendingEl = qs("statPendingOrders");
    if (pendingEl) pendingEl.textContent = String(pending);
    const shippingEl = qs("statShippingOrders");
    if (shippingEl) shippingEl.textContent = String(shipping);
    const deliveredEl = qs("statDeliveredOrders");
    if (deliveredEl) deliveredEl.textContent = String(delivered);
  }

  /*==================================================
    FILTER + SORT
  ==================================================*/

  function applyFilters(orders) {
    const q = state.search.trim().toLowerCase();
    let list = orders.filter((o) => !o.archived);

    if (q) {
      list = list.filter((o) => {
        const hay = (o.id + " " + (o.customer?.name || "") + " " + (o.customer?.phone || "")).toLowerCase();
        return hay.includes(q);
      });
    }

    if (state.status) list = list.filter((o) => o.status === state.status);
    if (state.payment) list = list.filter((o) => (o.customer?.paymentMethod || "cod") === state.payment);

    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  /*==================================================
    RENDER ROWS
  ==================================================*/

  const STATUS_OPTIONS = ["pending", "approved", "rejected", "shipped", "delivered", "cancelled"];

  function renderRows(orders, formatter) {
    const host = qs("ordersTableBody");
    const empty = qs("ordersEmptyState");
    if (!host) return;
    host.innerHTML = "";

    if (empty) empty.hidden = orders.length !== 0;
    if (!orders.length) return;

    orders.forEach((order) => {
      const tr = document.createElement("tr");
      tr.dataset.orderId = order.id;

      const pay = paymentMeta(order);
      const itemCount = order.items?.length || 0;

      const tdCheck = document.createElement("td");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "row-select";
      tdCheck.appendChild(checkbox);

      const tdOrder = document.createElement("td");
      tdOrder.innerHTML = '<div class="order-cell"><strong>#' + order.id + "</strong><small>" + fmtDate(order.createdAt) + "</small></div>";

      const tdCustomer = document.createElement("td");
      tdCustomer.innerHTML =
        '<div class="customer-cell"><div class="customer-avatar">' +
        initials(order.customer?.name) +
        "</div><div><strong>" +
        (order.customer?.name || "-") +
        "</strong><small>" +
        (order.customer?.phone || "-") +
        "</small></div></div>";

      const tdItems = document.createElement("td");
      tdItems.textContent = itemCount + (itemCount === 1 ? " Product" : " Products");

      const tdPayment = document.createElement("td");
      tdPayment.innerHTML = '<span class="payment-tag ' + pay.cls + '">' + pay.label + "</span>";

      const tdTotal = document.createElement("td");
      tdTotal.innerHTML = "<strong>" + formatter.format(orderTotalValue(order)) + "</strong>";

      const tdStatus = document.createElement("td");
      const select = document.createElement("select");
      select.className = "status-tag status-select status-" + order.status;
      STATUS_OPTIONS.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s;
        opt.textContent = s.charAt(0).toUpperCase() + s.slice(1);
        opt.selected = s === order.status;
        select.appendChild(opt);
      });
      select.addEventListener("change", () => {
        Storefront.orderSetStatus(order.id, select.value, "Updated from admin");
      });
      tdStatus.appendChild(select);

      const tdDate = document.createElement("td");
      tdDate.textContent = fmtDate(order.createdAt);

      const tdActions = document.createElement("td");
      tdActions.innerHTML =
        '<div class="table-actions">' +
        '<button class="icon-btn open-order" type="button" title="View"><i class="fa-solid fa-eye"></i></button>' +
        '<button class="icon-btn order-delete-btn" type="button" title="Delete"><i class="fa-solid fa-trash"></i></button>' +
        "</div>";

      [tdCheck, tdOrder, tdCustomer, tdItems, tdPayment, tdTotal, tdStatus, tdDate, tdActions].forEach((td) =>
        tr.appendChild(td)
      );

      host.appendChild(tr);
    });
  }

  /*==================================================
    RENDER ALL
  ==================================================*/

  function renderOrders() {
    if (!window.Storefront) return;
    const config = Storefront.getConfig();
    const formatter = Storefront.moneyFormatter(config);
    const all = Storefront.ordersLoad();

    renderOverview(all);
    renderRows(applyFilters(all), formatter);
  }

  window.renderOrders = renderOrders;

  /*==================================================
    WIRING
  ==================================================*/

  function init() {
    renderOrders();

    let debounceTimer = null;
    qs("orderSearchInput")?.addEventListener("input", (e) => {
      state.search = e.target.value;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(renderOrders, 120);
    });

    qs("orderStatusFilter")?.addEventListener("change", (e) => {
      state.status = e.target.value;
      renderOrders();
    });

    qs("orderPaymentFilter")?.addEventListener("change", (e) => {
      state.payment = e.target.value;
      renderOrders();
    });

    qs("refreshOrders")?.addEventListener("click", renderOrders);

    // Delegated: rows are re-created on every render, so listeners live on the table body.
    qs("ordersTableBody")?.addEventListener("click", (e) => {
      const deleteBtn = e.target.closest(".order-delete-btn");
      if (deleteBtn) {
        const tr = deleteBtn.closest("tr");
        const id = tr?.dataset.orderId;
        if (id && window.confirm("Delete order #" + id + "?")) {
          Storefront.orderDelete(id);
        }
        return;
      }

      const openBtn = e.target.closest(".open-order");
      if (openBtn) {
        document.getElementById("orderDrawer")?.classList.add("active");
      }
    });

    window.addEventListener("storefront:change", renderOrders);
  }

  document.addEventListener("DOMContentLoaded", init);
})();