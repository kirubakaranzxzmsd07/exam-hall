import fs from 'fs';
import zlib from 'zlib';
import { defineConfig } from 'vite';

const examHall = {
  name: 'exam-hall',

  // makes small copies of the js and css files, the server sends them
  writeBundle({ dir }, files) {
    for (const name of Object.keys(files).filter((file) => /\.(js|css)$/.test(file))) {
      const data = fs.readFileSync(`${dir}/${name}`);
      fs.writeFileSync(`${dir}/${name}.br`, zlib.brotliCompressSync(data));
      fs.writeFileSync(`${dir}/${name}.gzip`, zlib.gzipSync(data));
    }
  },

  // "npm run dev": /exam/... opens the candidate page
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url.startsWith('/exam/')) req.url = '/exam.html';
      next();
    });
  },
};

export default defineConfig({
  plugins: [examHall],
  // Preact works like React but is much smaller, so the pages open faster on phones
  resolve: { alias: { react: 'preact/compat', 'react-dom': 'preact/compat' } },
  server: { proxy: { '/api': 'http://localhost:4000' } },
  build: { rolldownOptions: { input: ['index.html', 'exam.html'] } }, // admin pages and candidate page
});
