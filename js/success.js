(() => {
  function qs(id) {
    return document.getElementById(id);
  }

  function getParam(name) {
    return new URL(window.location.href).searchParams.get(name);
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

  document.addEventListener("DOMContentLoaded", () => {
    const orderNumberEl = qs("orderNumber");
    const orderDateEl = qs("orderDate");
    const paymentMethodEl = qs("paymentMethod");
    const orderTotalEl = qs("orderTotal");
    const trackBtn = qs("trackOrderBtn");

    const id =
      getParam("id") ||
      Storefront.safeJsonParse(Storefront.loadFromStorage(Storefront.STORAGE.lastOrder) || "null", null)?.id;

    const order = id ? Storefront.orderGet(id) : null;

    if (!order) {
      if (trackBtn) trackBtn.href = "track.html";
      return;
    }

    if (orderNumberEl) orderNumberEl.textContent = order.id;
    if (orderDateEl) orderDateEl.textContent = fmtDate(order.createdAt);
    if (paymentMethodEl) paymentMethodEl.textContent = order.customer?.payment || "--";
    if (orderTotalEl) orderTotalEl.textContent = order.totals?.total || "--";
    if (trackBtn) trackBtn.href = "track.html?id=" + encodeURIComponent(order.id);
  });
})();