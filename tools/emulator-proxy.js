const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve('public');

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;

  if (
    pathname.startsWith('/identitytoolkit.googleapis.com/') ||
    pathname.startsWith('/securetoken.googleapis.com/')
  ) {
    const proxyReq = http.request({
      hostname: '127.0.0.1',
      port: 9099,
      path: req.url,
      method: req.method,
      headers: {
        ...req.headers,
        host: '127.0.0.1:9099'
      }
    }, proxyRes => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    });

    proxyReq.on('error', err => {
      res.writeHead(502);
      res.end('Auth Emulator proxy error: ' + err.message);
    });

    req.pipe(proxyReq);
    return;
  }

  let filePath = path.resolve(root, '.' + decodeURIComponent(pathname));

  if (!filePath.startsWith(root + path.sep) && filePath !== root) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (pathname === '/') filePath = path.join(root, 'index-emulator-test.html');

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }

    res.writeHead(200, {
      'Content-Type': mime[path.extname(filePath)] || 'application/octet-stream'
    });
    res.end(data);
  });
});

server.listen(5001, '0.0.0.0', () => {
  console.log('ROCKETA test proxy running on port 5001');
});
