import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { hashPassword, verifyPassword, createSession, sessionUser, endSession, sessionCookie } from './security.js';
import { categories, colors } from './catalog.js';
import { productArt } from './art.js';
import { reserveOrder, cancelPendingOrder, readOrders } from './orders.js';
import { stripeCheckout, validStripeSignature } from './payments.js';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const shapes = ['jacket', 'shirt', 'tee', 'trousers', 'tote'];
const statuses = ['Confirmed', 'Preparing', 'Shipped', 'Delivered'];
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };
function fail(status, message) { throw Object.assign(new Error(message), { status }); }
async function body(req) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 65536) fail(413, 'Request too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function json(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(data));
}
function productInput(data) {
  const { name, category, price, color, shape, description, stock } = data;
  if (typeof name !== 'string' || !name.trim() || name.length > 100 ||
      !categories.includes(category) || !Number.isSafeInteger(price) || price < 100 || price > 10000000 ||
      !/^#[a-f0-9]{6}$/i.test(color) || !shapes.includes(shape) ||
      typeof description !== 'string' || !description.trim() || description.length > 500 ||
      !Number.isSafeInteger(stock) || stock < 0 || stock > 100000) fail(400, 'Check product details');
  return [name.trim(), category, price, color, shape, description.trim(), stock];
}

export function createApp(db, config = process.env) {
  const attempts = new Map();
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    try {
      const origin = config.PUBLIC_ORIGIN || (config.VERCEL ? 'https://' : 'http://') + req.headers.host;
      const url = new URL(req.url, origin);
      const path = url.pathname;
      const method = req.method;
      const secure = origin.startsWith('https://');
      if (path === '/api/payments/webhook' && method === 'POST') {
        const raw = await body(req);
        if (!validStripeSignature(raw, req.headers['stripe-signature'], config.STRIPE_WEBHOOK_SECRET)) fail(400, 'Invalid signature');
        const event = JSON.parse(raw.toString());
        const session = event.data?.object;
        if (event.type === 'checkout.session.completed' && session?.payment_status === 'paid') {
          await db.prepare("UPDATE orders SET status='Confirmed' WHERE stripe_session=? AND status='Awaiting payment'").run(session.id);
        } else if (event.type === 'checkout.session.expired' && session?.id) {
          const order = await db.prepare('SELECT id FROM orders WHERE stripe_session=?').get(session.id);
          if (order) await cancelPendingOrder(db, order.id);
        }
        return json(res, 200, { received: true });
      }
      if (path.startsWith('/api/')) {
        if (!['GET', 'HEAD'].includes(method)) {
          if (req.headers['sec-fetch-site'] === 'cross-site' ||
              (req.headers.origin && req.headers.origin !== origin)) fail(403, 'Origin not allowed');
          if (!req.headers['content-type']?.startsWith('application/json')) fail(415, 'JSON required');
        }
        let data = {};
        if (['POST', 'PUT', 'PATCH'].includes(method)) {
          try { data = JSON.parse((await body(req)).toString() || '{}'); }
          catch (error) { if (error.status) throw error; fail(400, 'Invalid JSON'); }
          if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400, 'Invalid request');
        }
        const user = await sessionUser(db, req);
        if (path === '/api/catalog' && method === 'GET') {
          return json(res, 200, { products: await db.prepare('SELECT * FROM products ORDER BY id DESC').all(), categories, colors,
            stripe: Boolean(config.STRIPE_SECRET_KEY && config.STRIPE_WEBHOOK_SECRET && config.PUBLIC_ORIGIN) });
        }
        if (path === '/api/me' && method === 'GET') return json(res, 200, { user });
        if (['/api/register', '/api/login'].includes(path) && method === 'POST') {
          const key = req.socket.remoteAddress;
          const record = attempts.get(key);
          if (record && record.until > Date.now() && record.count >= 12) fail(429, 'Too many attempts. Try again later.');
          const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
          const password = data.password;
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
              typeof password !== 'string' || password.length < 8 || password.length > 128) fail(400, 'Enter a valid email and password of 8–128 characters');
          let account = await db.prepare('SELECT * FROM users WHERE email=?').get(email);
          if (path === '/api/register') {
            if (typeof data.name !== 'string' || !data.name.trim() || data.name.length > 80) fail(400, 'Enter your name');
            if (account) fail(409, 'Email already registered');
            const result = await db.prepare('INSERT INTO users (email, name, password) VALUES (?, ?, ?)').run(email, data.name.trim(), hashPassword(password));
            account = await db.prepare('SELECT * FROM users WHERE id=?').get(result.lastInsertRowid);
          } else if (!account || !verifyPassword(password, account.password)) {
            const fresh = !record || record.until <= Date.now();
            attempts.set(key, { count: fresh ? 1 : record.count + 1, until: fresh ? Date.now() + 600000 : record.until });
            fail(401, 'Email or password is incorrect');
          }
          attempts.delete(key);
          const token = await createSession(db, account.id);
          return json(res, 200, { user: { id: account.id, name: account.name, email: account.email, role: account.role } },
            { 'Set-Cookie': sessionCookie(token, secure) });
        }
        if (path === '/api/logout' && method === 'POST') {
          await endSession(db, req);
          return json(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', secure) });
        }
        if (path === '/api/orders' && method === 'GET') {
          if (!user) fail(401, 'Sign in to view orders');
          return json(res, 200, { orders: await readOrders(db, user.id) });
        }
        if (path === '/api/checkout' && method === 'POST') {
          if (!user) fail(401, 'Sign in to place an order');
          if (data.payment === 'stripe' && !(config.STRIPE_SECRET_KEY && config.STRIPE_WEBHOOK_SECRET && config.PUBLIC_ORIGIN)) fail(503, 'Online payment is unavailable');
          let order;
          try { order = await reserveOrder(db, user.id, data.cart, data.address, data.payment); }
          catch (error) { fail(400, error.message); }
          if (data.payment === 'stripe') {
            try {
              const session = await stripeCheckout(order, order.items, origin, config.STRIPE_SECRET_KEY);
              await db.prepare('UPDATE orders SET stripe_session=? WHERE id=?').run(session.id, order.id);
              return json(res, 200, { orderId: order.id, redirect: session.url });
            } catch { await cancelPendingOrder(db, order.id); fail(503, 'Could not start payment. Please try again.'); }
          }
          return json(res, 201, { orderId: order.id });
        }
        if (path.startsWith('/api/admin/')) {
          if (user?.role !== 'admin') fail(403, 'Administrator access required');
          if (path === '/api/admin/orders' && method === 'GET') return json(res, 200, { orders: await readOrders(db) });
          if (path === '/api/admin/products' && method === 'POST') {
            const result = await db.prepare('INSERT INTO products (name, category, price, color, shape, description, stock) VALUES (?, ?, ?, ?, ?, ?, ?)').run(...productInput(data));
            return json(res, 201, { id: Number(result.lastInsertRowid) });
          }
          const product = /^\/api\/admin\/products\/(\d+)$/.exec(path);
          if (product && method === 'PUT') {
            const result = await db.prepare('UPDATE products SET name=?, category=?, price=?, color=?, shape=?, description=?, stock=? WHERE id=?').run(...productInput(data), Number(product[1]));
            if (!result.changes) fail(404, 'Product not found');
            return json(res, 200, { ok: true });
          }
          const order = /^\/api\/admin\/orders\/(\d+)$/.exec(path);
          if (order && method === 'PUT') {
            if (!statuses.includes(data.status)) fail(400, 'Invalid status');
            const result = await db.prepare("UPDATE orders SET status=? WHERE id=? AND status IN ('Confirmed','Preparing','Shipped','Delivered')").run(data.status, Number(order[1]));
            if (!result.changes) fail(404, 'Order unavailable');
            return json(res, 200, { ok: true });
          }
        }
        fail(404, 'Endpoint not found');
      }
      if (method !== 'GET' && method !== 'HEAD') fail(405, 'Method not allowed');
      const art = /^\/art\/(jacket|shirt|tee|trousers|tote)\/([a-f0-9]{6})\.svg$/i.exec(path);
      if (art) {
        res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' });
        return res.end(method === 'HEAD' ? undefined : productArt(art[1], '#' + art[2]));
      }
      const files = { '/': 'index.html', '/style.css': 'style.css', '/app.js': 'app.js', '/api.js': 'api.js', '/views.js': 'views.js', '/mark.svg': 'mark.svg' };
      const file = files[path];
      if (!file) fail(404, 'Page not found');
      const content = await readFile(join(publicDir, file));
      res.writeHead(200, { 'Content-Type': mime[file.slice(file.lastIndexOf('.'))], 'Content-Security-Policy': "default-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'" });
      res.end(method === 'HEAD' ? undefined : content);
    } catch (error) {
      if (error.code === 11000 && !res.headersSent) return json(res, 409, { error: 'Email already registered' });
      if (!error.status) console.error(error);
      if (!res.headersSent) json(res, error.status || 500, { error: error.status ? error.message : 'Something went wrong' });
      else res.end();
    }
  });
}
