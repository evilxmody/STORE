/**
 * ==================================================
 * MOODY STORE — ADMIN SIDEBAR
 * ==================================================
 * Was an empty stub. Works generically off whatever markup
 * exists on the current page — no-ops safely if an element
 * isn't present, so this is safe to load on every admin page
 * even though not all of them have the same controls yet.
 *
 * Persists collapsed state via Storefront.loadFromStorage /
 * saveToStorage (same generic API store-core.js already
 * exposes) — no raw localStorage, no new storage key scheme.
 * ==================================================
 */

function initSidebar() {
  if (document.body.dataset.sidebarWired === "true") return;
  document.body.dataset.sidebarWired = "true";

  function adminHref(file) {
    const path = window.location.pathname;
    return path.includes("/admin/") || path.includes("\\admin\\") ? file : "admin/" + file;
  }

  function createSidebar() {
    const navItems = [
      ["admin.html", "fa-chart-line", "Dashboard"],
      ["products.html", "fa-box", "Products"],
      ["orders.html", "fa-bag-shopping", "Orders"],
      ["customers.html", "fa-users", "Customers"],
      ["reviews.html", "fa-star", "Reviews"],
      ["coupons.html", "fa-ticket", "Coupons"],
      ["appearance.html", "fa-palette", "Appearance"],
      ["settings.html", "fa-gear", "Settings"]
    ];
    const aside = document.createElement("aside");
    aside.className = "sidebar";
    aside.innerHTML =
      '<div class="sidebar-logo"><img src="../assets/images/mody.png" alt="MOODY" loading="eager" decoding="async"><div><h2>MOODY</h2><span>Admin Panel</span></div></div>' +
      '<nav class="sidebar-nav">' +
      navItems
        .map(
          ([file, icon, label]) =>
            '<a href="' +
            adminHref(file) +
            '" class="nav-item"><i class="fa-solid ' +
            icon +
            '"></i>' +
            label +
            "</a>"
        )
        .join("") +
      "</nav>";
    document.body.prepend(aside);
    return aside;
  }

  function createToggle() {
    const button = document.createElement("button");
    button.className = "menu-toggle";
    button.id = "menuToggle";
    button.type = "button";
    button.setAttribute("aria-label", "Toggle menu");
    button.setAttribute("aria-expanded", "false");
    button.innerHTML = '<i class="fa-solid fa-bars"></i>';
    document.body.prepend(button);
    return button;
  }

  let sidebar = document.querySelector(".sidebar");
  if (!sidebar && document.querySelector(".orders-page, .customers-page, .coupons-page, .reviews-page, .appearance-page")) {
    sidebar = createSidebar();
  }

  let toggleBtn = document.getElementById("menuToggle");
  if (!toggleBtn && sidebar) toggleBtn = createToggle();

  const collapseBtn = document.getElementById("sidebarCollapseToggle");
  if (!sidebar) return;
  if (!sidebar.id) sidebar.id = "mobileSidebar";
  toggleBtn?.setAttribute("aria-controls", sidebar.id);

  /*==================================================
    MOBILE OVERLAY (created once, reused)
  ==================================================*/

  let overlay = document.querySelector(".sidebar-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "sidebar-overlay";
    overlay.hidden = true;
    document.body.appendChild(overlay);
  }

  function setMobileOpen(isOpen) {
    sidebar.classList.toggle("active", isOpen);
    if (isOpen) overlay.hidden = false;
    overlay.classList.toggle("active", isOpen);
    document.body.classList.toggle("sidebar-open", isOpen);
    toggleBtn?.setAttribute("aria-expanded", String(isOpen));
    document.body.style.overflow = isOpen ? "hidden" : "";
    if (!isOpen) {
      window.setTimeout(() => {
        if (!sidebar.classList.contains("active")) overlay.hidden = true;
      }, 320);
    }
  }

  toggleBtn?.addEventListener("click", () => {
    setMobileOpen(!sidebar.classList.contains("active"));
  });

  overlay.addEventListener("click", () => setMobileOpen(false));

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && sidebar.classList.contains("active")) setMobileOpen(false);
  });

  document.addEventListener("click", (e) => {
    if (!sidebar.classList.contains("active")) return;
    if (sidebar.contains(e.target) || e.target === toggleBtn || toggleBtn?.contains(e.target)) return;
    setMobileOpen(false);
  });

  /*==================================================
    DESKTOP COLLAPSE (only if a trigger exists on the page)
  ==================================================*/

  const COLLAPSE_KEY = "storefront_sidebar_collapsed_v1";

  function applyCollapsed(collapsed) {
    sidebar.classList.toggle("collapsed", collapsed);
  }

  if (collapseBtn && window.Storefront) {
    const stored = Storefront.loadFromStorage(COLLAPSE_KEY);
    applyCollapsed(stored === "true");

    collapseBtn.addEventListener("click", () => {
      const next = !sidebar.classList.contains("collapsed");
      applyCollapsed(next);
      Storefront.saveToStorage(COLLAPSE_KEY, String(next));
    });
  }

  /*==================================================
    ACTIVE PAGE HIGHLIGHT
  ==================================================*/

  const currentFile = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
  sidebar.querySelectorAll(".nav-item[href]").forEach((link) => {
    const linkFile = link.getAttribute("href").split("/").pop().toLowerCase();
    link.classList.toggle("active", linkFile === currentFile);
    link.addEventListener("click", () => setMobileOpen(false));
  });

  const nav = sidebar.querySelector(".sidebar-nav");
  const logo = sidebar.querySelector(".sidebar-logo");
  if (nav && logo && !sidebar.querySelector(".sidebar-nav-toggle")) {
    const navToggle = document.createElement("button");
    navToggle.type = "button";
    navToggle.className = "sidebar-nav-toggle";
    navToggle.setAttribute("aria-expanded", "true");
    navToggle.innerHTML = '<span>Navigation</span><i class="fa-solid fa-chevron-up"></i>';
    logo.insertAdjacentElement("afterend", navToggle);
    navToggle.addEventListener("click", () => {
      const collapsed = sidebar.classList.toggle("nav-collapsed");
      navToggle.setAttribute("aria-expanded", String(!collapsed));
    });
  }
}

document.addEventListener("DOMContentLoaded", initSidebar);