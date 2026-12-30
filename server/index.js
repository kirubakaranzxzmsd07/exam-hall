import 'dotenv/config';
import path from 'path';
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
app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } })); // null: also works without https
app.use(cookieParser());

app.use('/api/admin', express.json({ limit: '3mb' }), admin); // pictures need more space
app.use('/api/exam', express.json({ limit: '1mb' }), exam);

// website files made by "npm run build"
const dist = path.resolve('dist');
// every build gives these files new names, so the browser can keep them for a year
app.use('/assets', express.static(path.join(dist, 'assets'), { maxAge: '1y', immutable: true, fallthrough: false }));
app.use(express.static(dist));
app.use((req, res) => res.sendFile(path.join(dist, 'index.html')));

app.use((err, req, res, next) => {
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Something went wrong. Try again.' });
});

await setupDb();
setInterval(() => closeFinishedTests().catch(console.error), 5000);

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`Exam Hall is running on http://localhost:${port}/admin`));
