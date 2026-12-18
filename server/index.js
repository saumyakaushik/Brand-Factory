import { openDatabase } from './database.js';
import { createApp } from './app.js';
import { openMongo } from './mongodb.js';

const db = process.env.MONGODB_URI
  ? await openMongo(process.env.MONGODB_URI, process.env.MONGODB_DATABASE)
  : openDatabase(process.env.DATABASE_FILE || 'data/store.sqlite');
const server = createApp(db);
const port = Number(process.env.PORT || 3000);
server.listen(port, () => console.log('Brand Factory is listening on http://localhost:' + port));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(async () => { await db.close(); process.exit(0); }));
}
