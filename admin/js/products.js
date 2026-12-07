/**
 * ==================================================
 * MOODY STORE — ADMIN PRODUCTS (live)
 * ==================================================
 * Reads/writes only through Storefront.loadProducts /
 * productUpsert / productDelete / productDuplicate.
 * No private storage key.
 * ==================================================
 */

(() => {
  function qs(id) {
    return document.getElementById(id);
  }

  const state = { search: "", category: "", status: "", page: 1 };
  const PAGE_SIZE = 10;
  let editingId = null; // null = creating a new product
  let imageList = []; // array of image URLs/dataURLs, index 0 = cover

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
    MODAL / FORM
  ==================================================*/

  function openModal(product) {
    editingId = product ? product.id : null;
    imageList = Array.isArray(product?.images) ? product.images.slice() : [];

    const form = qs("productForm");
    if (form) form.reset();

    qs("productName").value = product?.name || "";
    qs("productCategory").value = product?.category || "Hoodies";
    qs("productPrice").value = product?.price ?? "";
    qs("productOldPrice").value = product?.compareAt ?? "";
    qs("productStock").value = product?.stock ?? "";
    qs("productDescription").value = product?.description || "";
    qs("productBadge").value = product?.badge || "";
    qs("productFeatured").checked = !!product?.featured;

    document.querySelectorAll(".size-checkbox").forEach((cb) => {
      cb.checked = Array.isArray(product?.sizes) && product.sizes.includes(cb.value);
    });
    document.querySelectorAll(".color-checkbox").forEach((cb) => {
      cb.checked = Array.isArray(product?.colors) && product.colors.some((c) => c.hex === cb.value);
    });

    renderImageGallery();
    goToStep(1);
    qs("productModal")?.classList.add("active");
    qs("productName")?.focus();
  }

  function closeModal() {
    qs("productModal")?.classList.remove("active");
    editingId = null;
    imageList = [];
  }

  /*==================================================
    IMAGE GALLERY (multi-upload, drag & drop, reorder, delete)
  ==================================================*/

  function filesToDataUrls(files) {
    const readers = Array.from(files)
      .filter((f) => f.type.startsWith("image/"))
      .map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(file);
          })
      );
    return Promise.all(readers);
  }

  function addImages(files) {
    filesToDataUrls(files).then((urls) => {
      imageList = imageList.concat(urls);
      renderImageGallery();
    });
  }

  function renderImageGallery() {
    const host = qs("productImageGallery");
    if (!host) return;
    host.innerHTML = "";

    imageList.forEach((url, index) => {
      const thumb = document.createElement("div");
      thumb.className = "product-image-thumb" + (index === 0 ? " cover" : "");
      thumb.draggable = true;
      thumb.dataset.index = String(index);

      thumb.innerHTML =
        '<img src="' +
        url +
        '" alt="">' +
        (index === 0 ? '<span class="cover-badge">Cover</span>' : "") +
        '<button type="button" class="thumb-remove" aria-label="Remove"><i class="fa-solid fa-xmark"></i></button>';

      thumb.querySelector(".thumb-remove").addEventListener("click", () => {
        imageList.splice(index, 1);
        renderImageGallery();
      });

      // Click a non-cover thumbnail to make it the cover image.
      thumb.querySelector("img").addEventListener("click", () => {
        if (index === 0) return;
        const [moved] = imageList.splice(index, 1);
        imageList.unshift(moved);
        renderImageGallery();
      });

      // Native drag & drop reordering among thumbnails.
      thumb.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", String(index));
        e.dataTransfer.effectAllowed = "move";
      });
      thumb.addEventListener("dragover", (e) => e.preventDefault());
      thumb.addEventListener("drop", (e) => {
        e.preventDefault();
        const fromIndex = Number(e.dataTransfer.getData("text/plain"));
        if (Number.isNaN(fromIndex) || fromIndex === index) return;
        const [moved] = imageList.splice(fromIndex, 1);
        imageList.splice(index, 0, moved);
        renderImageGallery();
      });

      host.appendChild(thumb);
    });
  }

  function wireImageUploadZone() {
    const input = qs("productImage");
    const dropZone = qs("productImageDropZone");

    input?.addEventListener("change", (e) => {
      if (e.target.files?.length) addImages(e.target.files);
      e.target.value = "";
    });

    if (!dropZone) return;
    ["dragenter", "dragover"].forEach((evt) =>
      dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropZone.classList.add("drag-active");
      })
    );
    ["dragleave", "drop"].forEach((evt) =>
      dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropZone.classList.remove("drag-active");
      })
    );
    dropZone.addEventListener("drop", (e) => {
      if (e.dataTransfer?.files?.length) addImages(e.dataTransfer.files);
    });
  }
  function wireCoverAndGallery() {
    const coverInput = document.querySelector(".cover-input");
    const galleryInput = document.querySelector(".gallery-input");

    const coverBtn = document.querySelector(".cover-upload");
    const galleryBtn = document.querySelector(".gallery-upload");

    coverBtn?.addEventListener("click", () => coverInput?.click());
    galleryBtn?.addEventListener("click", () => galleryInput?.click());

    coverInput?.addEventListener("change", async e => {
        if (!e.target.files.length) return;

        const urls = await filesToDataUrls(e.target.files);

        if (!urls.length) return;

        if (imageList.length)
            imageList[0] = urls[0];
        else
            imageList.push(urls[0]);

        renderImageGallery();

        e.target.value = "";
    });

    galleryInput?.addEventListener("change", async e => {
        if (!e.target.files.length) return;

        const urls = await filesToDataUrls(e.target.files);

        imageList.push(...urls);

        renderImageGallery();

        e.target.value = "";
    });
}


  function goToStep(stepNumber) {
    qs("step1")?.classList.toggle("active", stepNumber === 1);
    qs("step2")?.classList.toggle("active", stepNumber === 2);
    qs("indicator1")?.classList.toggle("active", stepNumber === 1);
    qs("indicator2")?.classList.toggle("active", stepNumber === 2);
  }

  function validateStep1() {
    const name = qs("productName")?.value.trim();
    const price = qs("productPrice")?.value;
    const stock = qs("productStock")?.value;
    if (!name) {
      window.alert("Product name is required.");
      return false;
    }
    if (price === "" || Number(price) < 0) {
      window.alert("Enter a valid price.");
      return false;
    }
    if (stock === "" || Number(stock) < 0) {
      window.alert("Enter a valid stock quantity.");
      return false;
    }
    return true;
  }

  function saveProduct() {
    if (!validateStep1()) {
      goToStep(1);
      return;
    }

    const sizes = Array.from(document.querySelectorAll(".size-checkbox:checked")).map((cb) => cb.value);
    const colors = Array.from(document.querySelectorAll(".color-checkbox:checked")).map((cb) => ({
      name: cb.value,
      hex: cb.value
    }));

    const existing = editingId ? Storefront.getProductById(Storefront.loadProducts(), editingId) : null;

    const payload = {
      id: editingId || "p-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: qs("productName").value.trim(),
      category: qs("productCategory").value,
      price: Number(qs("productPrice").value),
      compareAt: qs("productOldPrice").value === "" ? null : Number(qs("productOldPrice").value),
      stock: Number(qs("productStock").value),
      description: qs("productDescription").value.trim(),
      badge: qs("productBadge").value,
      featured: qs("productFeatured").checked,
      sizes,
      colors,
      sku: existing?.sku || "#" + Math.floor(Math.random() * 90000 + 10000),
      images: imageList.slice()
    };

    Storefront.productUpsert(payload);
    closeModal();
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
    wireImageUploadZone();
    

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

    qs("addProductBtn")?.addEventListener("click", () => openModal(null));
    qs("exportProducts")?.addEventListener("click", exportProducts);

    qs("nextStep")?.addEventListener("click", () => {
      if (validateStep1()) goToStep(2);
    });
    qs("prevStep")?.addEventListener("click", () => goToStep(1));

    qs("productForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      saveProduct();
    });

    qs("productModal")?.addEventListener("click", (e) => {
      if (e.target.id === "productModal") closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && qs("productModal")?.classList.contains("active")) closeModal();
    });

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
        const product = Storefront.getProductById(Storefront.loadProducts(), id);
        if (product) openModal(product);
      }
    });

    window.addEventListener("storefront:change", (e) => {
      if (e.detail?.kind === "products") renderProducts();
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
let variants = [];
function createVariant() {

    return {

        id: crypto.randomUUID(),

        name: "",

        hex: "#000000",

        cover: "",

        images: [],

        sizes: []

    };

}
function addVariant(){

    variants.push(createVariant());

    renderVariants();

}
document
.getElementById("addVariantBtn")
.addEventListener("click",addVariant);
function renderVariants(){

    const container =
    document.getElementById("variantContainer");

    container.innerHTML="";

    variants.forEach((variant,index)=>{

        container.insertAdjacentHTML(

            "beforeend",

            variantCardTemplate(variant,index)

        );

    });

}
function variantCardTemplate(v,index){

return `

<div class="variant-card" data-id="${v.id}">

<div class="variant-card-header">

<h4>

Color Variant ${index+1}

</h4>

<button
class="variant-delete">

Delete

</button>

</div>

<div class="variant-grid">

<div class="field">

<label>

Color Name

</label>

<input
type="text"
value="${v.name}">

</div>

<div class="field">

<label>

Hex

</label>

<input
type="color"
value="${v.hex}">

</div>

</div>

<div class="variant-cover">

<label>

Cover Image

</label>

<div class="upload-placeholder">

Upload Cover

</div>

</div>

<div class="variant-gallery">

<label>

Gallery Images

</label>

<div class="upload-placeholder">

Upload Gallery

</div>

</div>

<div class="variant-sizes">

<label>

Available Sizes

</label>

<div class="sizes-grid">

<label><input type="checkbox">S</label>

<label><input type="checkbox">M</label>

<label><input type="checkbox">L</label>

<label><input type="checkbox">XL</label>

<label><input type="checkbox">XXL</label>

</div>

</div>

</div>

`;

}
function initCoverUploader(card){

const input=
card.querySelector(".cover-input");

const preview=
card.querySelector(".cover-preview");

const img=
preview.querySelector("img");

preview.onclick=()=>input.click();

card
.querySelector(".cover-change")
.onclick=()=>input.click();

input.onchange=e=>{

const file=e.target.files[0];

if(!file) return;

const reader=new FileReader();

reader.onload=()=>{

img.src=reader.result;

img.style.display="block";

preview.classList.remove("empty");

};

reader.readAsDataURL(file);

};

card
.querySelector(".cover-remove")
.onclick=()=>{

input.value="";

img.src="";

img.style.display="none";

preview.classList.add("empty");

};

}
