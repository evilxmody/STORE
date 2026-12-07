const params = new URLSearchParams(location.search);
const editingId = params.get("id");

const state = {
    images: [],
    galleryIndex: 0
};

const previewGallery = {
    sliderEl: null,
    trackEl: null,
    thumbsEl: null,
    prevBtn: null,
    nextBtn: null,
    wired: false
};

let mainImageManager = null;
const variantManagers = {};
let variantCount = 0;

function setPreviewImage(img, src) {
    if (window.Storefront && typeof Storefront.setImage === "function") {
        Storefront.setImage(img, src);
        return;
    }
    img.src = src || "";
}

function renderPreviewGallery(images) {
    previewGallery.sliderEl = document.getElementById("productSlider");
    previewGallery.trackEl = document.getElementById("sliderTrack");
    previewGallery.thumbsEl = document.getElementById("thumbs");
    previewGallery.prevBtn = document.getElementById("slidePrev");
    previewGallery.nextBtn = document.getElementById("slideNext");

    if (!previewGallery.trackEl) return;

    const list = images && images.length ? images : [""];

    previewGallery.trackEl.style.direction = "ltr";
    previewGallery.trackEl.innerHTML = "";

    const frag = document.createDocumentFragment();
    list.forEach(src => {
        const img = document.createElement("img");
        img.draggable = false;
        setPreviewImage(img, src);
        frag.appendChild(img);
    });
    previewGallery.trackEl.appendChild(frag);

    renderPreviewThumbs(list);
    bindPreviewThumbClicks();
    bindPreviewGallery();
    goToPreviewSlide(0, false);
}

function renderPreviewThumbs(images) {
    if (!previewGallery.thumbsEl) return;

    previewGallery.thumbsEl.innerHTML = "";

    if (images.length <= 1) {
        previewGallery.thumbsEl.hidden = true;
        return;
    }

    previewGallery.thumbsEl.hidden = false;

    images.forEach((src, idx) => {
        const img = document.createElement("img");
        img.dataset.index = String(idx);
        setPreviewImage(img, src);
        previewGallery.thumbsEl.appendChild(img);
    });
}

function bindPreviewThumbClicks() {
    if (!previewGallery.thumbsEl || previewGallery.thumbsEl.dataset.wired === "true") return;
    previewGallery.thumbsEl.dataset.wired = "true";

    previewGallery.thumbsEl.addEventListener("click", e => {
        const img = e.target.closest("img[data-index]");
        if (!img) return;
        goToPreviewSlide(Number(img.dataset.index), true);
    });
}

function goToPreviewSlide(index, animate) {
    const total = previewGallery.trackEl ? previewGallery.trackEl.children.length : 0;
    const max = Math.max(0, total - 1);
    state.galleryIndex = Math.max(0, Math.min(max, index));

    if (previewGallery.trackEl) {
        previewGallery.trackEl.style.transition = animate ? "transform .45s ease" : "none";
        previewGallery.trackEl.style.transform = `translate3d(${-state.galleryIndex * 100}%, 0, 0)`;
    }

    if (previewGallery.prevBtn) previewGallery.prevBtn.disabled = state.galleryIndex <= 0;
    if (previewGallery.nextBtn) previewGallery.nextBtn.disabled = state.galleryIndex >= max;

    if (previewGallery.thumbsEl) {
        [...previewGallery.thumbsEl.querySelectorAll("img")].forEach((thumb, i) => {
            thumb.classList.toggle("active", i === state.galleryIndex);
        });
    }
}

function bindPreviewGallery() {
    if (!previewGallery.sliderEl || previewGallery.wired) return;
    previewGallery.wired = true;

    previewGallery.prevBtn?.addEventListener("click", () => goToPreviewSlide(state.galleryIndex - 1, true));
    previewGallery.nextBtn?.addEventListener("click", () => goToPreviewSlide(state.galleryIndex + 1, true));

    previewGallery.sliderEl.tabIndex = 0;
    previewGallery.sliderEl.addEventListener("keydown", e => {
        if (e.key === "ArrowLeft") goToPreviewSlide(state.galleryIndex - 1, true);
        if (e.key === "ArrowRight") goToPreviewSlide(state.galleryIndex + 1, true);
    });
}

function createImageManager(els, onImagesChange, initialImages) {
    const {
        coverInput,
        coverBox,
        coverPreview,
        placeholder,
        changeCoverBtn,
        removeCoverBtn,
        galleryInput,
        addGalleryBtn,
        galleryGrid
    } = els;

    let gallery = Array.isArray(initialImages) ? initialImages.slice() : [];
    let dragIndex = null;

    function commit() {
        renderGallery();
        syncCover();
        if (typeof onImagesChange === "function") onImagesChange(gallery.slice());
    }

    function syncCover() {
        if (!gallery.length) {
            coverPreview.src = "";
            coverPreview.hidden = true;
            placeholder.hidden = false;
            return;
        }
        coverPreview.src = gallery[0];
        coverPreview.hidden = false;
        placeholder.hidden = true;
    }

    function renderGallery() {
        galleryGrid.innerHTML = "";

        gallery.forEach((src, index) => {
            const card = document.createElement("div");
            card.className = "gallery-item";
            card.draggable = true;
            card.dataset.index = index;
            card.innerHTML = `
                <img src="${src}">
                <div class="gallery-toolbar">
                    <button type="button" class="delete-image">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
                ${index === 0 ? '<div class="gallery-cover">Cover</div>' : ""}
            `;
            galleryGrid.appendChild(card);
        });

        bindGalleryItems();
    }

    function bindGalleryItems() {
        galleryGrid.querySelectorAll(".gallery-item").forEach(card => {
            const idx = +card.dataset.index;

            card.querySelector(".delete-image").onclick = e => {
                e.stopPropagation();
                gallery.splice(idx, 1);
                commit();
            };

            card.ondragstart = () => {
                dragIndex = idx;
            };

            card.ondragover = e => {
                e.preventDefault();
            };

            card.ondrop = () => {
                if (dragIndex === null || dragIndex === idx) return;
                const moved = gallery.splice(dragIndex, 1)[0];
                gallery.splice(idx, 0, moved);
                dragIndex = null;
                commit();
            };
        });
    }

    coverBox.onclick = () => coverInput.click();
    changeCoverBtn.onclick = () => coverInput.click();

    removeCoverBtn.onclick = () => {
        coverInput.value = "";
        if (gallery.length) gallery.shift();
        commit();
    };

    coverInput.onchange = () => {
        const file = coverInput.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = e => {
            if (gallery.length) gallery[0] = e.target.result;
            else gallery.unshift(e.target.result);
            commit();
        };
        reader.readAsDataURL(file);
    };

    addGalleryBtn.onclick = () => galleryInput.click();

    galleryInput.onchange = () => {
        const files = [...galleryInput.files];
        files.forEach(file => {
            const reader = new FileReader();
            reader.onload = e => {
                gallery.push(e.target.result);
                commit();
            };
            reader.readAsDataURL(file);
        });
        galleryInput.value = "";
    };

    commit();

    return { getImages: () => gallery.slice() };
}

function initCoverAndGallery(initialImages) {
    mainImageManager = createImageManager({
        coverInput: document.getElementById("coverInput"),
        coverBox: document.getElementById("coverBox"),
        coverPreview: document.getElementById("coverPreview"),
        placeholder: document.querySelector("#coverBox .cover-placeholder"),
        changeCoverBtn: document.getElementById("changeCover"),
        removeCoverBtn: document.getElementById("removeCover"),
        galleryInput: document.getElementById("galleryInput"),
        addGalleryBtn: document.getElementById("addGalleryBtn"),
        galleryGrid: document.getElementById("galleryGrid")
    }, images => {
        state.images = images;
        renderPreviewGallery(state.images);
    }, initialImages);
}

function syncLivePreviewFromInputs() {
    const nameInput = document.getElementById("productName");
    const categorySelect = document.getElementById("productCategory");
    const priceInput = document.getElementById("productPrice");
    const comparePriceInput = document.getElementById("productComparePrice");

    const previewName = document.getElementById("previewName");
    const previewCategory = document.getElementById("previewCategory");
    const previewPrice = document.getElementById("previewPrice");
    const previewCompare = document.getElementById("previewCompare");

    if (previewName) previewName.textContent = nameInput.value || "Product Name";
    if (previewCategory) previewCategory.textContent = categorySelect.value || "Category";
    if (previewPrice) previewPrice.textContent = "EGP " + (priceInput.value || 0);
    if (previewCompare) {
        previewCompare.textContent = comparePriceInput.value
            ? "EGP " + comparePriceInput.value
            : "";
    }
}

function initLivePreview() {
    const nameInput = document.getElementById("productName");
    const categorySelect = document.getElementById("productCategory");
    const priceInput = document.getElementById("productPrice");
    const comparePriceInput = document.getElementById("productComparePrice");

    nameInput.addEventListener("input", syncLivePreviewFromInputs);
    categorySelect.addEventListener("change", syncLivePreviewFromInputs);
    priceInput.addEventListener("input", syncLivePreviewFromInputs);
    comparePriceInput.addEventListener("input", syncLivePreviewFromInputs);
}

const PRODUCT_CATEGORIES = ["Hoodies", "T-Shirts", "Pants", "Shoes", "Accessories"];

const CLOTHING_SIZES = ["S", "M", "L", "XL", "XXL"];
const SHOE_SIZES = ["38", "39", "40", "41", "42", "43", "44", "45", "46"];

function populateCategories(selectedCategory) {
    const select = document.getElementById("productCategory");
    if (!select) return;

    const categories = PRODUCT_CATEGORIES.slice();
    if (selectedCategory && !categories.includes(selectedCategory)) categories.unshift(selectedCategory);

    select.innerHTML = "";
    categories.forEach(cat => {
        const opt = document.createElement("option");
        opt.value = cat;
        opt.textContent = cat;
        select.appendChild(opt);
    });

    if (selectedCategory) select.value = selectedCategory;
}

function currentCategoryValue() {
    return document.getElementById("productCategory")?.value || "";
}

function sizeSetForCategory(category) {
    return category === "Shoes" ? SHOE_SIZES : CLOTHING_SIZES;
}

function buildSizeCheckboxesHTML(sizes, checked) {
    return sizes.map(s =>
        `<label><input type="checkbox" value="${s}"${checked.includes(s) ? " checked" : ""}> ${s}</label>`
    ).join("");
}

function getCheckedSizes(card) {
    return [...card.querySelectorAll(".sizes-options input:checked")].map(cb => cb.value);
}

function detectCurrentSetType(container) {
    const firstCb = container?.querySelector("input[type=checkbox]");
    if (!firstCb) return null;
    return /^\d+$/.test(firstCb.value) ? "shoeSizes" : "clothingSizes";
}

function refreshVariantSizeOptions(card, presetChecked) {
    const category = currentCategoryValue();
    const sizes = sizeSetForCategory(category);
    const key = category === "Shoes" ? "shoeSizes" : "clothingSizes";

    let checked = presetChecked;
    if (!checked) {
        try {
            checked = JSON.parse(card.dataset[key] || "[]");
        } catch {
            checked = [];
        }
    }

    const container = card.querySelector(".sizes-options");
    if (container) container.innerHTML = buildSizeCheckboxesHTML(sizes, checked || []);
}

function refreshAllVariantSizeOptions() {
    document.querySelectorAll("#variantsContainer .variant-card").forEach(card => {
        const container = card.querySelector(".sizes-options");
        const oldType = detectCurrentSetType(container);
        if (oldType) card.dataset[oldType] = JSON.stringify(getCheckedSizes(card));
        refreshVariantSizeOptions(card);
    });
}

function createVariantCard(initialData) {
    variantCount++;
    const id = variantCount;

    const card = document.createElement("div");
    card.className = "variant-card";
    card.dataset.variantId = id;

    card.innerHTML = `
        <div class="section-title">
            <h3>Variant ${id}</h3>
            <button type="button" class="btn-outline remove-variant">Remove</button>
        </div>

        <div class="grid-2">
            <div>
                <label>Color Name</label>
                <input type="text" class="variant-color-name">
            </div>

            <div>
                <label>Color</label>
                <input type="color" class="variant-color-picker">
            </div>

            <div>
                <label>SKU</label>
                <input type="text" class="variant-sku">
            </div>

            <div>
                <label>Stock</label>
                <input type="number" class="variant-stock">
            </div>
        </div>

        <div class="variant-sizes">
            <label>Sizes</label>
            <div class="sizes-options"></div>
        </div>

        <div class="cover-section">
            <input type="file" class="variant-cover-input" accept="image/*" hidden>

            <div class="cover-box variant-cover-box">
                <img class="variant-cover-preview" hidden>
                <div class="cover-placeholder">
                    <i class="fa-solid fa-image"></i>
                    <h3>Upload Cover</h3>
                    <p>Drag & Drop or Click</p>
                </div>
            </div>

            <div class="cover-actions">
                <button type="button" class="btn-outline variant-change-cover">Change</button>
                <button type="button" class="btn-outline variant-remove-cover">Remove</button>
            </div>
        </div>

        <div class="gallery-section">
            <div class="gallery-header">
                <h3>Variant Gallery</h3>
                <button type="button" class="btn-primary variant-add-gallery">+ Add Images</button>
            </div>

            <input type="file" class="variant-gallery-input" accept="image/*" multiple hidden>

            <div class="gallery-grid variant-gallery-grid"></div>
        </div>
    `;

    document.getElementById("variantsContainer").appendChild(card);

    if (initialData) {
        card.querySelector(".variant-color-name").value = initialData.name || "";
        card.querySelector(".variant-color-picker").value = initialData.hex || "#000000";
        card.querySelector(".variant-sku").value = initialData.sku || "";
        card.querySelector(".variant-stock").value = initialData.stock ?? "";
    }

    refreshVariantSizeOptions(card, Array.isArray(initialData?.sizes) ? initialData.sizes : undefined);

    const variant = { id: id, images: [] };
    const initialImages = Array.isArray(initialData?.images) && initialData.images.length
        ? initialData.images
        : (initialData?.cover ? [initialData.cover] : []);

    const manager = createImageManager({
        coverInput: card.querySelector(".variant-cover-input"),
        coverBox: card.querySelector(".variant-cover-box"),
        coverPreview: card.querySelector(".variant-cover-preview"),
        placeholder: card.querySelector(".variant-cover-box .cover-placeholder"),
        changeCoverBtn: card.querySelector(".variant-change-cover"),
        removeCoverBtn: card.querySelector(".variant-remove-cover"),
        galleryInput: card.querySelector(".variant-gallery-input"),
        addGalleryBtn: card.querySelector(".variant-add-gallery"),
        galleryGrid: card.querySelector(".variant-gallery-grid")
    }, images => {
        variant.images = images;
        renderPreviewGallery(images.length ? images : state.images);
    }, initialImages);

    variantManagers[id] = { card, manager };

    card.querySelector(".remove-variant").onclick = () => {
        delete variantManagers[id];
        card.remove();
        renderPreviewGallery(state.images);
    };
}

function initVariants() {
    document.getElementById("addVariantBtn").onclick = () => {
        createVariantCard();
    };

    document.getElementById("productCategory")?.addEventListener("change", refreshAllVariantSizeOptions);
}

function generateId() {
    return "p-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function collectVariants() {
    return Object.values(variantManagers).map(({ card, manager }) => {
        const name = card.querySelector(".variant-color-name").value.trim();
        const hex = card.querySelector(".variant-color-picker").value || "#cccccc";
        const sku = card.querySelector(".variant-sku").value.trim();
        const stockRaw = card.querySelector(".variant-stock").value;
        const sizes = [...card.querySelectorAll(".sizes-options input:checked")].map(cb => cb.value);
        const images = manager.getImages();

        return {
            name: name,
            hex: hex,
            sku: sku || null,
            stock: stockRaw === "" ? null : Number(stockRaw),
            sizes: sizes,
            images: images,
            cover: images[0] || null
        };
    }).filter(v => v.name || v.images.length);
}

function collectSizes(colors) {
    const sizes = [];
    colors.forEach(c => {
        (c.sizes || []).forEach(s => {
            if (!sizes.includes(s)) sizes.push(s);
        });
    });
    return sizes;
}

function saveProduct() {
    const name = document.getElementById("productName").value.trim();
    if (!name) {
        window.alert("Product name is required.");
        return;
    }

    const category = document.getElementById("productCategory").value;
    const price = Number(document.getElementById("productPrice").value) || 0;
    const comparePriceRaw = document.getElementById("productComparePrice").value;
    const compareAt = comparePriceRaw === "" ? null : Number(comparePriceRaw);
    const sku = document.getElementById("productSku").value.trim();
    const stockRaw = document.getElementById("productStock").value;
    const stock = stockRaw === "" ? null : Number(stockRaw);
    const description = document.getElementById("productDescription").value.trim();

    const images = mainImageManager ? mainImageManager.getImages() : state.images.slice();
    const colors = collectVariants();
    const sizes = collectSizes(colors);

    const payload = {
        id: editingId || generateId(),
        name: name,
        category: category,
        price: price,
        compareAt: compareAt,
        sku: sku,
        stock: stock,
        description: description,
        images: images,
        colors: colors,
        sizes: sizes
    };

    Storefront.productUpsert(payload);
    window.location.href = "products.html";
}

function loadProductForEdit() {
    if (!editingId || !window.Storefront) return null;
    const product = Storefront.getProductById(Storefront.loadProducts(), editingId);
    if (!product) return null;

    document.getElementById("productName").value = product.name || "";
    document.getElementById("productPrice").value = product.price ?? "";
    document.getElementById("productComparePrice").value = product.compareAt ?? "";
    document.getElementById("productSku").value = product.sku || "";
    document.getElementById("productStock").value = product.stock ?? "";
    document.getElementById("productDescription").value = product.description || "";

    return product;
}

function initEditor() {
    const product = loadProductForEdit();

    populateCategories(product ? product.category : null);

    const initialImages = product && Array.isArray(product.images) ? product.images.slice() : [];
    state.images = initialImages.slice();

    renderPreviewGallery(state.images);
    initCoverAndGallery(initialImages);
    initLivePreview();
    initVariants();

    if (product && Array.isArray(product.colors)) {
        product.colors.forEach(color => createVariantCard(color));
    }

    document.getElementById("saveBtn")?.addEventListener("click", saveProduct);
    document.getElementById("backBtn")?.addEventListener("click", () => {
        window.location.href = "products.html";
    });

    syncLivePreviewFromInputs();
}

document.addEventListener("DOMContentLoaded", initEditor);