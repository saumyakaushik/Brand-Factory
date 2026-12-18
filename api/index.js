import { openMongo } from '../server/mongodb.js';
import { createApp } from '../server/app.js';
import { productArt } from '../server/art.js';

let application;
async function getApplication() {
  if (!application) {
    application = openMongo(process.env.MONGODB_URI, process.env.MONGODB_DATABASE)
      .then(db => createApp(db))
      .catch(error => { application = undefined; throw error; });
  }
  return application;
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'https://localhost');
  const route = url.searchParams.get('route');
  if (route) req.url = '/' + route.replace(/^\/+/, '');
  const art = /^\/art\/(jacket|shirt|tee|trousers|tote)\/([a-f0-9]{6})\.svg$/i.exec(req.url);
  if (art && ['GET', 'HEAD'].includes(req.method)) {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.end(req.method === 'HEAD' ? undefined : productArt(art[1], '#' + art[2]));
  }
  try {
    const app = await getApplication();
    await new Promise(resolve => {
      res.once('finish', resolve);
      res.once('close', resolve);
      app.emit('request', req, res);
    });
  } catch (error) {
    console.error('Database connection unavailable:', error.name);
    if (!res.headersSent) {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Store database is unavailable. Please try again later.' }));
    }
  }
}
