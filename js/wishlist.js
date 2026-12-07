"use strict";

let allProducts = [];
let savedIds = [];

document.addEventListener("DOMContentLoaded", initWishlist);

function initWishlist() {

    allProducts = Storefront.loadProducts() || [];

    savedIds = Storefront.wishlistLoad();

    bindEvents();

    renderWishlist();

    // Keep this page in sync if the wishlist changes in another tab
    // (or from a product card on the shop page).
    window.addEventListener("storefront:change", (e) => {

        if (e.detail?.kind !== "wishlist") return;

        savedIds = Storefront.wishlistLoad();

        renderWishlist();

    });

}

function bindEvents() {

    document
        .getElementById("wishlistSearch")
        ?.addEventListener("input", renderWishlist);

    document
        .getElementById("wishlistSort")
        ?.addEventListener("change", renderWishlist);

    document
        .getElementById("clearWishlist")
        ?.addEventListener("click", clearWishlist);

    document
        .getElementById("moveAllCart")
        ?.addEventListener("click", moveAllToCart);

}

function getSavedProducts() {

    return savedIds
        .map(id => Storefront.getProductById(allProducts, id))
        .filter(Boolean);

}

function renderWishlist() {

    const grid = document.getElementById("wishlistGrid");

    const empty = document.getElementById("wishlistEmpty");

    let list = getSavedProducts();

    const search = (document
        .getElementById("wishlistSearch")
        ?.value || "")
        .toLowerCase();

    if (search) {

        list = list.filter(p =>
            p.name.toLowerCase().includes(search)
        );

    }

    const sort = document.getElementById("wishlistSort")?.value;

    switch (sort) {

        case "price-low":

            list.sort((a, b) => a.price - b.price);

            break;

        case "price-high":

            list.sort((a, b) => b.price - a.price);

            break;

        case "name":

            list.sort((a, b) =>
                a.name.localeCompare(b.name, "ar")
            );

            break;

    }

    updateStats(list);

    if (!grid) return;

    if (!list.length) {

        grid.innerHTML = "";

        empty?.classList.remove("hidden");

        return;

    }

    empty?.classList.add("hidden");

    grid.innerHTML = "";
    const frag = document.createDocumentFragment();
    const formatter = getFormatter();

    list.forEach((product) => {
        frag.appendChild(
            Storefront.buildProductCard(product, formatter, {
                showRemove: true,
                onRemove: removeWishlist,
                onAddToCart: addToCart
            })
        );
    });

    grid.appendChild(frag);

}

function getFormatter() {

    const config = Storefront.getConfig?.() || {};

    return Storefront.moneyFormatter
        ? Storefront.moneyFormatter(config)
        : { format: money };

}

function addToCart(id) {

    if (Storefront.cartAdd) {

        Storefront.cartAdd(id, 1);

    }

    removeWishlist(id);

}

function removeWishlist(id) {

    Storefront.wishlistRemove(id);

    savedIds = Storefront.wishlistLoad();

    renderWishlist();

}

function clearWishlist() {

    if (!savedIds.length) return;

    if (!confirm("متأكد إنك عايز تفضّي المفضلة؟"))
        return;

    Storefront.wishlistClear();

    savedIds = Storefront.wishlistLoad();

    renderWishlist();

}

function moveAllToCart() {

    if (!savedIds.length) return;

    getSavedProducts().forEach(product => {

        if (Storefront.cartAdd)
            Storefront.cartAdd(product.id, 1);

    });

    Storefront.wishlistClear();

    savedIds = Storefront.wishlistLoad();

    renderWishlist();

    Storefront.toast?.("تم", "كل المنتجات اتنقلت للسلة");

}

function updateStats(items) {

    const countEl = document.getElementById("wishlistCount");
    const saleEl = document.getElementById("saleCount");
    const totalEl = document.getElementById("wishlistTotal");

    if (countEl) countEl.textContent = items.length;

    if (saleEl)
        saleEl.textContent = items.filter(
            i => i.compareAt != null && Number(i.compareAt) > Number(i.price)
        ).length;

    const total = items.reduce(
        (sum, p) => sum + Number(p.price || 0),
        0
    );

    if (totalEl) totalEl.textContent = money(total);

}

function money(value) {

    const config = Storefront.getConfig?.() || {};

    return Storefront.moneyFormatter
        ? Storefront.moneyFormatter(config).format(value)
        : new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "EGP",
            maximumFractionDigits: 0
        }).format(value);

}