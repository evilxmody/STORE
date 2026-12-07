/**
 * ==================================================
 * MOODY STORE — GITHUB SYNC
 * ==================================================
 * Ported from the project's original admin.js GitHub Sync
 * implementation (same GitHub Contents API calls, same
 * base64 push/pull logic, same store-data.js generation
 * format). Adapted only where required to go through the
 * current Storefront API (Storefront.loadProducts/getConfig
 * on publish, Storefront.productsSave/configSave on pull —
 * these already dispatch storefront:change, so a pull updates
 * the whole site live, same as every other write in this app).
 *
 * No new storage system: GitHub connection settings persist
 * via Storefront.loadFromStorage/saveToStorage, same generic
 * API every other page already uses.
 * ==================================================
 */

(() => {
  function qs(id) {
    return document.getElementById(id);
  }

  const GITHUB_SETTINGS_KEY = "moody_store_github_sync_v1";

  /*==================================================
    SETTINGS
  ==================================================*/

  function inferGithubDefaults() {
    const host = window.location.hostname;
    const firstPathPart = window.location.pathname.split("/").filter(Boolean)[0] || "";
    const pathRepo = firstPathPart && !firstPathPart.includes(".") ? firstPathPart : "moody-store";
    const owner = host.endsWith(".github.io") ? host.replace(".github.io", "") : "";
    return { owner, repo: pathRepo, branch: "main", dataPath: "js/store-data.js", token: "" };
  }

  function readGithubSettings() {
    const defaults = inferGithubDefaults();
    const stored = Storefront.safeJsonParse(Storefront.loadFromStorage(GITHUB_SETTINGS_KEY) || "null", null);
    return {
      owner: String(stored?.owner || defaults.owner || "").trim(),
      repo: String(stored?.repo || defaults.repo || "").trim(),
      branch: String(stored?.branch || defaults.branch || "main").trim(),
      dataPath: String(stored?.dataPath || defaults.dataPath || "js/store-data.js").trim(),
      token: String(stored?.token || "").trim()
    };
  }

  function saveGithubSettings(settings) {
    Storefront.saveToStorage(GITHUB_SETTINGS_KEY, JSON.stringify(settings));
  }

  function fillGithubSettingsForm() {
    const settings = readGithubSettings();
    const fields = {
      githubOwner: settings.owner,
      githubRepo: settings.repo,
      githubBranch: settings.branch,
      githubDataPath: settings.dataPath,
      githubToken: settings.token
    };
    Object.entries(fields).forEach(([id, value]) => {
      const el = qs(id);
      if (el) el.value = value;
    });
  }

  function collectGithubSettingsFromForm() {
    return {
      owner: String(qs("githubOwner")?.value || "").trim(),
      repo: String(qs("githubRepo")?.value || "").trim(),
      branch: String(qs("githubBranch")?.value || "main").trim(),
      dataPath: String(qs("githubDataPath")?.value || "js/store-data.js").trim(),
      token: String(qs("githubToken")?.value || "").trim()
    };
  }

  function requireGithubSettings() {
    const settings = collectGithubSettingsFromForm();
    if (!settings.owner || !settings.repo || !settings.branch || !settings.dataPath || !settings.token) {
      Storefront.toast("بيانات GitHub ناقصة", "املأ Owner / Repo / Branch / Token");
      return null;
    }
    saveGithubSettings(settings);
    return settings;
  }

  /*==================================================
    GITHUB CONTENTS API
  ==================================================*/

  function githubContentUrl(settings, path) {
    const cleanPath = String(path || settings.dataPath)
      .replace(/^\/+/, "")
      .split("/")
      .map(encodeURIComponent)
      .join("/");
    return (
      "https://api.github.com/repos/" +
      encodeURIComponent(settings.owner) +
      "/" +
      encodeURIComponent(settings.repo) +
      "/contents/" +
      cleanPath
    );
  }

  function githubHeaders(settings) {
    return {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + settings.token,
      "X-GitHub-Api-Version": "2022-11-28"
    };
  }

  function toBase64Utf8(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    bytes.forEach((byte) => {
      binary += String.fromCharCode(byte);
    });
    return btoa(binary);
  }

  function fromBase64Utf8(text) {
    const binary = atob(String(text || "").replace(/\s/g, ""));
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  async function githubGetFile(settings, path) {
    const url = githubContentUrl(settings, path) + "?ref=" + encodeURIComponent(settings.branch);
    const res = await fetch(url, { headers: githubHeaders(settings) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error("GitHub GET failed: " + res.status);
    return res.json();
  }

  async function githubPutFile(settings, path, content, message) {
    const current = await githubGetFile(settings, path);
    const body = {
      message,
      content: toBase64Utf8(content),
      branch: settings.branch
    };
    if (current?.sha) body.sha = current.sha;

    const res = await fetch(githubContentUrl(settings, path), {
      method: "PUT",
      headers: { ...githubHeaders(settings), "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error("GitHub PUT failed: " + res.status + " " + text.slice(0, 180));
    }
    return res.json();
  }

  async function githubPutBase64File(settings, path, base64Content, message) {
    const current = await githubGetFile(settings, path);
    const body = {
      message,
      content: String(base64Content || ""),
      branch: settings.branch
    };
    if (current?.sha) body.sha = current.sha;

    const res = await fetch(githubContentUrl(settings, path), {
      method: "PUT",
      headers: { ...githubHeaders(settings), "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error("GitHub image upload failed: " + res.status + " " + text.slice(0, 180));
    }
    return res.json();
  }

  /*==================================================
    STORE-DATA.JS SERIALIZATION (same format as before)
  ==================================================*/

  function buildStoreDataJs(config, products) {
    return (
      "window.STORE_CONFIG = " +
      JSON.stringify(config, null, 2) +
      ";\n\n" +
      "window.STORE_PRODUCTS = " +
      JSON.stringify(products, null, 2) +
      ";\n"
    );
  }

  function parseStoreDataJs(code) {
    const scope = {};
    Function("window", String(code || "") + "\nreturn window;")(scope);
    return {
      config: scope.STORE_CONFIG || {},
      products: Array.isArray(scope.STORE_PRODUCTS) ? scope.STORE_PRODUCTS : []
    };
  }

  /*==================================================
    IMAGE SYNC (data-URL images pushed as real repo files)
  ==================================================*/

  function safeFilename(name) {
    const ext = String(name || "image.jpg").split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const base =
      String(name || "product")
        .replace(/\.[^.]+$/, "")
        .trim()
        .replace(/\s+/g, "-")
        .replace(/[^a-zA-Z0-9._-]/g, "")
        .slice(0, 44) || "product";
    return Date.now().toString(36) + "-" + Math.random().toString(16).slice(2, 6) + "-" + base + "." + ext;
  }

  /** Pushes any data:-URL product images as real files, returns products with those images replaced by repo paths. */
  async function syncProductImages(settings, products) {
    const updated = [];
    for (const product of products) {
      const images = Array.isArray(product.images) ? product.images : [];
      const nextImages = [];
      for (const img of images) {
        if (typeof img === "string" && img.startsWith("data:")) {
          const path = "assets/products/" + safeFilename(product.sku || product.name || "product");
          const base64 = img.split(",")[1] || "";
          await githubPutBase64File(settings, path, base64, "Sync image for " + (product.name || product.id));
          nextImages.push(path);
        } else {
          nextImages.push(img);
        }
      }
      updated.push({ ...product, images: nextImages });
    }
    return updated;
  }

  /*==================================================
    PUBLISH / PULL
  ==================================================*/

  async function publishToGithub() {
    const settings = requireGithubSettings();
    if (!settings) return;

    const btn = qs("publishGithub");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "جاري النشر...";
    }

    try {
      const config = Storefront.getConfig();
      let products = Storefront.loadProducts();
      products = await syncProductImages(settings, products);

      const js = buildStoreDataJs(config, products);
      await githubPutFile(settings, settings.dataPath, js, "Update store data from admin");

      // Reflect any data-URL -> repo-path swaps locally too, so this device
      // matches what was just published.
      Storefront.productsSave(products);

      Storefront.toast("اتنشر على GitHub", settings.dataPath);
    } catch (err) {
      Storefront.toast("فشل النشر", err.message || String(err));
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Publish to GitHub";
      }
    }
  }

  async function pullFromGithub() {
    const settings = requireGithubSettings();
    if (!settings) return;

    const btn = qs("loadGithubData");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "جاري التحميل...";
    }

    try {
      const file = await githubGetFile(settings, settings.dataPath);
      if (!file) {
        Storefront.toast("مفيش ملف", settings.dataPath + " مش موجود في الريبو");
        return;
      }
      const code = fromBase64Utf8(file.content);
      const { config, products } = parseStoreDataJs(code);

      // No duplicate products / no data loss: productsSave replaces the
      // full list from the pulled source of truth, preserving every
      // existing id exactly as GitHub has it.
      Storefront.productsSave(products);
      Storefront.configSave(config);

      Storefront.toast("اتحمل من GitHub", products.length + " منتج");
    } catch (err) {
      Storefront.toast("فشل التحميل", err.message || String(err));
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Pull from GitHub";
      }
    }
  }

  /*==================================================
    INIT
  ==================================================*/

  function init() {
    if (!window.Storefront) return;
    fillGithubSettingsForm();

    qs("saveGithubSettings")?.addEventListener("click", () => {
      const settings = requireGithubSettings();
      if (settings) Storefront.toast("تم الحفظ", "بيانات ربط GitHub اتحفظت");
    });

    qs("publishGithub")?.addEventListener("click", publishToGithub);
    qs("loadGithubData")?.addEventListener("click", pullFromGithub);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
