import 'dotenv/config';
import path from 'path';
import compression from 'compression';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { setupDb } from './db.js';
import { closeFinishedTests } from './helpers.js';
import admin from './admin.js';
import exam from './exam.js';

if (!process.env.ADMIN_PASSWORD) {
  console.log('Set ADMIN_PASSWORD in the .env file first');
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1); // one web server is in front: the tunnel or the cloud host
app.set('etag', false); // not useful for data that changes all the time
app.disable('x-powered-by');
app.use(cookieParser());

// ---------- data ----------

// These answers are small and very many, so they go out compressed and without the long page headers of helmet.
app.use('/api', compression(), (req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  next();
});
app.use('/api/admin', express.json({ limit: '3mb' }), admin); // pictures need more space
app.use('/api/exam', express.json({ limit: '1mb' }), exam);

// ---------- website files made by "npm run build" ----------

app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } })); // null: also works without https
const dist = path.resolve('dist');

// the build makes small copies of the js and css files (.br and .gzip), this sends them
function smallCopy(req, res, next) {
  const kind = ['br', 'gzip'].find((k) => req.acceptsEncodings(k));
  if (kind && /\.(js|css)$/.test(req.path)) {
    res.type(path.extname(req.path)).set('Content-Encoding', kind);
    req.url = `${req.path}.${kind}`;
  }
  res.vary('Accept-Encoding');
  next();
}
// every build gives these files new names, so the browser can keep them for a year
const oneYear = { maxAge: '1y', immutable: true, fallthrough: false };
app.use('/assets', smallCopy, express.static(path.join(dist, 'assets'), oneYear));
app.use(express.static(dist));

app.use((req, res) => {
  // the browser asks for the data together with the page files, not after them
  const data = req.path === '/admin' ? '/admin/tests' : req.path;
  if (/^\/(admin|exam)\/[\w/]+$/.test(data)) res.set('Link', `</api${data}>; rel=preload; as=fetch; crossorigin`);
  res.sendFile(path.join(dist, req.path.startsWith('/exam/') ? 'exam.html' : 'index.html'));
});

app.use((err, req, res, next) => {
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Something went wrong. Try again.' });
});

await setupDb();
setInterval(() => closeFinishedTests().catch(console.error), 5000);

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`Exam Hall is running on http://localhost:${port}/admin`));
