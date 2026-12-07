/**
 * ==================================================
 * MOODY STORE — ADMIN CUSTOMERS
 * ==================================================
 */
(() => {
  function qs(id) {
    return document.getElementById(id);
  }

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

  function initials(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
  }

  function fmtDate(iso) {
    try {
      return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso));
    } catch {
      return "-";
    }
  }

  const state = { search: "", filter: "", sort: "newest" };

  /*==================================================
    ENRICH: join customers with their real order history
  ==================================================*/

  function enrichCustomers(customers, orders) {
    return customers.map((c) => {
      const digits = Storefront.phoneDigits ? Storefront.phoneDigits(c.phone) : c.phone;
      const own = orders.filter((o) => (Storefront.phoneDigits ? Storefront.phoneDigits(o.customer?.phone) : o.customer?.phone) === digits);
      const activeOwn = own.filter((o) => o.status !== "cancelled");
      const totalSpent = activeOwn.reduce((sum, o) => sum + orderTotalValue(o), 0);
      const lastOrderAt = own.reduce((latest, o) => {
        const t = new Date(o.createdAt).getTime();
        return t > latest ? t : latest;
      }, 0);
      return { ...c, ordersCount: own.length, totalSpent, lastOrderAt };
    });
  }

  /*==================================================
    OVERVIEW
  ==================================================*/

  function renderOverview(customers) {
    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

    const total = customers.length;
    const fresh = customers.filter((c) => new Date(c.savedAt).getTime() >= thirtyDaysAgo).length;
    const vip = customers.filter((c) => c.vip).length;
    const blocked = customers.filter((c) => c.blocked).length;

    const set = (id, v) => { const el = qs(id); if (el) el.textContent = String(v); };
    set("statTotalCustomers", total);
    set("statNewCustomers", fresh);
    set("statVipCustomers", vip);
    set("statBlockedCustomers", blocked);
  }

  /*==================================================
    FILTER + SORT
  ==================================================*/

  function applyFilters(customers) {
    const q = state.search.trim().toLowerCase();
    let list = customers.slice();

    if (q) {
      list = list.filter((c) => {
        const hay = (c.name + " " + c.phone + " " + (c.email || "")).toLowerCase();
        return hay.includes(q);
      });
    }

    if (state.filter === "vip") list = list.filter((c) => c.vip);
    else if (state.filter === "blocked") list = list.filter((c) => c.blocked);
    else if (state.filter === "active") list = list.filter((c) => !c.blocked);

    switch (state.sort) {
      case "oldest":
        list.sort((a, b) => new Date(a.savedAt) - new Date(b.savedAt));
        break;
      case "mostOrders":
        list.sort((a, b) => b.ordersCount - a.ordersCount);
        break;
      case "highestSpending":
        list.sort((a, b) => b.totalSpent - a.totalSpent);
        break;
      default:
        list.sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
    }

    return list;
  }

  /*==================================================
    ROWS
  ==================================================*/

  function renderRows(customers, formatter) {
    const host = qs("customersTableBody");
    const empty = qs("customersEmptyState");
    if (!host) return;
    host.innerHTML = "";

    if (empty) empty.hidden = customers.length !== 0;
    const footer = qs("customersFooterCount");
    if (footer) footer.innerHTML = "Showing <strong>" + customers.length + "</strong> of <strong>" + customers.length + "</strong> Customers";

    customers.forEach((c) => {
      const tr = document.createElement("tr");
      tr.dataset.phone = c.phone;

      const tdCheck = document.createElement("td");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      tdCheck.appendChild(checkbox);

      const tdCustomer = document.createElement("td");
      tdCustomer.innerHTML =
        '<div class="customer-cell"><div class="customer-avatar" style="display:flex;align-items:center;justify-content:center;font-weight:700;">' +
        initials(c.name) +
        "</div><div><strong>" +
        (c.name || "-") +
        "</strong><small>" +
        c.phone +
        "</small></div></div>";

      const tdPhone = document.createElement("td");
      tdPhone.textContent = c.phone;

      const tdEmail = document.createElement("td");
      tdEmail.textContent = c.email || "-";

      const tdOrders = document.createElement("td");
      tdOrders.textContent = c.ordersCount + (c.ordersCount === 1 ? " Order" : " Orders");

      const tdSpent = document.createElement("td");
      tdSpent.innerHTML = "<strong>" + formatter.format(c.totalSpent) + "</strong>";

      const tdStatus = document.createElement("td");
      const statusLabel = c.blocked ? "Blocked" : c.vip ? "VIP" : "Active";
      const statusClass = c.blocked ? "cancelled" : c.vip ? "confirmed" : "shipping";
      tdStatus.innerHTML = '<span class="status-tag ' + statusClass + '">' + statusLabel + "</span>";

      const tdJoined = document.createElement("td");
      tdJoined.textContent = fmtDate(c.savedAt);

      const tdActions = document.createElement("td");
      tdActions.innerHTML =
        '<div class="table-actions">' +
        '<button class="icon-btn open-customer" type="button" title="View"><i class="fa-solid fa-eye"></i></button>' +
        '<button class="icon-btn customer-edit-btn" type="button" title="Edit"><i class="fa-solid fa-pen"></i></button>' +
        '<button class="icon-btn customer-block-btn" type="button" title="' +
        (c.blocked ? "Unblock" : "Block") +
        '"><i class="fa-solid fa-user-slash"></i></button>' +
        '<button class="icon-btn customer-delete-btn" type="button" title="Delete"><i class="fa-solid fa-trash"></i></button>' +
        "</div>";

      [tdCheck, tdCustomer, tdPhone, tdEmail, tdOrders, tdSpent, tdStatus, tdJoined, tdActions].forEach((td) => tr.appendChild(td));
      host.appendChild(tr);
    });
  }

  /*==================================================
    RENDER ALL
  ==================================================*/

  function renderCustomers() {
    if (!window.Storefront) return;
    const config = Storefront.getConfig();
    const formatter = Storefront.moneyFormatter(config);
    const customers = enrichCustomers(Storefront.customersLoad(), Storefront.ordersLoad());

    renderOverview(customers);
    renderRows(applyFilters(customers), formatter);
  }

  window.renderCustomers = renderCustomers;

  /*==================================================
    ADD / EDIT (prompt-based — no modal exists in this page)
  ==================================================*/

  function promptCustomer(existing) {
    const name = window.prompt("Customer name:", existing?.name || "");
    if (name === null) return;
    const phone = window.prompt("Phone:", existing?.phone || "");
    if (phone === null) return;
    if (!Storefront.isPhone(Storefront.normalizePhone(phone))) {
      window.alert("Enter a valid phone number.");
      return;
    }
    const email = window.prompt("Email (optional):", existing?.email || "") || "";
    const city = window.prompt("City (optional):", existing?.city || "") || "";
    const vip = window.confirm("Mark as VIP customer?");

    Storefront.customerUpsert({
      name,
      phone,
      email,
      city,
      vip,
      blocked: existing?.blocked || false
    });
  }

  /*==================================================
    WIRING
  ==================================================*/

  function init() {
    renderCustomers();

    let debounceTimer = null;
    qs("customerSearchInput")?.addEventListener("input", (e) => {
      state.search = e.target.value;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(renderCustomers, 120);
    });

    qs("customerFilterSelect")?.addEventListener("change", (e) => {
      state.filter = e.target.value;
      renderCustomers();
    });

    qs("customerSortSelect")?.addEventListener("change", (e) => {
      state.sort = e.target.value;
      renderCustomers();
    });

    qs("addCustomerBtn")?.addEventListener("click", () => promptCustomer(null));
    qs("addCustomerBtnEmpty")?.addEventListener("click", () => promptCustomer(null));

    qs("customersTableBody")?.addEventListener("click", (e) => {
      const tr = e.target.closest("tr");
      const phone = tr?.dataset.phone;
      if (!phone) return;

      if (e.target.closest(".customer-delete-btn")) {
        if (window.confirm("Delete this customer?")) Storefront.customerDelete(phone);
        return;
      }

      if (e.target.closest(".customer-block-btn")) {
        const customer = Storefront.customersLoad().find((c) => Storefront.phoneDigits(c.phone) === Storefront.phoneDigits(phone));
        if (customer) Storefront.customerUpsert({ ...customer, blocked: !customer.blocked });
        return;
      }

      if (e.target.closest(".customer-edit-btn")) {
        const customer = Storefront.customersLoad().find((c) => Storefront.phoneDigits(c.phone) === Storefront.phoneDigits(phone));
        promptCustomer(customer || null);
        return;
      }

      if (e.target.closest(".open-customer")) {
        document.getElementById("customerDrawer")?.classList.add("active");
      }
    });

    window.addEventListener("storefront:change", renderCustomers);
  }

  document.addEventListener("DOMContentLoaded", init);
})();