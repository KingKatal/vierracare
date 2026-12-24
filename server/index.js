import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';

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
    'X-Content-Type-Options': 'nosniff'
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
      'X-Content-Type-Options': 'nosniff'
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

  if (pathname === '/api' || pathname.startsWith('/api/')) {
    respond(res, 503, JSON.stringify({
      error: 'The form and admin API is not configured on this host.'
    }), TYPES['.json']);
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
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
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

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

const server = createServer((req, res) => {
  serve(req, res).catch(error => {
    console.error('[request]', error);
    if (!res.headersSent) respond(res, 500, 'Internal server error');
    else res.destroy(error);
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Vierra Care serving dist/ on port ${port}`);
});
