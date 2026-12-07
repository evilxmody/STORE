/**
 * ==================================================
 * MOODY STORE — ADMIN SETTINGS (live)
 * ==================================================
 * Everything persists through Storefront.configSave().
 *
 * Genuinely live today (other real code already reads these):
 *  - Currency -> Storefront.moneyFormatter(config) uses config.currency
 *    on every page that formats a price.
 *  - Shipping cost / free-shipping threshold -> Storefront.shippingFee()
 *    already reads config.shipping.flatFee / freeOver.
 *  - Payment method toggles -> checkout.js hides disabled payment
 *    options (see the "storefront:change" handling added there).
 * Everything else (store info, notifications, security flags, SEO,
 * social links, maintenance mode) is saved/loaded for real, ready
 * for other pages to read once they need it — no fake data, no
 * placeholder values invented here.
 * ==================================================
 */

(() => {
  function qs(id) {
    return document.getElementById(id);
  }

  function val(id) {
    return qs(id)?.value ?? "";
  }

  function checked(id) {
    return !!qs(id)?.checked;
  }

  /*==================================================
    LOAD
  ==================================================*/

  function loadForm() {
    const config = Storefront.getConfig();
    const payment = config.payment || {};
    const notif = config.notifications || {};
    const security = config.security || {};
    const seo = config.seo || {};
    const social = config.social || {};

    if (qs("settingStoreName")) qs("settingStoreName").value = config.name || "";
    if (qs("settingStoreEmail")) qs("settingStoreEmail").value = config.email || "";
    if (qs("settingStorePhone")) qs("settingStorePhone").value = config.whatsappPhone || "";
    if (qs("settingStoreWebsite")) qs("settingStoreWebsite").value = config.website || "";
    if (qs("settingStoreAddress")) qs("settingStoreAddress").value = config.address || "";

    if (qs("settingLanguage")) qs("settingLanguage").value = config.language || "en";
    if (qs("settingCurrency")) qs("settingCurrency").value = config.currency || "EGP";

    if (qs("paymentCodToggle")) qs("paymentCodToggle").checked = payment.cod !== false;
    if (qs("paymentVodafoneToggle")) qs("paymentVodafoneToggle").checked = payment.vodafone !== false;
    if (qs("paymentInstapayToggle")) qs("paymentInstapayToggle").checked = payment.instapay !== false;

    if (qs("settingShippingCost")) qs("settingShippingCost").value = config.shipping?.flatFee ?? 80;
    if (qs("settingFreeShippingOver")) qs("settingFreeShippingOver").value = config.shipping?.freeOver ?? 1000;
    if (qs("settingProcessingTime")) qs("settingProcessingTime").value = config.processingTime || "1 - 2 Days";
    if (qs("settingDeliveryTime")) qs("settingDeliveryTime").value = config.deliveryTime || "2 - 5 Days";

    if (qs("notifyNewOrders")) qs("notifyNewOrders").checked = notif.newOrders !== false;
    if (qs("notifyLowStock")) qs("notifyLowStock").checked = notif.lowStock !== false;
    if (qs("notifyReviews")) qs("notifyReviews").checked = !!notif.reviews;

    if (qs("security2fa")) qs("security2fa").checked = !!security.twoFactor;
    if (qs("securityLoginAlerts")) qs("securityLoginAlerts").checked = security.loginAlerts !== false;
    if (qs("securitySessionTimeout")) qs("securitySessionTimeout").checked = !!security.sessionTimeout;

    if (qs("seoMetaTitle")) qs("seoMetaTitle").value = seo.metaTitle || config.name || "";
    if (qs("seoMetaKeywords")) qs("seoMetaKeywords").value = seo.metaKeywords || "";
    if (qs("seoMetaDescription")) qs("seoMetaDescription").value = seo.metaDescription || "";

    if (qs("settingApiKey")) qs("settingApiKey").value = config.apiKey || "";
    if (qs("settingWebhookUrl")) qs("settingWebhookUrl").value = config.webhookUrl || "";

    if (qs("socialInstagram")) qs("socialInstagram").value = social.instagram || "";
    if (qs("socialFacebook")) qs("socialFacebook").value = social.facebook || "";
    if (qs("socialTiktok")) qs("socialTiktok").value = social.tiktok || "";
    if (qs("socialTwitter")) qs("socialTwitter").value = social.twitter || "";

    if (qs("maintenanceModeToggle")) qs("maintenanceModeToggle").checked = !!config.maintenanceMode;
  }

  /*==================================================
    SAVE
  ==================================================*/

  function save() {
    const payload = {
      name: val("settingStoreName"),
      email: val("settingStoreEmail"),
      whatsappPhone: val("settingStorePhone"),
      website: val("settingStoreWebsite"),
      address: val("settingStoreAddress"),

      language: val("settingLanguage"),
      currency: val("settingCurrency"),

      payment: {
        cod: checked("paymentCodToggle"),
        vodafone: checked("paymentVodafoneToggle"),
        instapay: checked("paymentInstapayToggle")
      },

      shipping: {
        flatFee: Number(val("settingShippingCost") || 0),
        freeOver: Number(val("settingFreeShippingOver") || 0)
      },
      processingTime: val("settingProcessingTime"),
      deliveryTime: val("settingDeliveryTime"),

      notifications: {
        newOrders: checked("notifyNewOrders"),
        lowStock: checked("notifyLowStock"),
        reviews: checked("notifyReviews")
      },

      security: {
        twoFactor: checked("security2fa"),
        loginAlerts: checked("securityLoginAlerts"),
        sessionTimeout: checked("securitySessionTimeout")
      },

      seo: {
        metaTitle: val("seoMetaTitle"),
        metaKeywords: val("seoMetaKeywords"),
        metaDescription: val("seoMetaDescription")
      },

      apiKey: val("settingApiKey"),
      webhookUrl: val("settingWebhookUrl"),

      social: {
        instagram: val("socialInstagram"),
        facebook: val("socialFacebook"),
        tiktok: val("socialTiktok"),
        twitter: val("socialTwitter")
      },

      maintenanceMode: checked("maintenanceModeToggle")
    };

    Storefront.configSave(payload);
    window.dispatchEvent(new CustomEvent("storefront:change"));
    Storefront.toast?.("تم الحفظ", "تم حفظ إعدادات المتجر");
  }

  /*==================================================
    EXPORT / IMPORT
  ==================================================*/

  function exportSettings() {
    const config = Storefront.getConfig();
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "moody-store-settings-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function importSettings(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        Storefront.configSave(parsed);
        window.dispatchEvent(new CustomEvent("storefront:change"));
        loadForm();
        Storefront.toast?.("تم الاستيراد", "تم استيراد إعدادات المتجر");
      } catch {
        window.alert("Invalid settings file.");
      }
    };
    reader.readAsText(file);
  }

  /*==================================================
    WIRING
  ==================================================*/

  function init() {
    if (!window.Storefront) return;
    loadForm();

    document.querySelectorAll(".settings-save-btn").forEach((btn) => btn.addEventListener("click", save));

    qs("settingsResetBtn")?.addEventListener("click", () => {
      if (!window.confirm("Reset all settings to default?")) return;
      Storefront.configReset();
      loadForm();
    });
    qs("dangerResetSettingsBtn")?.addEventListener("click", () => {
      if (!window.confirm("This will reset ALL store settings. Continue?")) return;
      Storefront.configReset();
      loadForm();
    });

    qs("settingsExportBtn")?.addEventListener("click", exportSettings);
    qs("settingsExportBtn2")?.addEventListener("click", exportSettings);

    qs("settingsImportBtn")?.addEventListener("click", () => qs("settingsImportFile")?.click());
    qs("settingsImportBtn2")?.addEventListener("click", () => qs("settingsImportFile2")?.click());
    qs("settingsImportFile")?.addEventListener("change", (e) => importSettings(e.target.files?.[0]));
    qs("settingsImportFile2")?.addEventListener("change", (e) => importSettings(e.target.files?.[0]));

    window.addEventListener("storefront:change", (e) => {
      if (e.detail?.kind === "config") loadForm();
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();