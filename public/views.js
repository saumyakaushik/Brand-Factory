export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const money = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
export const art = p => '/art/' + encodeURIComponent(p.shape) + '/' + p.color.slice(1) + '.svg';

export function productCard(p) {
  return `<article class="product-card">
    <button class="product-image" data-action="details" data-id="${p.id}" aria-label="View ${escapeHtml(p.name)}">
      <img src="${art(p)}" alt="" loading="lazy"><span class="category-tag">${escapeHtml(p.category)}</span>
    </button>
    <div class="product-info"><div><h3>${escapeHtml(p.name)}</h3><p>${money(p.price)}</p></div>
    <button class="add" data-action="add" data-id="${p.id}" ${p.stock ? '' : 'disabled'} aria-label="Add ${escapeHtml(p.name)} to bag">+</button></div>
  </article>`;
}
export function cartLine(p, quantity) {
  return `<div class="cart-line"><img src="${art(p)}" alt=""><div><strong>${escapeHtml(p.name)}</strong><p>${money(p.price * quantity)}</p>
    <div class="quantity"><button data-action="less" data-id="${p.id}" aria-label="Remove one">−</button><span>${quantity}</span><button data-action="add" data-id="${p.id}" aria-label="Add one">+</button></div></div></div>`;
}
export function orderList(orders) {
  if (!orders.length) return '<p class="muted">No orders yet.</p>';
  return orders.map(o => `<article class="order"><div class="order-title"><strong>Order #${o.id}</strong><span class="pill">${escapeHtml(o.status)}</span></div>
    <p>${o.items.map(i => escapeHtml(i.name) + ' × ' + i.quantity).join(', ')}</p>
    <p>${money(o.total)} · ${escapeHtml(o.payment)} · ${new Date(o.created).toLocaleDateString()}</p></article>`).join('');
}
