import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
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
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.webm': 'video/webm',
    '.mp4': 'video/mp4',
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
      let rel = decodeURIComponent(urlPath.slice('/cdn-proxy/'.length));
      rel = rel.replace(/^https?:\/+/, '');
      const slashIdx = rel.indexOf('/');
      if (slashIdx <= 0) {
        res.statusCode = 400;
        res.end('Bad proxy path');
        return;
      }
      const remoteHost = rel.slice(0, slashIdx);
      const rest = rel.slice(slashIdx + 1);
      const allowedHosts = [
        'ovh-assets.autodraft.kr',
        'assets.autodraft.kr',
        'az-assets.autodraft.in',
        'assets.autodraft.in',
      ];
      if (!allowedHosts.includes(remoteHost)) {
        res.statusCode = 403;
        res.end('Host not allowed');
        return;
      }

      const safeRelParts = rest
        .split('/')
        .map((s, idx, arr) => (idx < arr.length - 1 ? s.replace(/\s+$/, '') : s));
      const localHost =
        remoteHost === 'assets.autodraft.in' ? 'ovh-assets.autodraft.kr' : remoteHost;
      const filePath = path.resolve(assetsRoot, localHost, ...safeRelParts);
      const altPath = path.resolve(assetsRoot, 'ovh-assets.autodraft.kr', ...safeRelParts);
      const ext = path.extname(filePath).toLowerCase();
      const hitPath =
        filePath.startsWith(assetsRoot) && fs.existsSync(filePath)
          ? filePath
          : altPath.startsWith(assetsRoot) && fs.existsSync(altPath)
          ? altPath
          : null;
      if (hitPath) {
        res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
        fs.createReadStream(hitPath).pipe(res);
        return;
      }

      try {
        const remoteUrl = `https://${remoteHost}/${rest.split('/').map(encodeURIComponent).join('/')}`;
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

    if (urlPath === '/api/render-movie/start' && req.method === 'POST') {
      const framesDir = path.resolve(__dirname, '.render_frames');
      fs.rmSync(framesDir, { recursive: true, force: true });
      fs.mkdirSync(framesDir, { recursive: true });
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (urlPath.startsWith('/api/render-movie/frame') && req.method === 'POST') {
      const idxParam = new URL(req.url, 'http://localhost').searchParams.get('index') || '0';
      const framePath = path.resolve(__dirname, '.render_frames', `frame_${String(idxParam).padStart(6, '0')}.jpg`);
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        fs.writeFileSync(framePath, Buffer.concat(chunks));
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true }));
      });
      return;
    }

    if (urlPath === '/api/render-movie/finish' && req.method === 'POST') {
      const framesDir = path.resolve(__dirname, '.render_frames');
      const audioPath = path.resolve(__dirname, 'public/assets/story/story_audio_4min.mp3');
      const outMp4 = path.resolve(__dirname, 'output_samosa_story_4min.mp4');
      const ffmpeg = 'E:\\antigravity-cache\\binaries\\ffmpeg.exe';
      const args = [
        '-y',
        '-framerate', '10',
        '-i', path.join(framesDir, 'frame_%06d.jpg'),
        ...(fs.existsSync(audioPath) ? ['-i', audioPath] : []),
        '-vf', 'scale=1280:720:flags=lanczos',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-preset', 'veryfast',
        '-crf', '20',
        ...(fs.existsSync(audioPath) ? ['-c:a', 'aac', '-b:a', '192k', '-shortest'] : []),
        outMp4,
      ];
      execFile(ffmpeg, args, { maxBuffer: 1024 * 1024 * 10 }, (err) => {
        res.setHeader('Content-Type', 'application/json');
        if (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, error: err.message }));
          return;
        }
        res.end(JSON.stringify({ ok: true, output: outMp4 }));
      });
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
      ignored: ['**/assets/**', '**/_ref_assets/**', '**/.render_frames/**'],
    },
  },
});
