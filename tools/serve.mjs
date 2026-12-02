// Server static minimal pentru testare locală: node tools/serve.mjs [port]
// Comprimă fișierele (gzip) și răspunde cu „304 neschimbat” când telefonul are deja versiunea curentă.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = resolve(process.cwd());
const port = Number(process.argv[2] || process.env.PORT || 5173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};
const COMPRESS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg']);
const cache = new Map(); // fișier → { mtime, etag, body, gz }

async function load(file) {
  const st = await stat(file);
  const hit = cache.get(file);
  if (hit && hit.mtime === st.mtimeMs) return hit;
  const body = await readFile(file);
  const entry = { mtime: st.mtimeMs, etag: `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`, body, gz: COMPRESS.has(extname(file)) ? gzipSync(body) : null };
  cache.set(file, entry);
  return entry;
}

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path));
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  try {
    const f = await load(file);
    const headers = { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: f.etag, Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, headers).end(); return; }
    if (f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip' }).end(f.gz);
    } else {
      res.writeHead(200, headers).end(f.body);
    }
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, () => console.log(`Aplicația rulează pe http://localhost:${port}`));
