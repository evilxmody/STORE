"use strict";

// ---- minimal localStorage ----
class FakeStorage {
  constructor() { this.data = {}; }
  getItem(k) { return Object.prototype.hasOwnProperty.call(this.data, k) ? this.data[k] : null; }
  setItem(k, v) { this.data[k] = String(v); }
  removeItem(k) { delete this.data[k]; }
}

// ---- minimal element ----
class FakeEl {
  constructor(tag) {
    this.tagName = (tag || "div").toUpperCase();
    this.children = [];
    this.attrs = {};
    this._className = "";
    this._innerHTML = "";
    this._text = "";
    this.style = { cssText: "" };
    this.dataset = {};
    this.hidden = false;
  }
  set className(v) { this._className = v; }
  get className() { return this._className; }
  classList = {
    toggle: (cls, force) => {
      const set = new Set(this._className.split(" ").filter(Boolean));
      const on = force === undefined ? !set.has(cls) : force;
      if (on) set.add(cls); else set.delete(cls);
      this._className = [...set].join(" ");
    },
    add: (cls) => { const set = new Set(this._className.split(" ").filter(Boolean)); set.add(cls); this._className = [...set].join(" "); }
  };
  set innerHTML(v) { this._innerHTML = v; this.children = []; }
  get innerHTML() { return this._innerHTML; }
  set textContent(v) { this._text = v; this._innerHTML = v; }
  get textContent() { return this._text; }
  appendChild(child) { this.children.push(child); return child; }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener() {}
  querySelectorAll() { return []; }
  querySelector() { return null; }
}

const registry = new Map();
function getElementById(id) { return registry.get(id) || null; }
function createElement(tag) { return new FakeEl(tag); }

function makeStatEl(id) {
  const el = new FakeEl("div");
  el.id = id;
  registry.set(id, el);
  return el;
}

["statRevenue", "statRevenueChange", "statOrders", "statOrdersChange", "statProducts", "statProductsChange",
 "statCustomers", "statCustomersChange", "lowStockList", "revenueChart", "latestOrdersList"]
  .forEach(makeStatEl);

const listeners = {};
global.window = global;
global.localStorage = new FakeStorage();
global.document = {
  getElementById,
  createElement,
  addEventListener: (evt, fn) => { listeners[evt] = listeners[evt] || []; listeners[evt].push(fn); if (evt === "DOMContentLoaded") fn(); },
  querySelectorAll: () => [],
  querySelector: () => null,
  documentElement: { setAttribute() {}, getAttribute() { return "light"; } },
  body: { dataset: {} },
  title: ""
};
global.addEventListener = (evt, fn) => { listeners[evt] = listeners[evt] || []; listeners[evt].push(fn); };
global.dispatchEvent = (evt) => { (listeners[evt.type] || []).forEach((fn) => fn(evt)); return true; };
global.CustomEvent = class { constructor(type, opts) { this.type = type; this.detail = opts?.detail; } };
global.setInterval = () => 0;
global.matchMedia = () => ({ matches: false });

// STORE_CONFIG / STORE_PRODUCTS (mimic store-data.js)
global.STORE_CONFIG = { name: "MOODY STORE", currency: "EGP", locale: "ar-EG", shipping: { flatFee: 75, freeOver: 1200 } };
global.STORE_PRODUCTS = [
  { id: "p1", name: "Premium Hoodie", price: 650, stock: 2, category: "Hoodies" },
  { id: "p2", name: "Basic T-Shirt", price: 420, stock: 0, category: "T-Shirts" },
  { id: "p3", name: "Black Pants", price: 580, stock: 40, category: "Pants" }
];

// ---- load the REAL files ----
require("./store-core.js");

// simulate two real orders written the way checkout.js writes them (with the new *Value fields)
const now = new Date();
const order1 = {
  id: "ORD-1",
  createdAt: now.toISOString(),
  updatedAt: now.toISOString(),
  status: "pending",
  customer: { name: "Ahmed", phone: "01012345678" },
  items: [{ id: "p1", name: "Premium Hoodie", qty: 1, unitPrice: "650.00 EGP", unitPriceValue: 650, lineTotal: "650.00 EGP", lineTotalValue: 650 }],
  totals: { subtotal: "650.00 EGP", subtotalValue: 650, shipping: "0.00 EGP", shippingValue: 0, total: "650.00 EGP", totalValue: 650, currency: "EGP" },
  history: []
};
const order2 = {
  id: "ORD-2",
  createdAt: now.toISOString(),
  updatedAt: now.toISOString(),
  status: "cancelled",
  customer: { name: "Sara", phone: "01098765432" },
  items: [{ id: "p3", name: "Black Pants", qty: 2, unitPrice: "580.00 EGP", unitPriceValue: 580, lineTotal: "1160.00 EGP", lineTotalValue: 1160 }],
  totals: { subtotal: "1160.00 EGP", subtotalValue: 1160, shipping: "75.00 EGP", shippingValue: 75, total: "1235.00 EGP", totalValue: 1235, currency: "EGP" },
  history: []
};
global.Storefront.orderUpsert(order1);
global.Storefront.orderUpsert(order2);
global.Storefront.rememberCustomer({ name: "Ahmed", phone: "01012345678" });

require("./dashboard.js");

setTimeout(() => {
  console.log("statRevenue        :", getElementById("statRevenue").textContent);
  console.log("statRevenueChange  :", getElementById("statRevenueChange").innerHTML);
  console.log("statOrders         :", getElementById("statOrders").textContent);
  console.log("statProducts       :", getElementById("statProducts").textContent);
  console.log("statProductsChange :", getElementById("statProductsChange").textContent);
  console.log("statCustomers      :", getElementById("statCustomers").textContent);
  console.log("statCustomersChange:", getElementById("statCustomersChange").textContent);
  console.log("lowStockList kids  :", getElementById("lowStockList").children.length);
  console.log("latestOrders kids  :", getElementById("latestOrdersList").children.length);
  console.log("revenueChart bars  :", getElementById("revenueChart").children.length);

  // Live-update test: add a product via the new Storefront API and confirm the
  // dashboard's productsCount re-renders WITHOUT calling render() again ourselves.
  global.Storefront.productUpsert({ id: "p4", name: "New Jacket", price: 900, stock: 5, category: "Hoodies" });
  console.log("after productUpsert, statProducts:", getElementById("statProducts").textContent);
}, 0);