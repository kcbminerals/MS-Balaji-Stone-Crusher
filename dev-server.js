// Local development server: serves index.html and runs the same api/*.js handlers Vercel runs.
//   DATABASE_URL=postgres://... AUTH_SECRET=some-long-random-text npm run dev
const http = require('http');
const fs = require('fs');
const path = require('path');

function createServer() {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (obj) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };

    if (url.pathname.startsWith('/api/')) {
      const name = url.pathname.slice(5).replace(/[^a-z]/g, '');
      const file = path.join(__dirname, 'api', name + '.js');
      if (!name || !fs.existsSync(file)) return res.status(404).json({ ok: false, error: 'No such API' });
      req.query = Object.fromEntries(url.searchParams);
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString();
        try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = raw; }
        Promise.resolve(require(file)(req, res)).catch((e) => { console.error(e); res.status(500).json({ ok: false }); });
      });
      return;
    }
    const TYPES = { '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
    const ext = path.extname(url.pathname);
    if (/^\/(sw\.js|manifest\.webmanifest|[\w-]+\.png)$/.test(url.pathname) && TYPES[ext]) {
      return fs.readFile(path.join(__dirname, url.pathname), (err, buf) => {
        if (err) return res.status(404).end('not found');
        res.setHeader('Content-Type', TYPES[ext]);
        res.end(buf);
      });
    }
    fs.readFile(path.join(__dirname, 'index.html'), (err, buf) => {
      if (err) return res.status(500).end('index.html missing');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(buf);
    });
  });
}

module.exports = { createServer };

if (require.main === module) {
  const port = process.env.PORT || 3000;
  createServer().listen(port, () => console.log(`App running at http://localhost:${port}`));
}
