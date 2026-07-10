/* ==========================================================
   MOODY STORE V2
   Store System
   Version : 2.0
   Author  : Mohamed Said
   ========================================================== */

(() => {
    "use strict";

    /* ==========================================================
       DOM Helpers
       ========================================================== */

    const $ = (selector, scope = document) =>
        scope.querySelector(selector);

    const $$ = (selector, scope = document) =>
        [...scope.querySelectorAll(selector)];

    const byId = id =>
        document.getElementById(id);

    /* ==========================================================
       Utilities
       ========================================================== */

    const debounce = (callback, delay = 250) => {
        let timer;

        return (...args) => {
            clearTimeout(timer);

            timer = setTimeout(() => {
                callback(...args);
            }, delay);
        };
    };

    const normalize = text =>
        String(text || "")
            .trim()
            .toLowerCase();

    const unique = array =>
        [...new Set(array)];

    /* ==========================================================
       Store References
       ========================================================== */

    const UI = {

        productsGrid : byId("productsGrid"),

        emptyState : byId("emptyState"),

        search : byId("searchInput"),

        category : byId("categorySelect"),

        sort : byId("sortSelect"),

        theme : byId("themeToggle"),

        cartButton : byId("cartOpen"),

        cartDrawer : byId("cartDrawer"),

        cartOverlay : byId("drawerOverlay"),

        cartClose : byId("cartClose"),

        cartItems : byId("cartItems"),

        cartCount : byId("cartCount"),

        cartTotal : byId("cartTotal"),

        cartClear : byId("cartClear")

    };

    /* ==========================================================
       Store Data
       ========================================================== */

    const CONFIG = Storefront.getConfig();

    const PRODUCTS = Storefront.loadProducts();

    const MONEY = Storefront.moneyFormatter(CONFIG);

    /* ==========================================================
   Product Helpers
   ========================================================== */

/**
 * Return filtered products
 */
function getFilteredProducts() {

    let list = [...PRODUCTS];

    // Search
    const keyword = normalize(UI.search?.value);

    if (keyword) {

        list = list.filter(product => {

            return (
                normalize(product.name).includes(keyword) ||
                normalize(product.category).includes(keyword)
            );

        });

    }

    // Category

    const category = UI.category?.value;

    if (category && category !== "all") {

        list = list.filter(product => product.category === category);

    }

    // Sorting

    switch (UI.sort?.value) {

        case "price-low":

            list.sort((a,b)=>a.price-b.price);
            break;

        case "price-high":

            list.sort((a,b)=>b.price-a.price);
            break;

        case "name":

            list.sort((a,b)=>a.name.localeCompare(b.name));
            break;

        case "newest":

            list.reverse();
            break;

    }

    return list;

}
/* ==========================================================
   Product Card
   ========================================================== */

function createProductCard(product){

    const card = document.createElement("article");

    card.className = "product-card";

    card.innerHTML = `

    <a class="product-image"
       href="product.html?id=${product.id}">

        <img
            src="${product.images[0]}"
            alt="${product.name}"
            loading="lazy">

    </a>

    <div class="product-content">

        <span class="product-category">

            ${product.category}

        </span>

        <h3>

            ${product.name}

        </h3>

        <div class="product-price">

            ${MONEY.format(product.price)}

        </div>

        <button
            class="btn btn-primary add-cart"
            data-id="${product.id}">

            Add To Cart

        </button>

    </div>

    `;

    return card;

}
/* ==========================================================
   Render Products
   ========================================================== */

function renderProducts(){

    if(!UI.productsGrid) return;

    const products = getFilteredProducts();

    UI.productsGrid.innerHTML = "";

    if(products.length===0){

        UI.emptyState.hidden=false;

        return;

    }

    UI.emptyState.hidden=true;

    products.forEach(product=>{

        UI.productsGrid.appendChild(

            createProductCard(product)

        );

    });

    bindProductButtons();

    Storefront.hydrateIcons();

}
/* ==========================================================
   Product Events
   ========================================================== */

function bindProductButtons(){

    $$(".add-cart").forEach(button=>{

        button.onclick=()=>{

            const id=button.dataset.id;

            Storefront.cartAdd(id,1);

            renderCart();

            Storefront.toast(

                "تمت الإضافة",

                "تم إضافة المنتج للسلة"

            );

        };

    });

}
