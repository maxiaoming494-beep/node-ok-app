const http = require('http');
const os = require('os');
const port = process.env.PORT || 8080;
const startedAt = new Date();
const logs = [];

function log(message) {
  const line = new Date().toISOString() + ' ' + message;
  logs.push(line);
  if (logs.length > 200) logs.shift();
  console.log(line);
}

function send(res, code, type, body) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

function status() {
  const mem = process.memoryUsage();
  const total = os.totalmem();
  const free = os.freemem();
  const envKeys = ['PORT', 'NODE_ENV', 'HOST', 'DATABASE_URL', 'REDIS_URL', 'API_KEY', 'TOKEN', 'SECRET'];
  const envPresent = {};
  envKeys.forEach((key) => { envPresent[key] = Boolean(process.env[key]); });
  const cpus = os.cpus();
  return {
    ok: true,
    service: 'node-ok-app',
    time: new Date().toISOString(),
    startedAt: startedAt.toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    port: Number(port),
    pid: process.pid,
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    hostname: os.hostname(),
    memory: {
      rss: mem.rss,
      heapUsed: mem.heapUsed,
      heapTotal: mem.heapTotal,
      external: mem.external,
      systemTotal: total,
      systemFree: free,
      systemUsed: total - free,
      systemUsedPercent: Math.round((total - free) / total * 1000) / 10
    },
    cpu: {
      count: cpus.length,
      model: cpus[0] ? cpus[0].model : null,
      loadAverage: os.loadavg()
    },
    env: {
      present: envPresent,
      count: Object.keys(process.env).length
    }
  };
}

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>node-ok-app 管理面板</title>
<style>
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;margin:0;background:#0f172a;color:#e2e8f0}
main{max-width:760px;margin:0 auto;padding:20px 16px 40px}
h1{font-size:24px;margin:8px 0 4px}.sub{color:#94a3b8;margin:0 0 16px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:16px 0}
.card{background:#1e293b;border:1px solid #334155;border-radius:14px;padding:14px}
.label{color:#94a3b8;font-size:13px}.value{font-size:20px;font-weight:700;margin-top:6px;word-break:break-all}
a,button{display:inline-block;background:#2563eb;color:#fff;border:0;border-radius:10px;padding:10px 14px;text-decoration:none;font-size:15px;margin:0 8px 8px 0}
pre{background:#020617;border:1px solid #334155;border-radius:14px;padding:14px;overflow:auto;white-space:pre-wrap;word-break:break-word;font-size:13px;line-height:1.5}
h2{font-size:18px;margin:24px 0 10px}
</style>
</head>
<body>
<main>
<h1>node-ok-app 管理面板</h1>
<p class="sub">服务运行状态 · 每 5 秒自动刷新</p>
<div class="grid">
<div class="card"><div class="label">Uptime</div><div class="value" id="uptime">-</div></div>
<div class="card"><div class="label">内存使用</div><div class="value" id="memory">-</div></div>
<div class="card"><div class="label">CPU 负载</div><div class="value" id="load">-</div></div>
</div>
<button onclick="load()">刷新</button>
<a href="/health">/health</a><a href="/ok">/ok</a><a href="/api/status">/api/status</a><a href="/api/logs">/api/logs</a>
<h2>状态</h2><pre id="status">loading...</pre>
<h2>最近日志</h2><pre id="logs">loading...</pre>
</main>
<script>
async function load(){
  try{
    var s=await (await fetch('/api/status')).json();
    document.getElementById('status').textContent=JSON.stringify(s,null,2);
    document.getElementById('uptime').textContent=s.uptimeSeconds+'s';
    document.getElementById('memory').textContent=s.memory.systemUsedPercent+'%';
    document.getElementById('load').textContent=s.cpu.loadAverage.map(function(n){return n.toFixed(2);}).join(' / ');
    var l=await (await fetch('/api/logs')).json();
    document.getElementById('logs').textContent=l.logs.join('\n')||'(no logs)';
  }catch(e){document.getElementById('status').textContent=String(e);}
}
load();setInterval(load,5000);
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const path = (req.url || '/').split('?')[0];
  log(req.method + ' ' + req.url);
  if (path === '/') {
    send(res, 200, 'text/html; charset=utf-8', html);
  } else if (path === '/health' || path === '/ok') {
    send(res, 200, 'text/plain; charset=utf-8', 'ok');
  } else if (path === '/api/status') {
    send(res, 200, 'application/json; charset=utf-8', JSON.stringify(status(), null, 2));
  } else if (path === '/api/logs') {
    send(res, 200, 'application/json; charset=utf-8', JSON.stringify({ ok: true, count: logs.length, logs: logs.slice(-100) }, null, 2));
  } else {
    send(res, 404, 'text/plain; charset=utf-8', 'not found');
  }
});

server.listen(port, '0.0.0.0', () => log('listening on ' + port));
