/**
 * ==================================================
 * MOODY STORE — ADMIN DASHBOARD (live)
 * ==================================================
 * Every number here is computed from real data via the
 * Storefront API (js/store-core.js) — no hardcoded fake
 * numbers, no animateCounter-to-nowhere.
 *
 * "Live": whenever anything calls Storefront.productsSave /
 * ordersSave / rememberCustomer (from THIS tab or another
 * open tab — e.g. a customer placing an order in the store,
 * or an admin editing a product), store-core.js fires a
 * `storefront:change` event and this file re-renders —
 * no page refresh needed.
 * ==================================================
 */

(() => {
  function qs(id) {
    return document.getElementById(id);
  }

  /*==================================================
    MONEY PARSING FALLBACK
    Orders created after this fix carry raw numeric totals
    (totals.totalValue). Older orders only have the formatted
    currency string — this best-effort parser recovers a number
    from it (handles Arabic-Indic digits + ar-EG grouping) so
    historical data still counts toward revenue.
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

  /*==================================================
    STATS
  ==================================================*/

  const REVENUE_EXCLUDED_STATUSES = new Set(["cancelled"]);

  function startOfMonth(d) {
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }

  function inRange(dateStr, start, end) {
    const d = new Date(dateStr);
    return d instanceof Date && !Number.isNaN(d.getTime()) && d >= start && d < end;
  }

  function pctChange(curr, prev) {
    if (prev <= 0) return curr > 0 ? 100 : 0;
    return ((curr - prev) / prev) * 100;
  }

  function computeStats(products, orders, customers) {
    const activeOrders = orders.filter((o) => !REVENUE_EXCLUDED_STATUSES.has(o.status));
    const revenue = activeOrders.reduce((sum, o) => sum + orderTotalValue(o), 0);

    const now = new Date();
    const thisMonthStart = startOfMonth(now);
    const lastMonthStart = new Date(thisMonthStart.getFullYear(), thisMonthStart.getMonth() - 1, 1);

    const thisMonthOrders = activeOrders.filter((o) => inRange(o.createdAt, thisMonthStart, now));
    const lastMonthOrders = activeOrders.filter((o) => inRange(o.createdAt, lastMonthStart, thisMonthStart));

    const thisMonthRevenue = thisMonthOrders.reduce((s, o) => s + orderTotalValue(o), 0);
    const lastMonthRevenue = lastMonthOrders.reduce((s, o) => s + orderTotalValue(o), 0);

    const thisMonthCustomers = customers.filter((c) => inRange(c.savedAt, thisMonthStart, now)).length;

    const outOfStock = products.filter((p) => p.stock != null && p.stock <= 0).length;
    const lowStock = products
      .filter((p) => p.stock != null && p.stock > 0 && p.stock <= 5)
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 5);

    const latestOrders = orders
      .slice()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5);

    const days = [];
    for (let i = 6; i >= 0; i -= 1) {
      days.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i));
    }
    const dailyRevenue = days.map((d) => {
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      const total = activeOrders
        .filter((o) => inRange(o.createdAt, d, next))
        .reduce((s, o) => s + orderTotalValue(o), 0);
      return { date: d, total };
    });

    return {
      revenue,
      revenueChangePct: pctChange(thisMonthRevenue, lastMonthRevenue),
      totalOrders: orders.length,
      ordersChangePct: pctChange(thisMonthOrders.length, lastMonthOrders.length),
      totalCustomers: customers.length,
      thisMonthCustomers,
      totalProducts: products.length,
      outOfStock,
      lowStock,
      latestOrders,
      dailyRevenue
    };
  }

  /*==================================================
    RENDER
  ==================================================*/

  function fmtMoney(n, formatter) {
    try {
      return formatter.format(n || 0);
    } catch {
      return String(Math.round(n || 0)) + " EGP";
    }
  }

  function fmtPct(n) {
    const sign = n > 0 ? "+" : "";
    return sign + n.toFixed(0) + "%";
  }

  function renderStats(stats, formatter) {
    const revEl = qs("statRevenue");
    if (revEl) revEl.textContent = fmtMoney(stats.revenue, formatter);

    const revChangeEl = qs("statRevenueChange");
    if (revChangeEl) {
      const isUp = stats.revenueChangePct >= 0;
      revChangeEl.classList.toggle("up", isUp);
      revChangeEl.innerHTML =
        '<i class="fa-solid fa-arrow-trend-' +
        (isUp ? "up" : "down") +
        '"></i> ' +
        fmtPct(stats.revenueChangePct) +
        " هذا الشهر";
    }

    const ordersEl = qs("statOrders");
    if (ordersEl) ordersEl.textContent = String(stats.totalOrders);

    const ordersChangeEl = qs("statOrdersChange");
    if (ordersChangeEl) {
      const isUp = stats.ordersChangePct >= 0;
      ordersChangeEl.classList.toggle("up", isUp);
      ordersChangeEl.innerHTML =
        '<i class="fa-solid fa-arrow-trend-' + (isUp ? "up" : "down") + '"></i> ' + fmtPct(stats.ordersChangePct);
    }

    const productsEl = qs("statProducts");
    if (productsEl) productsEl.textContent = String(stats.totalProducts);

    const productsChangeEl = qs("statProductsChange");
    if (productsChangeEl) productsChangeEl.textContent = stats.outOfStock + " Out of Stock";

    const customersEl = qs("statCustomers");
    if (customersEl) customersEl.textContent = String(stats.totalCustomers);

    const customersChangeEl = qs("statCustomersChange");
    if (customersChangeEl) customersChangeEl.textContent = "+" + stats.thisMonthCustomers + " New";
  }

  function renderLowStock(stats) {
    const host = qs("lowStockList");
    if (!host) return;
    host.innerHTML = "";

    if (!stats.lowStock.length) {
      const empty = document.createElement("div");
      empty.className = "stock-item";
      empty.innerHTML = "<span>مفيش منتجات بمخزون منخفض دلوقتي</span>";
      host.appendChild(empty);
      return;
    }

    stats.lowStock.forEach((p) => {
      const row = document.createElement("div");
      row.className = "stock-item";
      const badgeClass = p.stock <= 2 ? "danger" : "warning";
      const nameEl = document.createElement("span");
      nameEl.textContent = p.name;
      const badge = document.createElement("span");
      badge.className = "stock-badge " + badgeClass;
      badge.textContent = p.stock + " Left";
      row.appendChild(nameEl);
      row.appendChild(badge);
      host.appendChild(row);
    });
  }

  function renderLatestOrders(stats, formatter) {
    const host = qs("latestOrdersList");
    if (!host) return;
    host.innerHTML = "";

    if (!stats.latestOrders.length) {
      const empty = document.createElement("div");
      empty.className = "order-item";
      const meta = document.createElement("div");
      meta.innerHTML = "<h4>لا يوجد طلبات بعد</h4>";
      empty.appendChild(meta);
      host.appendChild(empty);
      return;
    }

    stats.latestOrders.forEach((order) => {
      const row = document.createElement("div");
      row.className = "order-item";

      const img = document.createElement("img");
      img.src = "../assets/images/mody.png";
      img.alt = "";

      const meta = document.createElement("div");
      const firstItemName = order.items?.[0]?.name || "";
      const extraCount = (order.items?.length || 0) - 1;
      const h4 = document.createElement("h4");
      h4.textContent = "#" + order.id;
      const span = document.createElement("span");
      span.textContent = firstItemName + (extraCount > 0 ? " +" + extraCount : "");
      meta.appendChild(h4);
      meta.appendChild(span);

      const strong = document.createElement("strong");
      strong.textContent = fmtMoney(orderTotalValue(order), formatter);

      row.appendChild(img);
      row.appendChild(meta);
      row.appendChild(strong);
      host.appendChild(row);
    });
  }

  function renderChart(stats, formatter) {
    const host = qs("revenueChart");
    if (!host) return;

    const max = Math.max(1, ...stats.dailyRevenue.map((d) => d.total));
    host.innerHTML = "";
    host.style.cssText =
      "display:flex;align-items:flex-end;gap:10px;height:100%;min-height:220px;width:100%;padding:12px 4px;box-sizing:border-box;";

    stats.dailyRevenue.forEach((d) => {
      const col = document.createElement("div");
      col.style.cssText =
        "flex:1;display:flex;flex-direction:column;align-items:center;gap:8px;height:100%;justify-content:flex-end;";

      const bar = document.createElement("div");
      const heightPct = Math.max(4, Math.round((d.total / max) * 100));
      bar.title = fmtMoney(d.total, formatter);
      bar.style.cssText =
        "width:100%;max-width:28px;height:" +
        heightPct +
        "%;background:var(--primary);border-radius:6px 6px 0 0;transition:height .3s ease;";

      const label = document.createElement("span");
      label.style.cssText = "font-size:11px;color:var(--text-muted);";
      label.textContent = d.date.toLocaleDateString("ar-EG", { weekday: "short" });

      col.appendChild(bar);
      col.appendChild(label);
      host.appendChild(col);
    });
  }

  /*==================================================
    INIT
  ==================================================*/

  function renderDashboard() {
    if (!window.Storefront) return;
    const config = Storefront.getConfig();
    const formatter = Storefront.moneyFormatter(config);
    const products = Storefront.loadProducts();
    const orders = Storefront.ordersLoad();
    const customers = typeof Storefront.customersLoad === "function" ? Storefront.customersLoad() : [];

    const stats = computeStats(products, orders, customers);
    renderStats(stats, formatter);
    renderLowStock(stats);
    renderLatestOrders(stats, formatter);
    renderChart(stats, formatter);
  }

  window.renderDashboard = renderDashboard;

  window.addEventListener("storefront:change", renderDashboard);

  function init() {
    renderDashboard();
    // Safety net: keeps "this month" / "today" style numbers accurate
    // even across midnight/month rollover with no new writes.
    window.setInterval(renderDashboard, 30000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();