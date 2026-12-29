import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { handleApiRequest } from './api.js';
import * as store from './store.js';
import { SECURITY_HEADERS } from './security.js';

const DIST = path.resolve(import.meta.dirname, '..', 'dist');
const TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8'
};

function respond(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': type,
    ...SECURITY_HEADERS
  });
  res.end(body);
}

function streamFile(file, res) {
  const stream = createReadStream(file);
  stream.on('error', error => {
    console.error('[static]', error);
    if (!res.headersSent) respond(res, 500, 'Internal server error');
    else res.destroy(error);
  });
  stream.pipe(res);
}

async function notFound(res, method) {
  const file = path.join(DIST, '404.html');
  try {
    const info = await stat(file);
    res.writeHead(404, {
      'Content-Type': TYPES['.html'],
      'Content-Length': info.size,
      ...SECURITY_HEADERS
    });
    if (method === 'HEAD') res.end();
    else streamFile(file, res);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      respond(res, 404, 'Not found');
      return;
    }
    console.error('[static]', error);
    respond(res, 500, 'Internal server error');
  }
}

async function serve(req, res) {
  if (await handleApiRequest(req, res)) return;

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    respond(res, 405, 'Method not allowed');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    respond(res, 400, 'Bad request');
    return;
  }

  if (pathname.includes('\0')) {
    respond(res, 400, 'Bad request');
    return;
  }

  pathname = pathname.replace(/\/+$/, '') || '/';
  const relativePath = pathname === '/' ? 'index.html' : pathname.slice(1);
  let file = path.resolve(DIST, relativePath);

  if (!file.startsWith(`${DIST}${path.sep}`)) {
    respond(res, 404, 'Not found');
    return;
  }

  if (!path.extname(file)) file += '.html';

  try {
    const info = await stat(file);
    if (!info.isFile()) throw Object.assign(new Error('Not a file'), { code: 'ENOENT' });

    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
      ...SECURITY_HEADERS
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    streamFile(file, res);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      await notFound(res, req.method);
      return;
    }
    console.error('[static]', error);
    respond(res, 500, 'Internal server error');
  }
}

const required = ['ADMIN_PASSWORD', 'SESSION_SECRET'];
const missing = required.filter(key => !process.env[key]);
if (missing.length) {
  throw new Error(`Missing application configuration: ${missing.join(', ')}`);
}
if (process.env.ADMIN_PASSWORD.length < 12) {
  throw new Error('ADMIN_PASSWORD must be at least 12 characters long.');
}
if (Buffer.byteLength(process.env.SESSION_SECRET) < 32) {
  throw new Error('SESSION_SECRET must be at least 32 bytes long.');
}

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

await store.initialize();
const server = createServer((req, res) => {
  serve(req, res).catch(error => {
    console.error('[request]', error);
    if (!res.headersSent) respond(res, 500, 'Internal server error');
    else res.destroy(error);
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Vierra Care serving dist/ with MySQL APIs on port ${port}`);
});

async function shutdown() {
  server.close(async error => {
    if (error) console.error('[shutdown]', error);
    try {
      await store.close();
    } catch (closeError) {
      console.error('[shutdown] database close failed', closeError);
      process.exitCode = 1;
    }
  });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
