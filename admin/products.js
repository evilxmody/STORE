/**
 * ==================================================
 * MOODY STORE — ADMIN PRODUCTS (live)
 * ==================================================
 * Reads/writes only through Storefront.loadProducts /
 * productUpsert / productDelete / productDuplicate.
 * No private storage key.
 *
 * Add / Edit are handled by product-editor.html — this
 * file only lists, searches, filters, paginates, exports,
 * deletes and duplicates products.
 * ==================================================
 */

(() => {
  function qs(id) {
    return document.getElementById(id);
  }

  const state = { search: "", category: "", status: "", page: 1 };
  const PAGE_SIZE = 10;

  /*==================================================
    STATUS / HELPERS
  ==================================================*/

  function computeStatus(product) {
    if (product.status === "draft") return "Draft";
    return Number(product.stock) > 0 ? "Active" : "Out Of Stock";
  }

  function productImage(product) {
    return product.images?.[0] || "../assets/products/placeholder.png";
  }

  function fmtMoney(n) {
    const num = Number(n) || 0;
    return num.toLocaleString("en-US") + " EGP";
  }

  /*==================================================
    CATEGORY FILTER (populated from real product data)
  ==================================================*/

  function buildCategoryOptions(products) {
    const select = qs("categoryFilter");
    if (!select) return;
    const current = select.value;
    const categories = [...new Set(products.map((p) => p.category).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b)
    );

    select.innerHTML = "";
    const allOpt = document.createElement("option");
    allOpt.value = "";
    allOpt.textContent = "All Categories";
    select.appendChild(allOpt);
    categories.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c;
      opt.textContent = c;
      select.appendChild(opt);
    });
    if (categories.includes(current)) select.value = current;
  }

  /*==================================================
    FILTER + PAGINATION
  ==================================================*/

  function applyFilters(products) {
    const q = state.search.trim().toLowerCase();
    let list = products.slice();

    if (q) {
      list = list.filter((p) =>
        (p.name + " " + (p.category || "") + " " + (p.sku || "")).toLowerCase().includes(q)
      );
    }
    if (state.category) list = list.filter((p) => p.category === state.category);
    if (state.status) list = list.filter((p) => computeStatus(p) === state.status);

    return list;
  }

  function renderPagination(hostId, current, pageCount, onChange) {
    const host = qs(hostId);
    if (!host) return;
    host.innerHTML = "";

    function makeBtn(label, page, opts = {}) {
      const btn = document.createElement("button");
      btn.type = "button";
      if (opts.active) btn.className = "active";
      btn.disabled = !!opts.disabled;
      btn.innerHTML = label;
      if (!opts.disabled) btn.addEventListener("click", () => onChange(page));
      return btn;
    }

    host.appendChild(makeBtn('<i class="fa-solid fa-angle-left"></i>', current - 1, { disabled: current <= 1 }));

    const windowSize = 4;
    let start = Math.max(1, current - Math.floor(windowSize / 2));
    const end = Math.min(pageCount, start + windowSize - 1);
    start = Math.max(1, end - windowSize + 1);
    for (let p = start; p <= end; p += 1) {
      host.appendChild(makeBtn(String(p), p, { active: p === current }));
    }

    host.appendChild(makeBtn('<i class="fa-solid fa-angle-right"></i>', current + 1, { disabled: current >= pageCount }));
  }

  /*==================================================
    RENDER ROWS
  ==================================================*/

  function renderRows(products) {
    const host = qs("productsBody");
    if (!host) return;
    host.innerHTML = "";

    const total = products.length;
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.page > pageCount) state.page = pageCount;
    const start = (state.page - 1) * PAGE_SIZE;
    const pageItems = products.slice(start, start + PAGE_SIZE);

    const footer = qs("productsFooterCount");
    if (footer) {
      const from = total ? start + 1 : 0;
      const to = Math.min(total, start + PAGE_SIZE);
      footer.textContent = "Showing " + from + "–" + to + " of " + total + " Products";
    }

    renderPagination("productsPagination", state.page, pageCount, (page) => {
      state.page = page;
      renderProducts();
    });

    if (!total) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.className = "empty-state";
      td.textContent = "No Products Found";
      tr.appendChild(td);
      host.appendChild(tr);
      return;
    }

    pageItems.forEach((product) => {
      const tr = document.createElement("tr");
      tr.dataset.id = product.id;

      const tdProduct = document.createElement("td");
      tdProduct.innerHTML =
        '<div class="product-cell"><img class="product-image" src="' +
        productImage(product) +
        '" onerror="this.src=\'../assets/products/placeholder.png\'"><div class="product-info"><h4>' +
        product.name +
        "</h4><span>" +
        (product.sku || "") +
        "</span></div></div>";

      const tdCategory = document.createElement("td");
      tdCategory.textContent = product.category || "-";

      const tdPrice = document.createElement("td");
      const hasCompare = product.compareAt != null && Number(product.compareAt) > Number(product.price);
      tdPrice.innerHTML =
        fmtMoney(product.price) + (hasCompare ? ' <span class="old-price">' + fmtMoney(product.compareAt) + "</span>" : "");

      const tdStock = document.createElement("td");
      tdStock.textContent = product.stock ?? "-";

      const tdStatus = document.createElement("td");
      const status = computeStatus(product);
      const statusClass = status === "Active" ? "active" : status === "Draft" ? "draft" : "out";
      tdStatus.innerHTML = '<span class="status ' + statusClass + '">' + status + "</span>";

      const tdActions = document.createElement("td");
      tdActions.innerHTML =
        '<div class="actions">' +
        '<button class="action-btn edit-btn" type="button" title="Edit"><i class="fa-solid fa-pen"></i></button>' +
        '<button class="action-btn duplicate-btn" type="button" title="Duplicate"><i class="fa-solid fa-copy"></i></button>' +
        '<button class="action-btn delete-btn" type="button" title="Delete"><i class="fa-solid fa-trash"></i></button>' +
        "</div>";

      [tdProduct, tdCategory, tdPrice, tdStock, tdStatus, tdActions].forEach((td) => tr.appendChild(td));
      host.appendChild(tr);
    });
  }

  /*==================================================
    RENDER ALL
  ==================================================*/

  function renderProducts() {
    if (!window.Storefront) return;
    const all = Storefront.loadProducts();
    buildCategoryOptions(all);
    renderRows(applyFilters(all));
  }

  window.renderProducts = renderProducts;

  /*==================================================
    ROUTING (Add / Edit -> product-editor.html)
  ==================================================*/

  function goToEditor(id) {
    window.location.href = id ? "product-editor.html?id=" + encodeURIComponent(id) : "product-editor.html";
  }

  /*==================================================
    EXPORT
  ==================================================*/

  function exportProducts() {
    const products = Storefront.loadProducts();
    if (!products.length) {
      window.alert("No products to export.");
      return;
    }
    const rows = [["ID", "Name", "Category", "Price", "Compare At", "Stock", "Status", "SKU"]];
    products.forEach((p) => {
      rows.push([p.id, p.name, p.category || "", p.price, p.compareAt ?? "", p.stock ?? "", computeStatus(p), p.sku || ""]);
    });
    const csv = rows.map((r) => r.map((cell) => '"' + String(cell).replace(/"/g, '""') + '"').join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "moody-store-products-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  /*==================================================
    WIRING
  ==================================================*/

  function init() {
    renderProducts();

    let debounceTimer = null;
    qs("searchInput")?.addEventListener("input", (e) => {
      state.search = e.target.value;
      state.page = 1;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(renderProducts, 120);
    });

    qs("categoryFilter")?.addEventListener("change", (e) => {
      state.category = e.target.value;
      state.page = 1;
      renderProducts();
    });

    qs("statusFilter")?.addEventListener("change", (e) => {
      state.status = e.target.value;
      state.page = 1;
      renderProducts();
    });

    qs("addProductBtn")?.addEventListener("click", () => goToEditor(null));
    qs("exportProducts")?.addEventListener("click", exportProducts);

    qs("productsBody")?.addEventListener("click", (e) => {
      const tr = e.target.closest("tr");
      const id = tr?.dataset.id;
      if (!id) return;

      if (e.target.closest(".delete-btn")) {
        if (window.confirm("Delete this product?")) Storefront.productDelete(id);
        return;
      }
      if (e.target.closest(".duplicate-btn")) {
        Storefront.productDuplicate(id);
        return;
      }
      if (e.target.closest(".edit-btn")) {
        goToEditor(id);
      }
    });

    window.addEventListener("storefront:change", (e) => {
      if (e.detail?.kind === "products") renderProducts();
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();