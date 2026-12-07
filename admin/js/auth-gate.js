/**
 * ==================================================
 * MOODY STORE — ADMIN LOGIN GATE
 * ==================================================
 */
(() => {
  const AUTH_KEY = "moody_admin_auth";

  function isAuthed() {
    try {
      return sessionStorage.getItem(AUTH_KEY) === "1";
    } catch {
      return false;
    }
  }

  function setAuthed() {
    try {
      sessionStorage.setItem(AUTH_KEY, "1");
    } catch {}
  }

  function getAdminPassword() {
    if (window.Storefront && typeof Storefront.getConfig === "function") {
      return Storefront.getConfig().adminPassword || "";
    }
    return (window.STORE_CONFIG && window.STORE_CONFIG.adminPassword) || "";
  }

  function unlock(overlay) {
    setAuthed();
    document.documentElement.classList.remove("admin-locked");
    overlay.classList.add("is-leaving");
    window.setTimeout(() => overlay.remove(), 250);
  }

  function buildGate() {
    const overlay = document.createElement("div");
    overlay.className = "admin-auth-gate";
    overlay.id = "adminAuthGate";
    overlay.innerHTML = `
      <div class="admin-auth-card">
        <img src="../assets/images/emody.png" alt="MOODY" class="admin-auth-logo">
        <h2>MOODY <span>Admin</span></h2>
        <p>ادخل كلمة المرور للدخول إلى لوحة التحكم</p>

        <form id="adminAuthForm" class="admin-auth-form" autocomplete="off">
          <div class="admin-auth-field">
            <i class="fa-solid fa-lock"></i>
            <input type="password" id="adminAuthPassword" placeholder="كلمة المرور" required>
            <button type="button" id="adminAuthToggle" class="admin-auth-toggle" aria-label="Show password">
              <i class="fa-solid fa-eye"></i>
            </button>
          </div>
          <p class="admin-auth-error" id="adminAuthError" hidden>كلمة المرور غير صحيحة</p>
          <button type="submit" class="admin-auth-submit">دخول</button>
        </form>
      </div>
    `;
    document.body.appendChild(overlay);

    const card = overlay.querySelector(".admin-auth-card");
    const form = overlay.querySelector("#adminAuthForm");
    const input = overlay.querySelector("#adminAuthPassword");
    const error = overlay.querySelector("#adminAuthError");
    const toggle = overlay.querySelector("#adminAuthToggle");

    toggle.addEventListener("click", () => {
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      toggle.innerHTML = showing
        ? '<i class="fa-solid fa-eye"></i>'
        : '<i class="fa-solid fa-eye-slash"></i>';
    });

    form.addEventListener("submit", e => {
      e.preventDefault();
      const value = input.value.trim();
      const expected = String(getAdminPassword() || "");

      if (expected && value === expected) {
        unlock(overlay);
        return;
      }

      error.hidden = false;
      card.classList.remove("shake");
      void card.offsetWidth;
      card.classList.add("shake");
      input.value = "";
      input.focus();
    });

    window.requestAnimationFrame(() => input.focus());
  }

  function init() {
    if (isAuthed()) return;
    document.documentElement.classList.add("admin-locked");
    buildGate();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
