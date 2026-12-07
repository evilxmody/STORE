/*==================================
  SHOP-LAYOUT.JS
  Purely additive: wires the new sidebar/toolbar UI on top of the
  existing store.js. Never edits Storefront, never edits store.js's
  own search/category/sort logic — it only:
    1) drives the already-wired #searchInput / #categorySelect /
       #sortSelect (via .value + dispatchEvent) from the new UI, so
       store.js's own listeners keep doing all the real filtering/
       sorting/rendering exactly as before, and
    2) adds a second, independent layer of client-side filtering
       (price / color / size / rating / availability) by hiding
       .product-card elements store.js has already rendered — via a
       MutationObserver, so it never needs to hook store.js's internals.
==================================*/

(() => {
  function qs(id) {
    return document.getElementById(id);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const grid = qs("productsGrid");
    if (!grid) return; // shop-layout only applies to pages with a product grid

    const sidebar = qs("shopSidebar");
    const searchInputReal = qs("searchInput");
    const sidebarSearch = qs("sidebarSearchInput");
    const categorySelect = qs("categorySelect");
    const categoryList = qs("categoryList");
    const priceMinInput = qs("priceMin");
    const priceMaxInput = qs("priceMax");
    const priceFill = qs("priceRangeFill");
    const priceMinLabel = qs("priceMinLabel");
    const priceMaxLabel = qs("priceMaxLabel");
    const colorFilters = qs("colorFilters");
    const sizeFilters = qs("sizeFilters");
    const ratingFilters = qs("ratingFilters");
    const availabilityToggle = qs("availabilityToggle");
    const resultsCount = qs("resultsCount");
    const activeFiltersHost = qs("activeFilters");
    const clearAllBtn = qs("clearFiltersBtn");
    const gridViewSwitch = qs("gridViewSwitch");
    const mobileFab = qs("mobileFilterFab");
    const overlay = qs("filterSheetOverlay");
    const sidebarClose = qs("sidebarClose");
    const sidebarApplyBtn = qs("sidebarApplyBtn");

    const formatter =
      (window.Storefront?.moneyFormatter && window.Storefront.getConfig
        ? window.Storefront.moneyFormatter(window.Storefront.getConfig())
        : null) || { format: (n) => String(n) };

    let products = [];
    const state = {
      priceMin: null,
      priceMax: null,
      colors: new Set(),
      sizes: new Set(),
      rating: 0,
      inStockOnly: false,
    };

    function getPrice(p) {
      return Number(p?.price) || 0;
    }

    function getRating(p) {
      const r = Number(p?.rating ?? p?.avgRating ?? p?.ratingAverage);
      return Number.isFinite(r) ? r : 0;
    }

    function getColors(p) {
      if (!Array.isArray(p?.colors)) return [];
      return p.colors
        .map((c) =>
          typeof c === "string" ? { name: c, hex: "#ccc" } : { name: c?.name || "", hex: c?.hex || "#ccc" }
        )
        .filter((c) => c.name);
    }

    function getSizes(p) {
      return Array.isArray(p?.sizes) ? p.sizes.filter(Boolean) : [];
    }

    function inStock(p) {
      return !(p?.stock != null && Number(p.stock) <= 0);
    }

    function uniqueColors() {
      const map = new Map();
      products.forEach((p) => getColors(p).forEach((c) => { if (!map.has(c.name)) map.set(c.name, c); }));
      return Array.from(map.values());
    }

    function uniqueSizes() {
      const set = new Set();
      products.forEach((p) => getSizes(p).forEach((s) => set.add(s)));
      return Array.from(set);
    }

    /* ---------- Category list ---------- */

    function buildCategoryList() {
      if (!categoryList || !categorySelect) return;
      categoryList.innerHTML = "";
      Array.from(categorySelect.options).forEach((opt) => {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "category-row" + (opt.value === categorySelect.value ? " active" : "");
        row.dataset.value = opt.value;

        const label = document.createElement("span");
        label.textContent = opt.value ? opt.textContent : "الكل";

        const count = document.createElement("span");
        count.className = "count";
        count.textContent = String(opt.value ? products.filter((p) => p.category === opt.value).length : products.length);

        row.appendChild(label);
        row.appendChild(count);

        row.addEventListener("click", () => {
          categorySelect.value = opt.value;
          categorySelect.dispatchEvent(new Event("change", { bubbles: true }));
          categoryList.querySelectorAll(".category-row").forEach((r) => r.classList.toggle("active", r === row));
          renderActiveFilters();
          closeSheetIfMobile();
        });

        categoryList.appendChild(row);
      });
    }

    /* ---------- Price slider ---------- */

    function buildPriceSlider() {
      if (!priceMinInput || !priceMaxInput) return;
      const prices = products.map(getPrice);
      const min = prices.length ? Math.floor(Math.min(...prices)) : 0;
      const max = prices.length ? Math.ceil(Math.max(...prices)) : 1000;

      priceMinInput.min = priceMaxInput.min = String(min);
      priceMinInput.max = priceMaxInput.max = String(max);
      priceMinInput.value = String(min);
      priceMaxInput.value = String(max);

      state.priceMin = min;
      state.priceMax = max;
      updatePriceUI(min, max, min, max);
    }

    function updatePriceUI(min, max, curMin, curMax) {
      const range = max - min || 1;
      const left = ((curMin - min) / range) * 100;
      const right = ((max - curMax) / range) * 100;
      if (priceFill) {
        priceFill.style.insetInlineStart = left + "%";
        priceFill.style.insetInlineEnd = right + "%";
      }
      if (priceMinLabel) priceMinLabel.textContent = formatter.format(curMin);
      if (priceMaxLabel) priceMaxLabel.textContent = formatter.format(curMax);
    }

    function onPriceChange() {
      let min = Number(priceMinInput.value);
      let max = Number(priceMaxInput.value);
      if (min > max) [min, max] = [max, min];
      state.priceMin = min;
      state.priceMax = max;
      updatePriceUI(Number(priceMinInput.min), Number(priceMaxInput.max), min, max);
      applyExtraFilters();
      renderActiveFilters();
    }

    /* ---------- Color / size chip groups ---------- */

    function buildChipGroup(host, values, activeSet, swatch) {
      if (!host) return;
      host.innerHTML = "";
      values.forEach((v) => {
        const name = swatch ? v.name : v;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = swatch ? "color-chip" : "size-chip";
        btn.title = name;
        btn.setAttribute("aria-label", name);
        btn.setAttribute("aria-pressed", activeSet.has(name) ? "true" : "false");
        if (swatch) btn.style.setProperty("--chip-color", v.hex);
        else btn.textContent = name;
        if (activeSet.has(name)) btn.classList.add("active");

        btn.addEventListener("click", () => {
          if (activeSet.has(name)) activeSet.delete(name);
          else activeSet.add(name);
          btn.classList.toggle("active");
          btn.setAttribute("aria-pressed", activeSet.has(name) ? "true" : "false");
          applyExtraFilters();
          renderActiveFilters();
          closeSheetIfMobile();
        });

        host.appendChild(btn);
      });
    }

    function buildRatingFilters() {
      if (!ratingFilters) return;
      ratingFilters.innerHTML = "";
      [4, 3, 2].forEach((threshold) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "rating-chip";
        btn.textContent = threshold + " نجوم فأكثر";
        btn.dataset.value = String(threshold);

        btn.addEventListener("click", () => {
          const wasActive = state.rating === threshold;
          state.rating = wasActive ? 0 : threshold;
          ratingFilters.querySelectorAll(".rating-chip").forEach((b) => b.classList.remove("active"));
          if (!wasActive) btn.classList.add("active");
          applyExtraFilters();
          renderActiveFilters();
          closeSheetIfMobile();
        });

        ratingFilters.appendChild(btn);
      });
    }

    /* ---------- Extra filtering layer (price/color/size/rating/stock) ---------- */

    function passesExtraFilters(p) {
      const price = getPrice(p);
      if (state.priceMin != null && price < state.priceMin) return false;
      if (state.priceMax != null && price > state.priceMax) return false;

      if (state.colors.size) {
        const names = getColors(p).map((c) => c.name);
        if (!names.some((n) => state.colors.has(n))) return false;
      }

      if (state.sizes.size) {
        const sizes = getSizes(p);
        if (!sizes.some((s) => state.sizes.has(s))) return false;
      }

      if (state.rating && getRating(p) < state.rating) return false;
      if (state.inStockOnly && !inStock(p)) return false;

      return true;
    }

    function applyExtraFilters() {
      const cards = grid.querySelectorAll(".product-card");
      let visible = 0;
      cards.forEach((card) => {
        const p = products.find((x) => String(x.id) === card.dataset.id);
        const ok = !p || passesExtraFilters(p);
        card.classList.toggle("is-filtered-out", !ok);
        if (ok) visible++;
      });
      updateResultsCount(visible);
      syncEmptyState(visible, cards.length);
    }

    function syncEmptyState(visible, total) {
      const emptyState = qs("emptyState");
      if (!emptyState) return;
      // Only override when store.js itself found results but our extra
      // filters hid all of them — leave store.js's own "no results" state
      // (e.g. from search/category) alone otherwise.
      if (total > 0) emptyState.hidden = visible !== 0;
    }

    function updateResultsCount(visible) {
      if (!resultsCount) return;
      resultsCount.textContent = "عرض " + visible + " من " + products.length + " منتج";
    }

    /* ---------- Active filter chips ---------- */

    function renderActiveFilters() {
      if (!activeFiltersHost) return;
      activeFiltersHost.innerHTML = "";
      const chips = [];

      if (categorySelect?.value) {
        const label = categorySelect.options[categorySelect.selectedIndex]?.textContent || categorySelect.value;
        chips.push({
          label,
          onRemove: () => {
            categorySelect.value = "";
            categorySelect.dispatchEvent(new Event("change", { bubbles: true }));
            buildCategoryList();
            renderActiveFilters();
          },
        });
      }

      state.colors.forEach((c) => {
        chips.push({
          label: c,
          onRemove: () => {
            state.colors.delete(c);
            colorFilters?.querySelectorAll(".color-chip").forEach((b) => { if (b.title === c) b.classList.remove("active"); });
            applyExtraFilters();
            renderActiveFilters();
          },
        });
      });

      state.sizes.forEach((s) => {
        chips.push({
          label: s,
          onRemove: () => {
            state.sizes.delete(s);
            sizeFilters?.querySelectorAll(".size-chip").forEach((b) => { if (b.title === s) b.classList.remove("active"); });
            applyExtraFilters();
            renderActiveFilters();
          },
        });
      });

      if (state.rating) {
        chips.push({
          label: state.rating + "★ فأكثر",
          onRemove: () => {
            state.rating = 0;
            ratingFilters?.querySelectorAll(".rating-chip").forEach((b) => b.classList.remove("active"));
            applyExtraFilters();
            renderActiveFilters();
          },
        });
      }

      if (state.inStockOnly) {
        chips.push({
          label: "متوفر بالمخزون",
          onRemove: () => {
            state.inStockOnly = false;
            if (availabilityToggle) availabilityToggle.checked = false;
            applyExtraFilters();
            renderActiveFilters();
          },
        });
      }

      if (!chips.length) {
        activeFiltersHost.hidden = true;
        return;
      }

      activeFiltersHost.hidden = false;
      chips.forEach((c) => {
        const chip = document.createElement("span");
        chip.className = "filter-chip";

        const label = document.createElement("span");
        label.textContent = c.label;

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "filter-chip-remove";
        removeBtn.setAttribute("aria-label", "إزالة الفلتر");
        removeBtn.textContent = "×";
        removeBtn.addEventListener("click", c.onRemove);

        chip.appendChild(label);
        chip.appendChild(removeBtn);
        activeFiltersHost.appendChild(chip);
      });

      const clearAll = document.createElement("button");
      clearAll.type = "button";
      clearAll.className = "clear-all-chip";
      clearAll.textContent = "مسح الكل";
      clearAll.addEventListener("click", clearAllFilters);
      activeFiltersHost.appendChild(clearAll);
    }

    function clearAllFilters() {
      state.colors.clear();
      state.sizes.clear();
      state.rating = 0;
      state.inStockOnly = false;

      if (priceMinInput && priceMaxInput) {
        priceMinInput.value = priceMinInput.min;
        priceMaxInput.value = priceMaxInput.max;
      }
      if (availabilityToggle) availabilityToggle.checked = false;

      colorFilters?.querySelectorAll(".color-chip").forEach((b) => b.classList.remove("active"));
      sizeFilters?.querySelectorAll(".size-chip").forEach((b) => b.classList.remove("active"));
      ratingFilters?.querySelectorAll(".rating-chip").forEach((b) => b.classList.remove("active"));

      if (categorySelect) {
        categorySelect.value = "";
        categorySelect.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (searchInputReal) {
        searchInputReal.value = "";
        searchInputReal.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (sidebarSearch) sidebarSearch.value = "";

      buildCategoryList();
      onPriceChange();
    }

    /* ---------- Accordions ---------- */

    document.querySelectorAll(".filter-group-toggle").forEach((btn) => {
      btn.addEventListener("click", () => {
        const group = btn.closest(".filter-group");
        if (!group) return;
        const isOpen = group.classList.toggle("is-open");
        btn.setAttribute("aria-expanded", String(isOpen));
      });
    });

    /* ---------- Sidebar search mirrors the real, already-wired input ---------- */

    if (sidebarSearch && searchInputReal) {
      sidebarSearch.value = searchInputReal.value || "";
      sidebarSearch.addEventListener("input", () => {
        searchInputReal.value = sidebarSearch.value;
        searchInputReal.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }

    /* ---------- Grid view switch (2/3/4 columns) ---------- */

    if (gridViewSwitch) {
      gridViewSwitch.querySelectorAll(".view-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (btn.classList.contains("is-active")) return;
          const cols = btn.dataset.cols;
          grid.classList.add("is-switching");
          window.setTimeout(() => {
            grid.classList.remove("cols-2", "cols-3", "cols-4");
            grid.classList.add("cols-" + cols);
            requestAnimationFrame(() => grid.classList.remove("is-switching"));
          }, 160);
          gridViewSwitch.querySelectorAll(".view-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        });
      });
    }

    /* ---------- Mobile bottom sheet ---------- */

    const mobileQuery = window.matchMedia("(max-width: 900px)");

    function openSheet() {
      sidebar?.classList.add("is-open");
      if (overlay) {
        overlay.hidden = false;
        // next frame, so the opacity transition actually runs
        requestAnimationFrame(() => overlay.classList.add("is-visible"));
      }
      document.body.style.overflow = "hidden";
    }
    function closeSheet() {
      sidebar?.classList.remove("is-open");
      if (overlay) {
        overlay.classList.remove("is-visible");
        window.setTimeout(() => { if (!overlay.classList.contains("is-visible")) overlay.hidden = true; }, 300);
      }
      document.body.style.overflow = "";
    }
    // On mobile, applying any filter is a "done" action — close the sheet
    // right away instead of making the user also tap "عرض النتائج".
    function closeSheetIfMobile() {
      if (mobileQuery.matches) closeSheet();
    }

    mobileFab?.addEventListener("click", openSheet);
    sidebarClose?.addEventListener("click", closeSheet);
    overlay?.addEventListener("click", closeSheet);
    sidebarApplyBtn?.addEventListener("click", closeSheet);

    /* ---------- Wire remaining inputs ---------- */

    priceMinInput?.addEventListener("input", onPriceChange);
    priceMaxInput?.addEventListener("input", onPriceChange);
    // "change" only fires once the user lets go of the thumb — that's the
    // right moment to close the sheet, not mid-drag on every "input".
    priceMinInput?.addEventListener("change", closeSheetIfMobile);
    priceMaxInput?.addEventListener("change", closeSheetIfMobile);
    availabilityToggle?.addEventListener("change", () => {
      state.inStockOnly = availabilityToggle.checked;
      applyExtraFilters();
      renderActiveFilters();
      closeSheetIfMobile();
    });
    clearAllBtn?.addEventListener("click", () => {
      clearAllFilters();
      closeSheetIfMobile();
    });

    /* ---------- Re-apply extra filters whenever store.js re-renders the grid ---------- */

    const observer = new MutationObserver(() => {
      applyExtraFilters();
      observeCardsForReveal();
    });
    observer.observe(grid, { childList: true });

    /* ---------- Smooth scroll-reveal for product cards ---------- */

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const revealObserver = prefersReducedMotion
      ? null
      : new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                entry.target.classList.add("is-revealed");
                revealObserver.unobserve(entry.target);
              }
            });
          },
          { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
        );

    function observeCardsForReveal() {
      if (prefersReducedMotion) return;
      grid.querySelectorAll(".product-card:not(.is-revealed):not(.reveal-armed)").forEach((card, i) => {
        card.classList.add("reveal-on-scroll", "reveal-armed");
        card.style.setProperty("--reveal-delay", Math.min(i % 12, 12) * 40 + "ms");
        revealObserver.observe(card);
      });
    }

    /* ---------- Staggered entrance for the sidebar filter groups ---------- */

    if (!prefersReducedMotion) {
      document.querySelectorAll(".shop-sidebar > .filter-group").forEach((group, i) => {
        group.style.setProperty("--reveal-delay", i * 50 + "ms");
        group.classList.add("sidebar-reveal");
      });
    }

    /* ---------- Init ---------- */

    function loadSidebarData() {
      products = window.Storefront?.loadProducts?.() || [];
      buildCategoryList();
      buildPriceSlider();
      buildChipGroup(colorFilters, uniqueColors(), state.colors, true);
      buildChipGroup(sizeFilters, uniqueSizes(), state.sizes, false);
      buildRatingFilters();
    }

    loadSidebarData();
    applyExtraFilters();
    renderActiveFilters();
    observeCardsForReveal();

    // Catalog changed elsewhere (admin add/edit/delete) — rebuild the
    // dynamic parts of the sidebar to match, same event store.js already
    // listens to.
    window.addEventListener("storefront:change", (e) => {
      if (e.detail?.kind === "products") {
        loadSidebarData();
        applyExtraFilters();
        renderActiveFilters();
      }
    });
  });
})();