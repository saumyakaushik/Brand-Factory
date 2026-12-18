import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/database.js';
import { createApp } from '../server/app.js';

test('customer registration, checkout and access controls', async () => {
  const db = openDatabase(':memory:');
  const server = createApp(db, {});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, data, cookie = '') => fetch(base + '/api' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(data),
  });
  try {
    const catalog = await (await fetch(base + '/api/catalog')).json();
    assert.ok(catalog.products.length > 0);
    assert.equal((await post('/checkout', {})).status, 401);
    const registration = await post('/register', { name: 'Test User', email: 'test@example.com', password: 'long password 123' });
    assert.equal(registration.status, 200);
    const cookie = registration.headers.get('set-cookie').split(';')[0];
    assert.equal((await fetch(base + '/api/admin/orders', { headers: { cookie } })).status, 403);
    assert.equal((await post('/checkout', { cart: [{ id: 1, quantity: 1 }], address: '123 Main Street, Boston', payment: 'cash' }, cookie)).status, 201);
    const orders = await (await fetch(base + '/api/orders', { headers: { cookie } })).json();
    assert.equal(orders.orders[0].status, 'Confirmed');
    assert.equal((await post('/logout', {}, cookie)).status, 200);
    assert.equal((await fetch(base + '/api/orders', { headers: { cookie } })).status, 401);
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
  }
});
