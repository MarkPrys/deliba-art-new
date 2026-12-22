import http from 'node:http';
import {createReadStream, existsSync} from 'node:fs';
import {stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import contact from '../lib/contact.mjs';

const env = fileURLToPath(new URL('../.env.local', import.meta.url));
if (existsSync(env)) process.loadEnvFile(env);
const root = fileURLToPath(new URL('../public/', import.meta.url));
const headers = {'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin'};
const mime = {'.html': 'text/html; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.xml': 'application/xml; charset=utf-8', '.png': 'image/png',
  '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary'};
const fail = (res, code, info) => res.writeHead(code, {...headers, 'Content-Type': 'text/plain; charset=utf-8'}).end(info);

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/contact') return await contact(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'Method not allowed');
    let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if (file !== path.resolve(root) && !file.startsWith(root)) return fail(res, 404, 'Not found');
    if ((await stat(file)).isDirectory()) {
      if (!url.pathname.endsWith('/')) return res.writeHead(308, {Location: url.pathname + '/' + url.search}).end();
      file = path.join(file, 'index.html');
    }
    const asset = await stat(file);
    if (!asset.isFile()) return fail(res, 404, 'Not found');
    res.writeHead(200, {...headers, 'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
      'Content-Length': asset.size, 'Cache-Control': 'no-cache'});
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch {
    if (!res.headersSent) fail(res, 404, 'Not found');
    else res.end();
  }
});
server.listen(Number(process.env.PORT || 5173), '127.0.0.1', () =>
  console.log(`Deliba Art: http://localhost:${server.address().port}`));
