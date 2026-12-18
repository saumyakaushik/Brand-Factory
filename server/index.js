import { openDatabase } from './database.js';
import { createApp } from './app.js';

const db = openDatabase(process.env.DATABASE_FILE || 'data/store.sqlite');
const server = createApp(db);
const port = Number(process.env.PORT || 3000);
server.listen(port, () => console.log('Brand Factory is listening on http://localhost:' + port));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => { db.close(); process.exit(0); }));
}
