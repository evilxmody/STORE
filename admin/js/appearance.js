/**
 * ==================================================
 * MOODY STORE — ADMIN APPEARANCE (live)
 * ==================================================
 * Everything here persists through Storefront.configSave(),
 * the same config object every storefront page reads via
 * Storefront.getConfig(). No private storage key.
 *
 * What's genuinely live today:
 *  - Store name / tagline -> Storefront.hydrateBrand() reads
 *    getConfig().name on every page.
 *  - Dark/light mode -> Storefront.setTheme() (already global).
 *  - Colors / font / logo -> reflected instantly in this page's
 *    own "Live Preview" panel, and saved for the storefront to
 *    read once its stylesheet consumes these config fields.
 * ==================================================
 */

(() => {
  function qs(id) {
    return document.getElementById(id);
  }

  const THEME_PRESET_IDS = ["themePresetBurgundy", "themePresetBlack", "themePresetWhite", "themePresetGlass"];

  /*==================================================
    LIVE PREVIEW
  ==================================================*/

  function applyPreview(values) {
    const body = qs("previewBrowserBody");
    if (body) {
      body.style.background = values.background;
      body.style.color = values.text;
      body.style.fontFamily = values.fontFamily + ", sans-serif";
    }
    const hero = qs("previewHero");
    if (hero) {
      const btn = hero.querySelector("button");
      if (btn) {
        btn.style.background = values.primary;
        btn.style.color = "#fff";
        btn.style.border = "none";
        btn.style.borderRadius = values.radius + "px";
      }
    }
    const logo = qs("previewLogo");
    if (logo) {
      logo.style.color = values.primary;
      logo.textContent = (values.storeName || "MOODY").split(" ")[0].toUpperCase();
    }
  }

  function readFormValues() {
    return {
      storeName: qs("storeNameInput")?.value || "",
      tagline: qs("storeTaglineInput")?.value || "",
      primary: qs("colorPrimaryInput")?.value || "#8B1E3F",
      secondary: qs("colorSecondaryInput")?.value || "#111111",
      background: qs("colorBackgroundInput")?.value || "#0B0B0D",
      text: qs("colorTextInput")?.value || "#FFFFFF",
      fontFamily: qs("fontFamilySelect")?.value || "Inter",
      fontSize: Number(qs("fontSizeInput")?.value || 16),
      radius: Number(qs("radiusInput")?.value || 18),
      shadow: Number(qs("shadowInput")?.value || 50),
      darkMode: !!qs("darkModeToggle")?.checked,
      layoutWidth: qs("layoutWidthSelect")?.value || "full",
      animationLevel: qs("animationLevelSelect")?.value || "Normal",
      homepage: {
        hero: !!qs("toggleHeroSection")?.checked,
        collections: !!qs("toggleCollectionsSection")?.checked,
        reviews: !!qs("toggleReviewsSection")?.checked,
        newsletter: !!qs("toggleNewsletterSection")?.checked
      }
    };
  }

  /*==================================================
    LOAD FORM FROM SAVED CONFIG
  ==================================================*/

  function loadForm() {
    const config = Storefront.getConfig();
    const theme = config.theme || {};

    if (qs("storeNameInput")) qs("storeNameInput").value = config.name || "";
    if (qs("storeTaglineInput")) qs("storeTaglineInput").value = config.tagline || "";
    if (qs("colorPrimaryInput")) qs("colorPrimaryInput").value = theme.primary || "#8B1E3F";
    if (qs("colorSecondaryInput")) qs("colorSecondaryInput").value = theme.secondary || "#111111";
    if (qs("colorBackgroundInput")) qs("colorBackgroundInput").value = theme.background || "#0B0B0D";
    if (qs("colorTextInput")) qs("colorTextInput").value = theme.text || "#FFFFFF";
    if (qs("fontFamilySelect")) qs("fontFamilySelect").value = theme.fontFamily || "Inter";
    if (qs("fontSizeInput")) qs("fontSizeInput").value = theme.fontSize || 16;
    if (qs("radiusInput")) qs("radiusInput").value = theme.radius ?? 18;
    if (qs("shadowInput")) qs("shadowInput").value = theme.shadow ?? 50;
    if (qs("darkModeToggle")) qs("darkModeToggle").checked = theme.darkMode !== false;
    if (qs("layoutWidthSelect")) qs("layoutWidthSelect").value = theme.layoutWidth || "full";
    if (qs("animationLevelSelect")) qs("animationLevelSelect").value = theme.animationLevel || "Normal";

    const hp = theme.homepage || {};
    if (qs("toggleHeroSection")) qs("toggleHeroSection").checked = hp.hero !== false;
    if (qs("toggleCollectionsSection")) qs("toggleCollectionsSection").checked = hp.collections !== false;
    if (qs("toggleReviewsSection")) qs("toggleReviewsSection").checked = hp.reviews !== false;
    if (qs("toggleNewsletterSection")) qs("toggleNewsletterSection").checked = hp.newsletter !== false;

    if (qs("logoUploadStatus")) qs("logoUploadStatus").textContent = config.logoUrl ? "Logo uploaded" : "PNG / SVG Recommended";
    if (qs("faviconUploadStatus")) qs("faviconUploadStatus").textContent = config.faviconUrl ? "Favicon uploaded" : "32 × 32 PNG";
    if (qs("heroBannerUploadStatus")) qs("heroBannerUploadStatus").textContent = config.heroBannerUrl ? "Banner uploaded" : "1920 × 1080";
    if (qs("heroVideoUploadStatus")) qs("heroVideoUploadStatus").textContent = config.heroVideoUrl ? "Video uploaded" : "Background Intro Video";

    THEME_PRESET_IDS.forEach((id) => qs(id)?.classList.toggle("active", theme.preset === qs(id)?.dataset.preset));

    updateOverview(config, theme);
    applyPreview(readFormValues());
  }

  function updateOverview(config, theme) {
    const set = (id, v) => { const el = qs(id); if (el) el.textContent = String(v); };
    set("statCurrentTheme", theme.presetLabel || "Custom");
    set("statMainColor", theme.primary || "#8B1E3F");
    set("statFont", theme.fontFamily || "Inter");
    set("statMode", theme.darkMode !== false ? "Dark" : "Light");
  }

  /*==================================================
    SAVE
  ==================================================*/

  let pendingLogoDataUrl = null;
  let pendingFaviconDataUrl = null;
  let pendingHeroBannerDataUrl = null;
  let pendingHeroVideoDataUrl = null;

  /** Wires a "click box to choose a file" upload control (button or whole drop-zone). */
  function wireFileUpload(triggerId, fileInputId, statusId, onLoaded) {
    const trigger = qs(triggerId);
    const input = qs(fileInputId);
    if (!trigger || !input) return;

    trigger.addEventListener("click", (e) => {
      if (e.target !== input) input.click();
    });

    input.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        onLoaded(reader.result);
        if (qs(statusId)) qs(statusId).textContent = "Selected: " + file.name;
      };
      reader.readAsDataURL(file);
    });
  }

  function save() {
    const v = readFormValues();
    const payload = {
      name: v.storeName,
      tagline: v.tagline,
      theme: {
        primary: v.primary,
        secondary: v.secondary,
        background: v.background,
        text: v.text,
        fontFamily: v.fontFamily,
        fontSize: v.fontSize,
        radius: v.radius,
        shadow: v.shadow,
        darkMode: v.darkMode,
        layoutWidth: v.layoutWidth,
        animationLevel: v.animationLevel,
        homepage: v.homepage,
        preset: THEME_PRESET_IDS.map((id) => qs(id)).find((el) => el?.classList.contains("active"))?.dataset.preset || null
      }
    };
    if (pendingLogoDataUrl) payload.logoUrl = pendingLogoDataUrl;
    if (pendingFaviconDataUrl) payload.faviconUrl = pendingFaviconDataUrl;
    if (pendingHeroBannerDataUrl) payload.heroBannerUrl = pendingHeroBannerDataUrl;
    if (pendingHeroVideoDataUrl) payload.heroVideoUrl = pendingHeroVideoDataUrl;

    Storefront.configSave(payload);
    window.dispatchEvent(new CustomEvent("storefront:change"));
    Storefront.setTheme(v.darkMode ? "dark" : "light");
    Storefront.toast?.("تم الحفظ", "تم حفظ إعدادات المظهر");
  }

  /*==================================================
    WIRING
  ==================================================*/

  function init() {
    if (!window.Storefront) return;
    loadForm();

    document
      .querySelectorAll(
        "#colorPrimaryInput,#colorSecondaryInput,#colorBackgroundInput,#colorTextInput,#fontFamilySelect,#fontSizeInput,#radiusInput,#shadowInput,#storeNameInput"
      )
      .forEach((el) => el.addEventListener("input", () => applyPreview(readFormValues())));

    qs("darkModeToggle")?.addEventListener("change", (e) => {
      Storefront.setTheme(e.target.checked ? "dark" : "light");
    });

    THEME_PRESET_IDS.forEach((id) => {
      qs(id)?.addEventListener("click", () => {
        const btn = qs(id);
        THEME_PRESET_IDS.forEach((otherId) => qs(otherId)?.classList.toggle("active", otherId === id));
        if (qs("colorPrimaryInput")) qs("colorPrimaryInput").value = btn.dataset.primary;
        if (qs("colorBackgroundInput")) qs("colorBackgroundInput").value = btn.dataset.bg;
        if (qs("colorTextInput")) qs("colorTextInput").value = btn.dataset.text;
        if (qs("darkModeToggle")) qs("darkModeToggle").checked = btn.dataset.mode === "dark";
        applyPreview(readFormValues());
      });
    });

    qs("logoChooseBtn")?.addEventListener("click", () => qs("logoFileInput")?.click());
    qs("logoFileInput")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        pendingLogoDataUrl = reader.result;
        if (qs("logoUploadStatus")) qs("logoUploadStatus").textContent = "Selected: " + file.name;
      };
      reader.readAsDataURL(file);
    });

    wireFileUpload("faviconChooseBtn", "faviconFileInput", "faviconUploadStatus", (dataUrl) => {
      pendingFaviconDataUrl = dataUrl;
    });
    wireFileUpload("heroBannerUploadBox", "heroBannerFileInput", "heroBannerUploadStatus", (dataUrl) => {
      pendingHeroBannerDataUrl = dataUrl;
    });
    wireFileUpload("heroVideoUploadBox", "heroVideoFileInput", "heroVideoUploadStatus", (dataUrl) => {
      pendingHeroVideoDataUrl = dataUrl;
    });

    qs("importThemeBtn")?.addEventListener("click", () => qs("importThemeFile")?.click());
    qs("importThemeFile")?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          Storefront.configSave(parsed);
          window.dispatchEvent(new CustomEvent("storefront:change"));
          loadForm();
          Storefront.toast?.("تم الاستيراد", "تم استيراد إعدادات المظهر");
        } catch {
          window.alert("Invalid theme file.");
        }
      };
      reader.readAsText(file);
    });

    qs("exportThemeBtn")?.addEventListener("click", () => {
      const config = Storefront.getConfig();
      const blob = new Blob([JSON.stringify({ theme: config.theme, logoUrl: config.logoUrl }, null, 2)], {
        type: "application/json"
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "moody-store-theme-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    });

    document.querySelectorAll(".appearance-save-btn").forEach((btn) => btn.addEventListener("click", save));

    qs("appearanceResetBtn")?.addEventListener("click", () => {
      if (!window.confirm("Reset appearance to default?")) return;
      Storefront.configReset();
      pendingLogoDataUrl = null;
      pendingFaviconDataUrl = null;
      pendingHeroBannerDataUrl = null;
      pendingHeroVideoDataUrl = null;
      loadForm();
    });

    window.addEventListener("storefront:change", (e) => {
      if (e.detail?.kind === "config") loadForm();
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();