/* =========================
      LOCAL STORAGE
========================= */

function readProductsFromStorefront() {
    return window.Storefront && typeof Storefront.loadProducts === "function"
        ? Storefront.loadProducts().slice()
        : [];
}

function productImage(product) {
    return product.images?.[0] || product.image || "../assets/products/placeholder.png";
}

function productStatus(product) {
    return Number(product.stock) > 0 ? "Active" : "Out Of Stock";
}

let products = [];

const productsBody = document.getElementById("productsBody");
const form = document.getElementById("productForm");

/* =========================
      SAVE PRODUCTS
========================= */

function saveProducts() {
    if (window.Storefront && typeof Storefront.productsSave === "function") {
        Storefront.productsSave(products);
    }
    window.dispatchEvent(new CustomEvent("storefront:change"));
}

/* =========================
      RENDER PRODUCTS
========================= */

function renderProducts(list = products) {

    productsBody.innerHTML = "";

    list.forEach((product, index) => {

        const status = productStatus(product);

        productsBody.innerHTML += `

<tr>

<td>

<div class="product-cell">

    <img class="product-image"
         src="${productImage(product)}">

    <div class="product-info">

        <h4>

            ${product.name}

            ${product.badge
                ? `<span class="badge ${product.badge.toLowerCase()}">${product.badge}</span>`
                : ""}

            ${product.featured
                ? `<span class="featured-star"><i class="fa-solid fa-star"></i></span>`
                : ""}

        </h4>

        <span>${product.sku}</span>

    </div>

</div>

</td>

<td>${product.category}</td>

<td>${product.price} EGP</td>

<td>${product.stock}</td>

<td>

<span class="status ${status === "Active" ? "active" : "inactive"}">

${status}

</span>

</td>

<td>

<div class="actions">

<button
class="action-btn edit-btn"
onclick="editProduct(${index})">

<i class="fa-solid fa-pen"></i>

</button>

<button
class="action-btn"
title="Duplicate"
onclick="duplicateProductRow('${product.id}')">

<i class="fa-solid fa-copy"></i>

</button>

<button
class="action-btn delete-btn"
onclick="deleteProduct(${index})">

<i class="fa-solid fa-trash"></i>

</button>

</div>

</td>

</tr>

`;

    });

}

/* =========================
        ADD PRODUCT
========================= */
let editingIndex = null;
form.addEventListener("submit", function (e) {

    e.preventDefault();

    const sizes = [...document.querySelectorAll(".size-checkbox:checked")]
        .map(item => item.value);

    const colors = [...document.querySelectorAll(".color-checkbox:checked")]
        .map(item => item.value);

    const product = {

        id: editingIndex !== null
            ? products[editingIndex].id
            : "p-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),

        name: document.getElementById("productName").value,

        category: document.getElementById("productCategory").value,

        price: Number(document.getElementById("productPrice").value),

        stock: Number(document.getElementById("productStock").value),

        description: document.getElementById("productDescription").value,

        sku: editingIndex !== null
            ? products[editingIndex].sku
            : "#" + Math.floor(Math.random() * 90000 + 10000),

        badge: document.getElementById("productBadge").value,

        featured: document.getElementById("productFeatured").checked,

        sizes,

        colors,

        images: [
            editingIndex !== null
                ? productImage(products[editingIndex])
                : "../assets/images/bagy1.jpg"
        ]

    };

    if (editingIndex !== null) {

        products[editingIndex] = product;

    } else {

        products.push(product);

    }

    saveProducts();

    renderProducts();

    closeModal();
});
function closeModal() {

    modal.classList.remove("active");

    form.reset();

    editingIndex = null;

    document
        .querySelectorAll(".size-checkbox")
        .forEach(item => item.checked = false);

    document
        .querySelectorAll(".color-checkbox")
        .forEach(item => item.checked = false);

    document.getElementById("productFeatured").checked = false;

    document.getElementById("productBadge").value = "";

}

/* =========================
        DELETE
========================= */

function duplicateProductRow(id) {

    if (!window.Storefront || typeof Storefront.productDuplicate !== "function") return;

    const copy = Storefront.productDuplicate(id);

    if (!copy) return;

    products = readProductsFromStorefront();

    renderProducts();

    if (typeof Storefront.toast === "function") {

        Storefront.toast("تم النسخ", copy.name);

    }

}

function deleteProduct(index) {

    if (!confirm("Delete this product?")) return;

    products.splice(index, 1);

    saveProducts();

    renderProducts()

}

/* =========================
        EDIT
========================= */

function editProduct(index) {

    editingIndex = index;

    const product = products[index];

    document.getElementById("productName").value = product.name;

    document.getElementById("productCategory").value = product.category;

    document.getElementById("productPrice").value = product.price;

    document.getElementById("productStock").value = product.stock;

    document.getElementById("productDescription").value = product.description;

    document.getElementById("productBadge").value =
        product.badge || "";

    document.getElementById("productFeatured").checked =
        product.featured || false;

    document.querySelectorAll(".size-checkbox").forEach(item => {

        item.checked = product.sizes?.includes(item.value);

    });

    document.querySelectorAll(".color-checkbox").forEach(item => {

        item.checked = product.colors?.includes(item.value);

    });

    modal.classList.add("active");

}
/* =========================
        INIT
========================= */

document.addEventListener("DOMContentLoaded", () => {

    products = readProductsFromStorefront();
    renderProducts();

});

window.addEventListener("storefront:change", () => {
    products = readProductsFromStorefront();
    renderProducts();
});