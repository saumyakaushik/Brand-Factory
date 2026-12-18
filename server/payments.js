import { createHmac, timingSafeEqual } from 'node:crypto';

export async function stripeCheckout(order, items, origin, key) {
  const fields = new URLSearchParams({
    mode: 'payment',
    success_url: origin + '/?payment=success',
    cancel_url: origin + '/?payment=cancelled',
    client_reference_id: String(order.id),
  });
  items.forEach((item, i) => {
    const prefix = 'line_items[' + i + ']';
    fields.set(prefix + '[quantity]', String(item.quantity));
    fields.set(prefix + '[price_data][currency]', 'usd');
    fields.set(prefix + '[price_data][unit_amount]', String(item.price));
    fields.set(prefix + '[price_data][product_data][name]', item.name);
  });
  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST', headers: { Authorization: 'Bearer ' + key }, body: fields,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Payment provider unavailable');
  return response.json();
}
export function validStripeSignature(raw, signature, secret, now = Date.now()) {
  if (!secret || !signature) return false;
  const parts = signature.split(',').map(x => x.split('='));
  const timestamp = parts.find(([k]) => k === 't')?.[1];
  if (!/^\d+$/.test(timestamp || '') || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac('sha256', secret).update(timestamp + '.').update(raw).digest();
  return parts.filter(([k]) => k === 'v1').some(([, value]) => {
    if (!/^[a-f0-9]{64}$/i.test(value || '')) return false;
    return timingSafeEqual(expected, Buffer.from(value, 'hex'));
  });
}
