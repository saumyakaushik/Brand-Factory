export function reserveOrder(db, userId, cart, address, payment) {
  if (!Array.isArray(cart) || !cart.length || cart.length > 50) throw new Error('Choose at least one item');
  const quantities = new Map();
  for (const line of cart) {
    if (!Number.isSafeInteger(line.id) || !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 20) throw new Error('Invalid cart');
    quantities.set(line.id, (quantities.get(line.id) || 0) + line.quantity);
  }
  if (typeof address !== 'string' || address.trim().length < 10 || address.length > 500) throw new Error('Enter a complete delivery address');
  if (!['cash', 'stripe'].includes(payment)) throw new Error('Invalid payment method');
  db.exec('BEGIN IMMEDIATE');
  try {
    const items = [];
    let total = 0;
    for (const [id, quantity] of quantities) {
      const p = db.prepare('SELECT * FROM products WHERE id=?').get(id);
      if (!p || p.stock < quantity || quantity > 20) throw new Error('An item is unavailable in that quantity');
      db.prepare('UPDATE products SET stock=stock-? WHERE id=?').run(quantity, id);
      items.push({ id, name: p.name, price: p.price, quantity });
      total += p.price * quantity;
    }
    const result = db.prepare('INSERT INTO orders (user_id, items, total, address, payment, status, created) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(userId, JSON.stringify(items), total, address.trim(), payment, payment === 'cash' ? 'Confirmed' : 'Awaiting payment', Date.now());
    db.exec('COMMIT');
    return { id: Number(result.lastInsertRowid), items, total };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
export function cancelPendingOrder(db, id) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const order = db.prepare("SELECT items FROM orders WHERE id=? AND status='Awaiting payment'").get(id);
    if (order) {
      for (const item of JSON.parse(order.items)) db.prepare('UPDATE products SET stock=stock+? WHERE id=?').run(item.quantity, item.id);
      db.prepare("UPDATE orders SET status='Cancelled' WHERE id=?").run(id);
    }
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}
export function readOrders(db, userId) {
  const rows = userId
    ? db.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC').all(userId)
    : db.prepare('SELECT o.*, u.email FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC').all();
  return rows.map(row => ({ ...row, items: JSON.parse(row.items) }));
}
