// Servidor estático mínimo para las pruebas E2E: sirve la carpeta del proyecto en http://127.0.0.1:5600/
//   node tests/e2e/server.mjs                 → el frontend habla con http://localhost:3000/api
//   API_URL=http://localhost:3099/api node tests/e2e/server.mjs   → con otro backend (p. ej. el de pruebas)
// 5600 ya está en CORS_ORIGIN del backend (.env).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const API_URL = process.env.API_URL;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };

http
  .createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(ROOT) || file.includes(`${path.sep}backend${path.sep}`)) return res.writeHead(403).end();
    fs.readFile(file, (error, data) => {
      if (error) return res.writeHead(404).end();
      if (API_URL && file.endsWith(path.join('js', 'api.js'))) data = data.toString('utf8').replace("'http://localhost:3000/api'", JSON.stringify(API_URL));
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(data);
    });
  })
  .listen(5600, '127.0.0.1', () => console.log(`DentalCare en http://127.0.0.1:5600/ → API ${API_URL ?? 'http://localhost:3000/api'}`));
