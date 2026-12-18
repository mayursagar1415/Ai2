import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function serveLocalAssetsPlugin() {
  const assetsRoot = path.resolve(__dirname, 'assets');
  const mimeTypes = {
    '.json': 'application/json',
    '.atlas': 'text/plain; charset=utf-8',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
  };

  const middleware = async (req, res, next) => {
    const urlPath = (req.url || '').split('?')[0];

    if (urlPath.startsWith('/local-assets/')) {
      const rel = decodeURIComponent(urlPath.slice('/local-assets/'.length));
      const filePath = path.resolve(assetsRoot, rel);
      if (!filePath.startsWith(assetsRoot) || !fs.existsSync(filePath)) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    if (urlPath.startsWith('/cdn-proxy/')) {
      const rel = decodeURIComponent(urlPath.slice('/cdn-proxy/'.length));
      const slashIdx = rel.indexOf('/');
      if (slashIdx <= 0) {
        res.statusCode = 400;
        res.end('Bad proxy path');
        return;
      }
      const host = rel.slice(0, slashIdx);
      const rest = rel.slice(slashIdx + 1);
      if (!['ovh-assets.autodraft.kr', 'assets.autodraft.kr'].includes(host)) {
        res.statusCode = 403;
        res.end('Host not allowed');
        return;
      }

      const safeRelParts = rest
        .split('/')
        .map((s, idx, arr) => (idx < arr.length - 1 ? s.replace(/\s+$/, '') : s));
      const filePath = path.resolve(assetsRoot, host, ...safeRelParts);
      const ext = path.extname(filePath).toLowerCase();
      if (filePath.startsWith(assetsRoot) && fs.existsSync(filePath)) {
        res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
        fs.createReadStream(filePath).pipe(res);
        return;
      }

      try {
        const remoteUrl = `https://${host}/${rest.split('/').map(encodeURIComponent).join('/')}`;
        const upstream = await fetch(remoteUrl);
        if (!upstream.ok) {
          res.statusCode = upstream.status;
          res.end(`Upstream error: ${upstream.status}`);
          return;
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        if (filePath.startsWith(assetsRoot)) {
          fs.mkdirSync(path.dirname(filePath), { recursive: true });
          fs.writeFileSync(filePath, buf);
        }
        res.setHeader(
          'Content-Type',
          upstream.headers.get('content-type') || mimeTypes[ext] || 'application/octet-stream'
        );
        res.end(buf);
      } catch (err) {
        res.statusCode = 502;
        res.end(`Proxy error: ${err.message}`);
      }
      return;
    }

    next();
  };

  return {
    name: 'serve-local-assets',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  plugins: [react(), serveLocalAssetsPlugin()],
  server: {
    port: 5173,
    watch: {
      ignored: ['**/assets/**', '**/_ref_assets/**'],
    },
  },
});
