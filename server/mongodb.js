import { MongoClient } from 'mongodb';
import { AsyncLocalStorage } from 'node:async_hooks';
import { starterProducts, colors } from './catalog.js';

// Implements the small set of database operations used by the storefront.
// Transactions require a MongoDB replica set, as provided by Atlas.
export async function openMongo(uri, databaseName) {
  if (!uri) throw new Error('MONGODB_URI is required');
  const client = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 10000 });
  await client.connect();
  const db = client.db(databaseName || 'brand_factory');
  const context = new AsyncLocalStorage();
  const options = () => context.getStore() ? { session: context.getStore() } : {};
  const collection = name => db.collection(name);
  const clean = doc => {
    if (!doc) return undefined;
    const { _id, ...rest } = doc;
    return rest;
  };
  const find = async (name, filter, sort) => {
    const cursor = collection(name).find(filter, options());
    if (sort) cursor.sort(sort);
    return (await cursor.toArray()).map(clean);
  };
  const one = async (name, filter) => clean(await collection(name).findOne(filter, options()));
  const nextId = async name => {
    const counter = await collection('counters').findOneAndUpdate(
      { _id: name }, { $inc: { value: 1 } }, { ...options(), upsert: true, returnDocument: 'after' });
    return counter.value;
  };
  const insert = async (name, data) => {
    const id = await nextId(name);
    await collection(name).insertOne({ _id: id, id, ...data }, options());
    return { changes: 1, lastInsertRowid: id };
  };
  const update = async (name, filter, change) => {
    const result = await collection(name).updateOne(filter, change, options());
    return { changes: result.matchedCount };
  };

  await collection('users').createIndex({ email: 1 }, { unique: true });
  await collection('orders').createIndex({ stripe_session: 1 }, { unique: true, sparse: true });
  await collection('orders').createIndex({ user_id: 1 });
  await collection('sessions').createIndex({ expires: 1 });
  // Deterministic IDs make concurrent cold starts safe.
  try {
    await collection('products').bulkWrite(starterProducts.map(([name, category, price, color, shape, description], i) => ({
      updateOne: {
        filter: { _id: i + 1 },
        update: { $setOnInsert: { id: i + 1, name, category, price, color: colors[color], shape, description, stock: 24 } },
        upsert: true,
      },
    })), { ordered: false });
  } catch (error) {
    if (!error.writeErrors?.every(e => e.code === 11000)) throw error;
  }
  await collection('counters').updateOne({ _id: 'products' }, { $max: { value: starterProducts.length } }, { upsert: true });

  async function execute(statement, args) {
    const sql = statement.trim().replace(/\s+/g, ' ').toLowerCase();
    switch (sql) {
      case 'select * from products order by id desc':
        return find('products', {}, { id: -1 });
      case 'select * from products where id=? for update':
        return one('products', { id: args[0] });
      case 'select * from users where email=?':
        return one('users', { email: args[0] });
      case 'select * from users where id=?':
        return one('users', { id: args[0] });
      case 'select u.id, u.name, u.email, u.role from users u join sessions s on s.user_id=u.id where s.token=? and s.expires>?': {
        const session = await one('sessions', { _id: args[0], expires: { $gt: args[1] } });
        if (!session) return undefined;
        const user = await one('users', { id: session.user_id });
        if (!user) return undefined;
        const { id, name, email, role } = user;
        return { id, name, email, role };
      }
      case 'insert into sessions values (?, ?, ?)':
        await collection('sessions').insertOne({ _id: args[0], user_id: args[1], expires: args[2] }, options());
        return { changes: 1 };
      case 'delete from sessions where token=?': {
        const result = await collection('sessions').deleteOne({ _id: args[0] }, options());
        return { changes: result.deletedCount };
      }
      case 'insert into users (email, name, password) values (?, ?, ?)':
        return insert('users', { email: args[0], name: args[1], password: args[2], role: 'customer' });
      case 'insert into products (name, category, price, color, shape, description, stock) values (?, ?, ?, ?, ?, ?, ?)':
        return insert('products', { name: args[0], category: args[1], price: args[2], color: args[3], shape: args[4], description: args[5], stock: args[6] });
      case 'update products set name=?, category=?, price=?, color=?, shape=?, description=?, stock=? where id=?':
        return update('products', { id: args[7] }, { $set: { name: args[0], category: args[1], price: args[2], color: args[3], shape: args[4], description: args[5], stock: args[6] } });
      case 'update products set stock=stock-? where id=?':
        return update('products', { id: args[1] }, { $inc: { stock: -args[0] } });
      case 'update products set stock=stock+? where id=?':
        return update('products', { id: args[1] }, { $inc: { stock: args[0] } });
      case 'insert into orders (user_id, items, total, address, payment, status, created) values (?, ?, ?, ?, ?, ?, ?)':
        return insert('orders', { user_id: args[0], items: args[1], total: args[2], address: args[3], payment: args[4], status: args[5], created: args[6] });
      case "select items from orders where id=? and status='awaiting payment' for update":
        return one('orders', { id: args[0], status: 'Awaiting payment' });
      case "update orders set status='cancelled' where id=?":
        return update('orders', { id: args[0] }, { $set: { status: 'Cancelled' } });
      case 'select * from orders where user_id=? order by id desc':
        return find('orders', { user_id: args[0] }, { id: -1 });
      case 'select o.*, u.email from orders o join users u on u.id=o.user_id order by o.id desc': {
        const orders = await find('orders', {}, { id: -1 });
        const users = await find('users', {});
        const emails = new Map(users.map(u => [u.id, u.email]));
        return orders.map(o => ({ ...o, email: emails.get(o.user_id) }));
      }
      case 'select id from orders where stripe_session=?':
        return one('orders', { stripe_session: args[0] });
      case "update orders set status='confirmed' where stripe_session=? and status='awaiting payment'":
        return update('orders', { stripe_session: args[0], status: 'Awaiting payment' }, { $set: { status: 'Confirmed' } });
      case 'update orders set stripe_session=? where id=?':
        return update('orders', { id: args[1] }, { $set: { stripe_session: args[0] } });
      case "update orders set status=? where id=? and status in ('confirmed','preparing','shipped','delivered')":
        return update('orders', { id: args[1], status: { $in: ['Confirmed', 'Preparing', 'Shipped', 'Delivered'] } }, { $set: { status: args[0] } });
      default: throw new Error('Unsupported database operation');
    }
  }
  return {
    prepare(statement) {
      return {
        get: (...args) => execute(statement, args),
        all: (...args) => execute(statement, args),
        run: (...args) => execute(statement, args),
      };
    },
    async transaction(fn) {
      const session = client.startSession();
      try {
        return await session.withTransaction(() => context.run(session, fn));
      } finally { await session.endSession(); }
    },
    async provisionAdmin(email, password) {
      let user = await one('users', { email });
      if (!user) {
        const result = await insert('users', { email, name: 'Store administrator', password, role: 'admin' });
        user = { id: result.lastInsertRowid };
      } else {
        await update('users', { id: user.id }, { $set: { password, role: 'admin' } });
      }
      await collection('sessions').deleteMany({ user_id: user.id });
    },
    close: () => client.close(),
  };
}
