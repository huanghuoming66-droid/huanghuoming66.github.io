import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createApiHandler, sendNodeApi } from './lib/chat.mjs';

const PROJECT_ROOT = path.dirname(fileURLToPath(import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf'
};

function plain(res, status, text, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(text);
}

function isInside(root, target) {
  const relative = path.relative(root, target);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

export function createAppServer({ publicDir = path.join(PROJECT_ROOT, 'public'), env = process.env, fetchImpl, now, rateLimit, rateWindowMs, timeoutMs } = {}) {
  const root = path.resolve(publicDir);
  const api = createApiHandler({ env, fetchImpl, now, rateLimit, rateWindowMs, timeoutMs });
  const server = createServer(async (req, res) => {
    try {
      const rawPath = String(req.url || '/').split('?')[0];
      let decoded;
      try { decoded = decodeURIComponent(rawPath); } catch { return plain(res, 400, 'Invalid path'); }
      if (!decoded.startsWith('/') || decoded.includes('\\') || decoded.includes('\0') || decoded.split('/').some(part => part.startsWith('.'))) return plain(res, 404, 'Not found');
      if (decoded.startsWith('/api/')) return await sendNodeApi(req, res, api);
      if (!['GET', 'HEAD'].includes(req.method)) return plain(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
      const name = decoded === '/' ? '/index.html' : decoded;
      const type = TYPES[path.extname(name).toLowerCase()];
      if (!type) return plain(res, 404, 'Not found');
      const target = path.resolve(root, `.${name}`);
      if (!isInside(root, target)) return plain(res, 404, 'Not found');
      let info, actual, actualRoot;
      try { [actual, actualRoot] = await Promise.all([realpath(target), realpath(root)]); info = await stat(actual); }
      catch { return plain(res, 404, 'Not found'); }
      if (!isInside(actualRoot, actual) || !info.isFile()) return plain(res, 404, 'Not found');
      const headers = {
        'Content-Type': type, 'Content-Length': info.size, 'Accept-Ranges': 'bytes',
        'Cache-Control': /(?:\.html$|service-worker\.js$|sw\.js$)/i.test(name) ? 'no-cache' : 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin'
      };
      let start = 0, end = info.size - 1, status = 200;
      if (req.headers.range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
        if (!match || (!match[1] && !match[2]) || info.size === 0) return plain(res, 416, 'Range not satisfiable', { 'Content-Range': `bytes */${info.size}` });
        if (!match[1]) { const suffix = Number(match[2]); start = Math.max(0, info.size - suffix); if (!suffix) start = info.size; }
        else { start = Number(match[1]); if (match[2]) end = Math.min(end, Number(match[2])); }
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= info.size || start > end) return plain(res, 416, 'Range not satisfiable', { 'Content-Range': `bytes */${info.size}` });
        status = 206;
        headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
        headers['Content-Length'] = end - start + 1;
      }
      res.writeHead(status, headers);
      if (req.method === 'HEAD' || info.size === 0) return res.end();
      const stream = createReadStream(actual, { start, end });
      stream.on('error', () => res.destroy());
      res.on('close', () => stream.destroy());
      stream.pipe(res);
    } catch {
      if (!res.headersSent) plain(res, 500, 'The server could not complete this request.');
      else res.destroy();
    }
  });
  server.requestTimeout = 60000;
  server.headersTimeout = 15000;
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  createAppServer().listen(port, host, () => console.log(`MindGuard: http://${host}:${port}`));
}
