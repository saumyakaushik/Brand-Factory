export const categories = ['Outerwear', 'Tops', 'Bottoms', 'Accessories'];
export const colors = ['#8b493e', '#526c73', '#c2a47c', '#555c49', '#343746', '#b97868'];

export const starterProducts = [
  ['Canvas Field Jacket', 'Outerwear', 12900, 0, 'jacket', 'A structured everyday layer with generous pockets.'],
  ['Studio Cotton Shirt', 'Tops', 6400, 1, 'shirt', 'A crisp cotton shirt with a relaxed silhouette.'],
  ['Pleated Wide Trousers', 'Bottoms', 8900, 2, 'trousers', 'Easy movement and a clean pleated waist.'],
  ['Market Carry Tote', 'Accessories', 3200, 3, 'tote', 'A roomy canvas carryall for daily essentials.'],
  ['Utility Overshirt', 'Outerwear', 9900, 4, 'shirt', 'A substantial overshirt with patch pockets.'],
  ['Soft Weekend Tee', 'Tops', 3900, 5, 'tee', 'A soft, easy-fitting cotton crew neck.'],
  ['Everyday Chinos', 'Bottoms', 7600, 3, 'trousers', 'Straight-leg trousers for everyday wear.'],
  ['Studio Zip Jacket', 'Outerwear', 11500, 1, 'jacket', 'A lightweight jacket with a clean finish.'],
];

export function seedCatalog(db) {
  if (db.prepare('SELECT count(*) AS n FROM products').get().n) return;
  const insert = db.prepare('INSERT INTO products (name, category, price, color, shape, description, stock) VALUES (?, ?, ?, ?, ?, ?, ?)');
  db.exec('BEGIN');
  try {
    for (const [name, category, price, color, shape, description] of starterProducts) {
      insert.run(name, category, price, colors[color], shape, description, 24);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
