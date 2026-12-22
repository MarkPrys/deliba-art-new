import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {handleContactRequest} from './contact.mjs';
import {createCatalog, sendJson} from './catalog.mjs';
import {createAdmin} from './admin.mjs';

const root = path.resolve(fileURLToPath(new URL('./dist/', import.meta.url)));
const dataDirectory = path.resolve(process.env.STUDIO_DATA_DIR || fileURLToPath(new URL('./.studio-data/', import.meta.url)));
const catalog = createCatalog(dataDirectory);
const handleAdmin = await createAdmin(dataDirectory, catalog, process.env.STUDIO_ADMIN_PASSWORD);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.mp3': 'audio/mpeg' };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname === '/api/artworks' && req.method === 'GET') {
      try {
        sendJson(res, 200, await catalog.list());
      } catch (error) {
        console.error('Studio catalog:', error.message);
        sendJson(res, 500, {error: 'The catalogue could not be loaded.'});
      }
      return;
    }
    if (pathname.startsWith('/api/admin/')) {
      await handleAdmin(req, res, pathname);
      return;
    }
    if (pathname.startsWith('/uploads/') && await catalog.serveImage(req, res, pathname)) return;
    if(pathname==='/api/contact'){
      await handleContactRequest(req,res);
      return;
    }
    const file = path.resolve(root, '.' + pathname);
    if (file !== root && !file.startsWith(root + path.sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    let target = file;
    try { if ((await stat(target)).isDirectory()) target = path.join(target, 'index.html'); }
    catch { if (pathname === '/gallery') target = path.join(root, 'index.html'); }
    const data = await readFile(target);
    res.writeHead(200, { 'Content-Type': types[path.extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    if (req.method === 'HEAD') res.end(); else res.end(data);
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found'); }
});
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? 'Port is busy. Try PORT=5174 npm run dev.' : error.message);
  process.exitCode = 1;
});
const port = Number(process.env.PORT || 5173);
server.listen(port, '127.0.0.1', () => console.log(`Local: http://localhost:${server.address().port}`));
