/**
 * ==================================================
 * MOODY STORE — ADMIN COUPONS (live)
 * ==================================================
*/
(() => {
  function qs(id) {
    return document.getElementById(id);
  }

  function fmtDate(iso) {
    if (!iso) return "-";
    try {
      return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso));
    } catch {
      return "-";
    }
  }

  function toDateInputValue(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toISOString().slice(0, 10);
  }

  function computeStatus(coupon) {
    if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) return "expired";
    if (!coupon.active) return "disabled";
    return "active";
  }

  const STATUS_META = {
    active: { label: "Active", cls: "confirmed" },
    disabled: { label: "Disabled", cls: "shipping" },
    expired: { label: "Expired", cls: "cancelled" }
  };

  const state = { search: "", status: "", sort: "newest" };
  let editingCode = null; // null = creating new coupon

  /*==================================================
    OVERVIEW
  ==================================================*/

  function renderOverview(coupons) {
    const total = coupons.length;
    const active = coupons.filter((c) => computeStatus(c) === "active").length;
    const expired = coupons.filter((c) => computeStatus(c) === "expired").length;
    const totalUsage = coupons.reduce((sum, c) => sum + (c.usedCount || 0), 0);

    const set = (id, v) => { const el = qs(id); if (el) el.textContent = String(v); };
    set("statTotalCoupons", total);
    set("statActiveCoupons", active);
    set("statExpiredCoupons", expired);
    set("statTotalUsage", totalUsage);
  }

  /*==================================================
    FILTER + SORT
  ==================================================*/

  function applyFilters(coupons) {
    const q = state.search.trim().toLowerCase();
    let list = coupons.slice();

    if (q) list = list.filter((c) => (c.code + " " + (c.name || "")).toLowerCase().includes(q));
    if (state.status) list = list.filter((c) => computeStatus(c) === state.status);

    switch (state.sort) {
      case "oldest":
        list.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        break;
      case "highestUsage":
        list.sort((a, b) => (b.usedCount || 0) - (a.usedCount || 0));
        break;
      case "highestDiscount":
        list.sort((a, b) => (b.value || 0) - (a.value || 0));
        break;
      default:
        list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }
    return list;
  }

  /*==================================================
    ROWS
  ==================================================*/

  function renderRows(coupons) {
    const host = qs("couponsTableBody");
    const empty = qs("couponsEmptyState");
    if (!host) return;
    host.innerHTML = "";

    if (empty) empty.hidden = coupons.length !== 0;
    const footer = qs("couponsFooterCount");
    if (footer) footer.innerHTML = "Showing <strong>" + coupons.length + "</strong> of <strong>" + coupons.length + "</strong> Coupons";

    coupons.forEach((c) => {
      const tr = document.createElement("tr");
      tr.dataset.code = c.code;

      const tdCheck = document.createElement("td");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      tdCheck.appendChild(checkbox);

      const tdCoupon = document.createElement("td");
      const discountLabel = c.type === "fixed" ? c.value + " EGP Off" : c.value + "% Discount";
      tdCoupon.innerHTML = '<div class="coupon-cell"><strong>' + c.code + "</strong><small>" + discountLabel + "</small></div>";

      const tdDiscount = document.createElement("td");
      tdDiscount.innerHTML =
        '<span class="discount-badge">' + (c.type === "fixed" ? c.value + " EGP" : c.value + "%") + "</span>";

      const tdUsage = document.createElement("td");
      tdUsage.textContent = String(c.usedCount || 0);

      const tdLimit = document.createElement("td");
      tdLimit.textContent = c.usageLimit == null ? "∞" : String(c.usageLimit);

      const tdStart = document.createElement("td");
      tdStart.textContent = fmtDate(c.startDate);

      const tdExpires = document.createElement("td");
      tdExpires.textContent = fmtDate(c.expiresAt);

      const tdStatus = document.createElement("td");
      const meta = STATUS_META[computeStatus(c)];
      tdStatus.innerHTML = '<span class="status-tag ' + meta.cls + '">' + meta.label + "</span>";

      const tdActions = document.createElement("td");
      tdActions.innerHTML =
        '<div class="table-actions">' +
        '<button class="icon-btn open-coupon" type="button" title="Edit"><i class="fa-solid fa-eye"></i></button>' +
        '<button class="icon-btn coupon-toggle-btn" type="button" title="' +
        (c.active ? "Disable" : "Enable") +
        '"><i class="fa-solid fa-power-off"></i></button>' +
        '<button class="icon-btn coupon-duplicate-btn" type="button" title="Duplicate"><i class="fa-solid fa-copy"></i></button>' +
        '<button class="icon-btn coupon-delete-btn" type="button" title="Delete"><i class="fa-solid fa-trash"></i></button>' +
        "</div>";

      [tdCheck, tdCoupon, tdDiscount, tdUsage, tdLimit, tdStart, tdExpires, tdStatus, tdActions].forEach((td) => tr.appendChild(td));
      host.appendChild(tr);
    });
  }

  /*==================================================
    RENDER ALL
  ==================================================*/

  function renderCoupons() {
    if (!window.Storefront) return;
    const coupons = Storefront.couponsLoad();
    renderOverview(coupons);
    renderRows(applyFilters(coupons));
  }

  window.renderCoupons = renderCoupons;

  /*==================================================
    DRAWER FORM
  ==================================================*/

  function openDrawer(coupon) {
    editingCode = coupon ? coupon.code : null;

    qs("couponCodeInput").value = coupon?.code || "";
    qs("couponCodeInput").disabled = !!coupon; // code is the identity — lock it once created
    qs("couponNameInput").value = coupon?.name || "";
    qs("couponTypeSelect").value = coupon?.type || "percent";
    qs("couponValueInput").value = coupon?.value ?? 10;
    qs("couponMaxDiscountInput").value = coupon?.maxDiscount ?? "";
    qs("couponMinOrderInput").value = coupon?.minOrder ?? "";
    qs("couponUsageLimitInput").value = coupon?.usageLimit ?? "";
    qs("couponUsedCountInput").value = coupon?.usedCount ?? 0;
    qs("couponStartDateInput").value = toDateInputValue(coupon?.startDate);
    qs("couponEndDateInput").value = toDateInputValue(coupon?.expiresAt);
    qs("couponActiveSelect").value = coupon?.active === false ? "false" : "true";

    const deleteBtn = qs("couponDeleteBtn");
    if (deleteBtn) deleteBtn.hidden = !coupon;

    document.getElementById("couponDrawer")?.classList.add("active");
  }

  function saveFromDrawer() {
    const code = String(qs("couponCodeInput")?.value || "").trim();
    if (!code) {
      window.alert("Coupon code is required.");
      return;
    }
    const startDate = qs("couponStartDateInput")?.value || null;
    const endDate = qs("couponEndDateInput")?.value || null;

    Storefront.couponUpsert({
      code,
      name: qs("couponNameInput")?.value || "",
      type: qs("couponTypeSelect")?.value || "percent",
      value: Number(qs("couponValueInput")?.value || 0),
      maxDiscount: qs("couponMaxDiscountInput")?.value || null,
      minOrder: qs("couponMinOrderInput")?.value || null,
      usageLimit: qs("couponUsageLimitInput")?.value || null,
      startDate: startDate ? new Date(startDate).toISOString() : null,
      expiresAt: endDate ? new Date(endDate).toISOString() : null,
      active: qs("couponActiveSelect")?.value !== "false"
    });

    document.getElementById("couponDrawer")?.classList.remove("active");
  }

  /*==================================================
    WIRING
  ==================================================*/

  function init() {
    renderCoupons();

    let debounceTimer = null;
    qs("couponSearchInput")?.addEventListener("input", (e) => {
      state.search = e.target.value;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(renderCoupons, 120);
    });

    qs("couponStatusFilter")?.addEventListener("change", (e) => {
      state.status = e.target.value;
      renderCoupons();
    });

    qs("couponSortSelect")?.addEventListener("change", (e) => {
      state.sort = e.target.value;
      renderCoupons();
    });

    qs("newCouponBtn")?.addEventListener("click", () => openDrawer(null));
    qs("newCouponBtnEmpty")?.addEventListener("click", () => openDrawer(null));

    qs("couponSaveBtn")?.addEventListener("click", saveFromDrawer);
    qs("couponDeleteBtn")?.addEventListener("click", () => {
      if (!editingCode) return;
      if (window.confirm("Delete coupon " + editingCode + "?")) {
        Storefront.couponDelete(editingCode);
        document.getElementById("couponDrawer")?.classList.remove("active");
      }
    });

    qs("couponsTableBody")?.addEventListener("click", (e) => {
      const tr = e.target.closest("tr");
      const code = tr?.dataset.code;
      if (!code) return;
      const coupon = Storefront.couponsLoad().find((c) => c.code === code);
      if (!coupon) return;

      if (e.target.closest(".coupon-delete-btn")) {
        if (window.confirm("Delete coupon " + code + "?")) Storefront.couponDelete(code);
        return;
      }
      if (e.target.closest(".coupon-toggle-btn")) {
        Storefront.couponSetActive(code, !coupon.active);
        return;
      }
      if (e.target.closest(".coupon-duplicate-btn")) {
        const copyCode = code + "-COPY" + Date.now().toString(36).slice(-4).toUpperCase();
        Storefront.couponUpsert({ ...coupon, code: copyCode, usedCount: 0 });
        return;
      }
      if (e.target.closest(".open-coupon")) {
        openDrawer(coupon);
      }
    });

    window.addEventListener("storefront:change", renderCoupons);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
