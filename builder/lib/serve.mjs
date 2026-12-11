// A tiny static server for looking at the built page (the page fetches its data, so opening
// index.html straight from the disk would not work), and a best-effort "open the browser".
import {createServer} from 'node:http';
import {createReadStream, statSync} from 'node:fs';
import {extname, join, normalize, sep} from 'node:path';
import {spawn} from 'node:child_process';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.wasm': 'application/wasm',
  '.pdf': 'application/pdf', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.bin': 'application/octet-stream', '.md': 'text/markdown; charset=utf-8',
  '.markdown': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.ipynb': 'application/json; charset=utf-8', '.htm': 'text/html; charset=utf-8',
};

// ports browsers refuse to open (the fetch spec's "bad ports") near ours
const BLOCKED = new Set([3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080]);

export function serve(root, port) {
  const server = createServer((req, res) => {
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    let file = normalize(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403).end();
      return;
    }
    try {
      if (statSync(file).isDirectory()) file = join(file, 'index.html');
      const st = statSync(file);
      res.writeHead(200, {'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache'});
      createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404, {'Content-Type': 'text/plain'}).end('Not found');
    }
  });
  return new Promise((resolve, reject) => {
    // port taken (another server, an earlier run still open)? take the next one, and report the one we got
    const tryPort = (p, left) => {
      if (BLOCKED.has(p)) return tryPort(p + 1, left);
      const onError = (e) => {
        server.off('listening', onListening);
        if (e.code === 'EADDRINUSE' && left) tryPort(p + 1, left - 1);
        else reject(e);
      };
      const onListening = () => {
        server.off('error', onError);
        resolve({server, url: `http://localhost:${server.address().port}/`});
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(p, '127.0.0.1');
    };
    tryPort(port, 20);
  });
}

export function openBrowser(url) {
  const [cmd, args] =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try {
    spawn(cmd, args, {stdio: 'ignore', detached: true, windowsVerbatimArguments: process.platform === 'win32'}).on('error', () => {}).unref();
  } catch {
    /* no browser to open: the URL is printed anyway */
  }
}
