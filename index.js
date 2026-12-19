const http = require('http');
const os = require('os');
const crypto = require('crypto');
const port = process.env.PORT || 8080;
const logs = [];

function log(message) {
  const line = new Date().toISOString() + ' ' + message;
  logs.push(line);
  if (logs.length > 200) logs.shift();
  console.log(line);
}

process.on('uncaughtException', (err) => {
  log('uncaughtException: ' + (err && err.stack ? err.stack : String(err)));
});

process.on('unhandledRejection', (reason) => {
  log('unhandledRejection: ' + (reason && reason.stack ? reason.stack : String(reason)));
});

function send(res, code, type, body, extraHeaders) {
  res.writeHead(code, Object.assign({
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer'
  }, extraHeaders || {}));
  res.end(body);
}

function safeEqual(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function isAuthorized(req) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return false;
  const header = req.headers.authorization || '';
  if (!header.startsWith('Basic ')) return false;
  let decoded;
  try {
    decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  } catch (err) {
    return false;
  }
  const sep = decoded.indexOf(':');
  if (sep < 0) return false;
  const username = decoded.slice(0, sep);
  const supplied = decoded.slice(sep + 1);
  return safeEqual(username, 'admin') && safeEqual(supplied, password);
}

function requireAuth(req, res) {
  if (!process.env.ADMIN_PASSWORD) {
    log('auth locked: ADMIN_PASSWORD not set, ' + req.method + ' ' + req.url);
    send(res, 401, 'text/plain; charset=utf-8', 'locked');
    return false;
  }
  if (!isAuthorized(req)) {
    log('auth failed: ' + req.method + ' ' + req.url);
    send(res, 401, 'text/plain; charset=utf-8', 'unauthorized', {
      'WWW-Authenticate': 'Basic realm="node-ok-app", charset="UTF-8"'
    });
    return false;
  }
  return true;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor(seconds % 86400 / 3600);
  const m = Math.floor(seconds % 3600 / 60);
  const s = seconds % 60;
  return (d ? d + 'd ' : '') + h + 'h ' + m + 'm ' + s + 's';
}

function status() {
  const total = os.totalmem();
  const free = os.freemem();
  const uptimeSeconds = Math.floor(process.uptime());
  return {
    ok: true,
    time: new Date().toISOString(),
    uptimeSeconds: uptimeSeconds,
    uptime: formatUptime(uptimeSeconds),
    memoryUsedPercent: Math.round((total - free) / total * 1000) / 10,
    cpuLoadAverage: os.loadavg(),
    nodeVersion: process.version,
    port: Number(port)
  };
}

function renderHtml() {
  const s = status();
  const load = s.cpuLoadAverage.map((n) => n.toFixed(2)).join(' / ');
  const recentLogs = logs.slice(-100).join('\n') || '(no logs)';
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="10">
<title>node-ok-app 管理面板</title>
<style>
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;margin:0;background:#0f172a;color:#e2e8f0}
main{max-width:760px;margin:0 auto;padding:20px 16px 40px}
h1{font-size:24px;margin:8px 0 4px}.sub{color:#94a3b8;margin:0 0 16px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:16px 0}
.card{background:#1e293b;border:1px solid #334155;border-radius:14px;padding:14px}
.label{color:#94a3b8;font-size:13px}.value{font-size:19px;font-weight:700;margin-top:6px;word-break:break-all}
a{display:inline-block;background:#2563eb;color:#fff;border-radius:10px;padding:10px 14px;text-decoration:none;font-size:15px;margin:0 8px 8px 0}
pre{background:#020617;border:1px solid #334155;border-radius:14px;padding:14px;overflow:auto;white-space:pre-wrap;word-break:break-word;font-size:13px;line-height:1.5}
h2{font-size:18px;margin:24px 0 10px}
</style>
</head>
<body>
<main>
<h1>node-ok-app 管理面板</h1>
<p class="sub">服务端渲染 · ${escapeHtml(s.time)} · 每 10 秒自动刷新</p>
<div class="grid">
<div class="card"><div class="label">Uptime</div><div class="value">${escapeHtml(s.uptime)}</div></div>
<div class="card"><div class="label">内存使用</div><div class="value">${s.memoryUsedPercent}%</div></div>
<div class="card"><div class="label">CPU 负载</div><div class="value">${escapeHtml(load)}</div></div>
<div class="card"><div class="label">Node 版本</div><div class="value">${escapeHtml(s.nodeVersion)}</div></div>
<div class="card"><div class="label">端口</div><div class="value">${s.port}</div></div>
<div class="card"><div class="label">时间</div><div class="value">${escapeHtml(s.time)}</div></div>
</div>
<a href="/">刷新</a><a href="/health">/health</a><a href="/ok">/ok</a><a href="/api/status">/api/status</a><a href="/api/logs">/api/logs</a>
<h2>状态 JSON</h2><pre>${escapeHtml(JSON.stringify(s, null, 2))}</pre>
<h2>最近日志</h2><pre>${escapeHtml(recentLogs)}</pre>
</main>
</body>
</html>`;
}

const server = http.createServer((req, res) => {
  try {
    const path = (req.url || '/').split('?')[0];
    if (path === '/health' || path === '/ok') {
      log(req.method + ' ' + req.url);
      send(res, 200, 'text/plain; charset=utf-8', 'ok');
      return;
    }
    if (path === '/' || path === '/api/status' || path === '/api/logs') {
      if (!requireAuth(req, res)) return;
      log(req.method + ' ' + req.url);
      if (path === '/') {
        send(res, 200, 'text/html; charset=utf-8', renderHtml(), {
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
        });
      } else if (path === '/api/status') {
        send(res, 200, 'application/json; charset=utf-8', JSON.stringify(status(), null, 2));
      } else {
        send(res, 200, 'application/json; charset=utf-8', JSON.stringify({ ok: true, count: logs.length, logs: logs.slice(-100) }, null, 2));
      }
      return;
    }
    log(req.method + ' ' + req.url);
    send(res, 404, 'text/plain; charset=utf-8', 'not found');
  } catch (err) {
    log('request error: ' + (err && err.stack ? err.stack : String(err)));
    if (!res.headersSent) send(res, 500, 'text/plain; charset=utf-8', 'internal error');
    else res.end();
  }
});

server.on('error', (err) => {
  log('server error: ' + (err && err.stack ? err.stack : String(err)));
});

server.listen(port, '0.0.0.0', () => log('listening on ' + port));
