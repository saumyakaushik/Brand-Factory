import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/database.js';
import { reserveOrder, cancelPendingOrder, readOrders } from '../server/orders.js';

test('orders use server prices and reserve stock atomically', () => {
  const db = openDatabase(':memory:');
  try {
    const user = Number(db.prepare("INSERT INTO users (email,name,password) VALUES ('a@example.com','A','x')").run().lastInsertRowid);
    const product = db.prepare('SELECT * FROM products WHERE id=1').get();
    const order = reserveOrder(db, user, [{ id: 1, quantity: 2, price: 1 }], '123 Main Street, Boston', 'stripe');
    assert.equal(order.total, product.price * 2);
    assert.equal(db.prepare('SELECT stock FROM products WHERE id=1').get().stock, product.stock - 2);
    cancelPendingOrder(db, order.id);
    cancelPendingOrder(db, order.id);
    assert.equal(db.prepare('SELECT stock FROM products WHERE id=1').get().stock, product.stock);
    assert.equal(readOrders(db, user)[0].status, 'Cancelled');
    assert.throws(() => reserveOrder(db, user, [{ id: 1, quantity: 1 }, { id: 2, quantity: 20 }, { id: 3, quantity: 20 }, { id: 3, quantity: 20 }], '123 Main Street', 'cash'));
    assert.equal(db.prepare('SELECT stock FROM products WHERE id=1').get().stock, product.stock);
  } finally { db.close(); }
});
