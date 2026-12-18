import { openDatabase } from './database.js';
import { hashPassword } from './security.js';
import { openMongo } from './mongodb.js';

const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || '';
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || password.length > 128) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12–128 characters).');
  process.exit(1);
}
if (process.env.MONGODB_URI) {
  const db = await openMongo(process.env.MONGODB_URI, process.env.MONGODB_DATABASE);
  try { await db.provisionAdmin(email, hashPassword(password)); }
  finally { await db.close(); }
} else {
  const db = openDatabase(process.env.DATABASE_FILE || 'data/store.sqlite');
  db.prepare("INSERT INTO users (email,name,password,role) VALUES (?, 'Store administrator', ?, 'admin') ON CONFLICT(email) DO UPDATE SET password=excluded.password, role='admin'").run(email, hashPassword(password));
  db.prepare('DELETE FROM sessions WHERE user_id=(SELECT id FROM users WHERE email=?)').run(email);
  db.close();
}
console.log('Administrator account ready.');
