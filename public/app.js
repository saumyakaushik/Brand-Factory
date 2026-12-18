import { api } from './api.js';
import { escapeHtml as esc, money, art, productCard, cartLine, orderList } from './views.js';

const $ = selector => document.querySelector(selector);
const state = { products: [], categories: [], user: null, stripe: false, category: 'All', cart: {} };
const panel = $('#panel');
const content = $('#panel-content');
let noticeTimer;
function notify(message) {
  $('#notice').textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('#notice').textContent = ''; }, 3500);
}
function showPanel(title, html) {
  $('#panel-title').textContent = title;
  content.innerHTML = html;
  if (!panel.open) panel.showModal();
}
function saveCart() {
  localStorage.setItem('bf-cart', JSON.stringify(state.cart));
  $('#bag-count').textContent = Object.values(state.cart).reduce((a, b) => a + b, 0);
}
function cartEntries() {
  return Object.entries(state.cart).map(([id, quantity]) => [state.products.find(p => p.id === Number(id)), quantity]).filter(([p]) => p);
}
function changeQuantity(id, delta) {
  const p = state.products.find(item => item.id === id);
  if (!p) return;
  const quantity = Math.min(20, p.stock, Math.max(0, (state.cart[id] || 0) + delta));
  if (quantity) state.cart[id] = quantity;
  else delete state.cart[id];
  saveCart();
}
function renderCatalog() {
  $('#categories').innerHTML = ['All', ...state.categories].map(c =>
    `<button class="chip" data-action="category" data-value="${esc(c)}" aria-pressed="${state.category === c}">${esc(c)}</button>`).join('');
  const query = $('#search').value.trim().toLowerCase();
  const items = state.products.filter(p => (state.category === 'All' || p.category === state.category) &&
    (p.name + ' ' + p.category + ' ' + p.description).toLowerCase().includes(query));
  const sort = $('#sort').value;
  if (sort === 'low') items.sort((a, b) => a.price - b.price);
  if (sort === 'high') items.sort((a, b) => b.price - a.price);
  if (sort === 'name') items.sort((a, b) => a.name.localeCompare(b.name));
  $('#result-count').textContent = items.length + ' pieces';
  $('#product-grid').innerHTML = items.length ? items.map(productCard).join('') : '<p class="muted">No pieces match your search.</p>';
}
async function refreshCatalog() {
  const data = await api('/catalog');
  Object.assign(state, { products: data.products, categories: data.categories, stripe: data.stripe });
  for (const [id, n] of Object.entries(state.cart)) {
    const p = state.products.find(item => item.id === Number(id));
    if (!p || !p.stock) delete state.cart[id];
    else state.cart[id] = Math.min(n, p.stock, 20);
  }
  saveCart();
  renderCatalog();
}
function showBag() {
  const entries = cartEntries();
  const total = entries.reduce((sum, [p, q]) => sum + p.price * q, 0);
  showPanel('Your bag', entries.length
    ? entries.map(([p, q]) => cartLine(p, q)).join('') +
      `<p class="order-title"><strong>Total</strong><strong>${money(total)}</strong></p>
      <button class="action-button" data-action="checkout">Continue to checkout</button>`
    : '<p class="muted">Your bag is empty. Explore the collection to add a piece.</p>');
}
function showAuth(mode = 'login', next = '') {
  const register = mode === 'register';
  showPanel(register ? 'Create an account' : 'Sign in', `
    <form class="form-stack" data-form="${mode}" data-next="${esc(next)}">
      ${register ? '<label>Name<input name="name" required maxlength="80" autocomplete="name"></label>' : ''}
      <label>Email<input type="email" name="email" required autocomplete="email"></label>
      <label>Password<input type="password" name="password" minlength="8" maxlength="128" required autocomplete="${register ? 'new-password' : 'current-password'}"></label>
      <button class="action-button">${register ? 'Create account' : 'Sign in'}</button>
    </form>
    <div class="button-row"><button class="secondary" data-action="${register ? 'login' : 'register'}" data-next="${esc(next)}">${register ? 'Already have an account?' : 'Create an account'}</button></div>`);
}
function showAccount() {
  if (!state.user) return showAuth();
  showPanel('Your account', `<p>Signed in as <strong>${esc(state.user.name)}</strong></p>
    <p class="muted">${esc(state.user.email)}</p>
    <div class="button-row"><button class="action-button" data-action="orders">Your orders</button>
    ${state.user.role === 'admin' ? '<button class="secondary" data-action="admin">Store management</button>' : ''}
    <button class="secondary" data-action="logout">Sign out</button></div>`);
}
function showCheckout() {
  if (!cartEntries().length) return showBag();
  if (!state.user) return showAuth('login', 'checkout');
  const total = cartEntries().reduce((sum, [p, q]) => sum + p.price * q, 0);
  showPanel('Checkout', `<form class="form-stack" data-form="checkout">
    <label>Delivery address<textarea name="address" required minlength="10" maxlength="500" rows="3" autocomplete="street-address"></textarea></label>
    <label>Payment method<select name="payment"><option value="cash">Cash on delivery</option>${state.stripe ? '<option value="stripe">Card via Stripe</option>' : ''}</select></label>
    <p>Total <strong>${money(total)}</strong></p><button class="action-button">Place order</button>
  </form>`);
}
async function showOrders() {
  const data = await api('/orders');
  showPanel('Your orders', orderList(data.orders) + '<div class="button-row"><button class="secondary" data-action="account">Back to account</button></div>');
}
async function showAdmin() {
  const { orders } = await api('/admin/orders');
  showPanel('Store management', `<div class="button-row"><button class="action-button" data-action="new-product">Add product</button>
    <button class="secondary" data-action="manage-products">Manage products</button></div>
    <h3>Orders</h3>` + (orders.length ? orders.map(o => `<article class="order">
      <div class="order-title"><strong>#${o.id} · ${esc(o.email)}</strong><span class="pill">${esc(o.status)}</span></div>
      <p>${o.items.map(i => esc(i.name) + ' × ' + i.quantity).join(', ')} · ${money(o.total)}</p>
      <p>${esc(o.address)}</p>
      ${['Confirmed', 'Preparing', 'Shipped', 'Delivered'].includes(o.status) ? `<form class="form-stack" data-form="status" data-id="${o.id}">
      <label>Status<select name="status">${['Confirmed', 'Preparing', 'Shipped', 'Delivered'].map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <button class="secondary">Update status</button></form>` : ''}</article>`).join('') : '<p class="muted">No orders yet.</p>'));
}
function manageProducts() {
  showPanel('Manage products', state.products.map(p => `<div class="order order-title"><span>${esc(p.name)} · ${p.stock} in stock</span>
    <button class="secondary" data-action="edit-product" data-id="${p.id}">Edit</button></div>`).join('') +
    '<div class="button-row"><button class="secondary" data-action="admin">Back</button></div>');
}
function productForm(id) {
  const p = state.products.find(item => item.id === id) || { name: '', category: 'Tops', price: 5000, color: '#526c73', shape: 'shirt', description: '', stock: 10 };
  showPanel(id ? 'Edit product' : 'Add product', `<form class="form-stack" data-form="product" data-id="${id || ''}">
    <label>Name<input name="name" required maxlength="100" value="${esc(p.name)}"></label>
    <label>Category<select name="category">${state.categories.map(c => `<option ${c === p.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label>Illustration<select name="shape">${['jacket', 'shirt', 'tee', 'trousers', 'tote'].map(s => `<option ${s === p.shape ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label>Color<input type="color" name="color" value="${esc(p.color)}"></label>
    <label>Price in USD<input type="number" name="price" min="1" max="100000" step=".01" required value="${p.price / 100}"></label>
    <label>Stock<input type="number" name="stock" min="0" max="100000" required value="${p.stock}"></label>
    <label>Description<textarea name="description" required maxlength="500">${esc(p.description)}</textarea></label>
    <button class="action-button">Save product</button></form>`);
}
async function handleAction(button) {
  const action = button.dataset.action;
  const id = Number(button.dataset.id);
  if (action === 'category') { state.category = button.dataset.value; renderCatalog(); }
  if (action === 'add') { changeQuantity(id, 1); notify('Bag updated'); if (panel.open && $('#panel-title').textContent === 'Your bag') showBag(); }
  if (action === 'less') { changeQuantity(id, -1); showBag(); }
  if (action === 'details') {
    const p = state.products.find(item => item.id === id);
    if (p) showPanel(p.name, `<img class="detail-art" src="${art(p)}" alt=""><p class="eyebrow">${esc(p.category)}</p>
      <p>${esc(p.description)}</p><p><strong>${money(p.price)}</strong></p>
      <button class="action-button" data-action="add-detail" data-id="${id}" ${p.stock ? '' : 'disabled'}>Add to bag</button>`);
  }
  if (action === 'add-detail') { changeQuantity(id, 1); notify('Added to your bag'); showBag(); }
  if (action === 'checkout') showCheckout();
  if (action === 'login' || action === 'register') showAuth(action, button.dataset.next);
  if (action === 'account') showAccount();
  if (action === 'orders') await showOrders();
  if (action === 'logout') { await api('/logout', 'POST'); state.user = null; showAccount(); notify('Signed out'); }
  if (action === 'admin') await showAdmin();
  if (action === 'manage-products') manageProducts();
  if (action === 'new-product') productForm();
  if (action === 'edit-product') productForm(id);
}
document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (button) handleAction(button).catch(error => notify(error.message));
});
document.addEventListener('submit', async event => {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  const data = Object.fromEntries(new FormData(form));
  try {
    const kind = form.dataset.form;
    if (kind === 'login' || kind === 'register') {
      const result = await api('/' + kind, 'POST', data);
      state.user = result.user;
      if (form.dataset.next === 'checkout') showCheckout();
      else showAccount();
    } else if (kind === 'checkout') {
      const cart = cartEntries().map(([p, quantity]) => ({ id: p.id, quantity }));
      const result = await api('/checkout', 'POST', { ...data, cart });
      if (result.redirect) { location.assign(result.redirect); return; }
      state.cart = {}; saveCart(); await refreshCatalog(); await showOrders(); notify('Order placed');
    } else if (kind === 'status') {
      await api('/admin/orders/' + form.dataset.id, 'PUT', data); await showAdmin(); notify('Status updated');
    } else if (kind === 'product') {
      data.price = Math.round(Number(data.price) * 100); data.stock = Number(data.stock);
      await api('/admin/products' + (form.dataset.id ? '/' + form.dataset.id : ''), form.dataset.id ? 'PUT' : 'POST', data);
      await refreshCatalog(); manageProducts(); notify('Product saved');
    }
  } catch (error) { notify(error.message); }
  finally { button.disabled = false; }
});
$('#close-panel').addEventListener('click', () => panel.close());
$('#account-button').addEventListener('click', showAccount);
$('#bag-button').addEventListener('click', showBag);
$('#search').addEventListener('input', renderCatalog);
$('#sort').addEventListener('change', renderCatalog);
$('#year').textContent = '© ' + new Date().getFullYear() + ' Brand Factory';
try {
  const stored = JSON.parse(localStorage.getItem('bf-cart') || '{}');
  for (const [id, n] of Object.entries(stored)) if (/^\d+$/.test(id) && Number.isInteger(n) && n > 0 && n <= 20) state.cart[id] = n;
} catch { /* Ignore invalid local cart data. */ }
try {
  await Promise.all([refreshCatalog(), api('/me').then(data => { state.user = data.user; })]);
  const payment = new URLSearchParams(location.search).get('payment');
  if (payment) {
    if (payment === 'success') { state.cart = {}; saveCart(); notify('Payment submitted. Check your order status.'); }
    else notify('Payment cancelled.');
    history.replaceState({}, '', '/');
  }
} catch (error) { notify(error.message); $('#product-grid').textContent = 'Unable to load the collection. Please refresh.'; }
