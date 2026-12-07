/**
 * ==================================================
 * MOODY STORE — ADMIN REVIEWS (live)
 * ==================================================
 * Reads/writes only through Storefront.reviewsLoad /
 * reviewSetStatus / reviewDelete. No private storage key.
 *
 * Review statuses are pending / approved / rejected.
 * UI labels them Pending / Published / Hidden to match
 * this page's existing wording.
 * ==================================================
 */

(() => {
  function qs(id) {
    return document.getElementById(id);
  }

  function fmtDate(iso) {
    try {
      return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso));
    } catch {
      return "-";
    }
  }

  function stars(rating) {
    const n = Math.min(5, Math.max(0, Math.round(rating)));
    return "★".repeat(n) + "☆".repeat(5 - n);
  }

  const STATUS_META = {
    pending: { label: "Pending", cls: "shipping" },
    approved: { label: "Published", cls: "confirmed" },
    rejected: { label: "Hidden", cls: "cancelled" }
  };

  const state = { search: "", rating: "", status: "" };

  /*==================================================
    ENRICH: attach product name
  ==================================================*/

  function enrichReviews(reviews, products) {
    return reviews.map((r) => {
      const product = products.find((p) => p.id === r.productId);
      return { ...r, productName: product?.name || "-" };
    });
  }

  /*==================================================
    OVERVIEW
  ==================================================*/

  function renderOverview(reviews) {
    const total = reviews.length;
    const published = reviews.filter((r) => r.status === "approved").length;
    const hidden = reviews.filter((r) => r.status === "rejected").length;

    const rated = reviews.filter((r) => r.status !== "rejected");
    const avg = rated.length ? rated.reduce((s, r) => s + r.rating, 0) / rated.length : 0;

    const set = (id, v) => { const el = qs(id); if (el) el.textContent = String(v); };
    set("statTotalReviews", total);
    set("statPublishedReviews", published);
    set("statHiddenReviews", hidden);
    set("statAverageRating", avg ? avg.toFixed(1) : "0.0");
    const starsEl = qs("statAverageStars");
    if (starsEl) starsEl.textContent = stars(avg);
  }

  /*==================================================
    FILTER
  ==================================================*/

  function applyFilters(reviews) {
    const q = state.search.trim().toLowerCase();
    let list = reviews.slice();

    if (q) {
      list = list.filter((r) => (r.customerName + " " + r.productName + " " + r.text).toLowerCase().includes(q));
    }
    if (state.rating) list = list.filter((r) => r.rating === Number(state.rating));
    if (state.status) list = list.filter((r) => r.status === state.status);

    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  /*==================================================
    ROWS
  ==================================================*/

  function renderRows(reviews) {
    const host = qs("reviewsTableBody");
    const empty = qs("reviewsEmptyState");
    if (!host) return;
    host.innerHTML = "";

    if (empty) empty.hidden = reviews.length !== 0;
    const footer = qs("reviewsFooterCount");
    if (footer) footer.innerHTML = "Showing <strong>" + reviews.length + "</strong> of <strong>" + reviews.length + "</strong> Reviews";

    reviews.forEach((r) => {
      const tr = document.createElement("tr");
      tr.dataset.reviewId = r.id;

      const tdCheck = document.createElement("td");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      tdCheck.appendChild(checkbox);

      const tdCustomer = document.createElement("td");
      tdCustomer.innerHTML =
        '<div class="customer-cell"><div><strong>' + r.customerName + "</strong><small>Verified Buyer</small></div></div>";

      const tdProduct = document.createElement("td");
      tdProduct.textContent = r.productName;

      const tdRating = document.createElement("td");
      tdRating.innerHTML = '<span class="rating-stars">' + stars(r.rating) + "</span>";

      const tdText = document.createElement("td");
      tdText.className = "review-text";
      tdText.textContent = r.text;

      const tdDate = document.createElement("td");
      tdDate.textContent = fmtDate(r.createdAt);

      const tdStatus = document.createElement("td");
      const meta = STATUS_META[r.status] || STATUS_META.pending;
      tdStatus.innerHTML = '<span class="status-tag ' + meta.cls + '">' + meta.label + "</span>";

      const tdActions = document.createElement("td");
      const canApprove = r.status !== "approved";
      const canReject = r.status !== "rejected";
      tdActions.innerHTML =
        '<div class="table-actions">' +
        '<button class="icon-btn open-review" type="button" title="View"><i class="fa-solid fa-eye"></i></button>' +
        (canApprove
          ? '<button class="icon-btn review-approve-btn" type="button" title="Publish"><i class="fa-solid fa-check"></i></button>'
          : "") +
        (canReject
          ? '<button class="icon-btn review-reject-btn" type="button" title="Hide"><i class="fa-solid fa-eye-slash"></i></button>'
          : "") +
        '<button class="icon-btn review-delete-btn" type="button" title="Delete"><i class="fa-solid fa-trash"></i></button>' +
        "</div>";

      [tdCheck, tdCustomer, tdProduct, tdRating, tdText, tdDate, tdStatus, tdActions].forEach((td) => tr.appendChild(td));
      host.appendChild(tr);
    });
  }

  /*==================================================
    RENDER ALL
  ==================================================*/

  function renderReviews() {
    if (!window.Storefront) return;
    const products = Storefront.loadProducts();
    const reviews = enrichReviews(Storefront.reviewsLoad(), products);

    renderOverview(reviews);
    renderRows(applyFilters(reviews));
  }

  window.renderReviews = renderReviews;

  /*==================================================
    WIRING
  ==================================================*/

  function init() {
    renderReviews();

    let debounceTimer = null;
    qs("reviewSearchInput")?.addEventListener("input", (e) => {
      state.search = e.target.value;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(renderReviews, 120);
    });

    qs("reviewRatingFilter")?.addEventListener("change", (e) => {
      state.rating = e.target.value;
      renderReviews();
    });

    qs("reviewStatusFilter")?.addEventListener("change", (e) => {
      state.status = e.target.value;
      renderReviews();
    });

    qs("reviewsTableBody")?.addEventListener("click", (e) => {
      const tr = e.target.closest("tr");
      const id = tr?.dataset.reviewId;
      if (!id) return;

      if (e.target.closest(".review-approve-btn")) {
        Storefront.reviewSetStatus(id, "approved");
        return;
      }
      if (e.target.closest(".review-reject-btn")) {
        Storefront.reviewSetStatus(id, "rejected");
        return;
      }
      if (e.target.closest(".review-delete-btn")) {
        if (window.confirm("Delete this review?")) Storefront.reviewDelete(id);
        return;
      }
      if (e.target.closest(".open-review")) {
        document.getElementById("reviewDrawer")?.classList.add("active");
      }
    });

    window.addEventListener("storefront:change", renderReviews);
  }

  document.addEventListener("DOMContentLoaded", init);
})();