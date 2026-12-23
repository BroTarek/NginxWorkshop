// DevOps Diploma - Nginx lab backend
// Zero-dependency Node.js HTTP server. Run several copies on different ports
// (or in different containers) and put Nginx in front of them.
//
//   PORT=3001 INSTANCE_NAME=node1 node server.js

const http = require('node:http');
const os = require('node:os');
const { URL } = require('node:url');

const PORT = Number(process.env.PORT) || 3000;
const INSTANCE = process.env.INSTANCE_NAME || `${os.hostname()}:${PORT}`;
const STARTED = Date.now();

let requestCount = 0;
let healthy = true;               // toggled by /api/toggle-health
const sessions = new Map();       // in-memory sessions: deliberately NOT shared between instances

const students = [
  'Mohamed Tarek Mohamed', 'Youssef Ashraf El-Sayed', 'Ahmed Abdelaziz Filim',
  'Mohamed El-Sayed Saeed', 'Mohamed Hassan Nassar', 'Alaa Sherif Ibrahim',
  'Mustafa Yasser Hosny', 'Ahmed Tarek Helmy', 'Mohamed Yasser Mohamed',
  'Gamal Mostafa Mohamed', 'Mark Milad Shehata', 'Abdelrahman Badawy Taha',
  'Moaz Abdelbadee', 'Ziad Ehab Fathy Ghorab', 'Wissam Emad El-Din Ismail Mohamed',
  'Youssef Moamen Abdelaziz Abdullah', 'Raghad Ahmed Nabil', 'Mariam Essam Mostafa',
  'Abdelrahman Mohamed Ragab', 'Omar Mostafa', 'Asmaa Abdallah',
];

function send(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Backend': INSTANCE,
    ...extraHeaders,
  });
  res.end(payload);
}

function parseCookies(header = '') {
  return Object.fromEntries(
    header.split(';').map(c => c.trim().split('=')).filter(([k]) => k)
  );
}

const routes = {
  // Which instance answered + what Nginx forwarded to us
  'GET /api/info': (req, res) => send(res, 200, {
    instance: INSTANCE,
    hostname: os.hostname(),
    pid: process.pid,
    port: PORT,
    uptimeSeconds: Math.round((Date.now() - STARTED) / 1000),
    requestsServed: requestCount,
    proxyHeaders: {
      host: req.headers.host,
      'x-real-ip': req.headers['x-real-ip'] || null,
      'x-forwarded-for': req.headers['x-forwarded-for'] || null,
      'x-forwarded-proto': req.headers['x-forwarded-proto'] || null,
    },
    socketRemoteAddress: req.socket.remoteAddress,
  }),

  'GET /api/students': (req, res) => send(res, 200, {
    instance: INSTANCE, count: students.length, students,
  }),

  // Health check used by Nginx/Docker. Flip it to simulate a sick node.
  'GET /health': (req, res) => healthy
    ? send(res, 200, { status: 'ok', instance: INSTANCE })
    : send(res, 503, { status: 'unhealthy', instance: INSTANCE }),

  'POST /api/toggle-health': (req, res) => {
    healthy = !healthy;
    send(res, 200, { instance: INSTANCE, healthy });
  },

  // Slow response: practise proxy_read_timeout / 504 Gateway Timeout
  'GET /api/slow': (req, res, url) => {
    const ms = Math.min(Number(url.searchParams.get('ms')) || 5000, 120000);
    setTimeout(() => send(res, 200, { instance: INSTANCE, delayedMs: ms }), ms);
  },

  // Always fails: practise proxy_next_upstream / custom error pages
  'GET /api/error': (req, res) => send(res, 500, { instance: INSTANCE, error: 'Simulated failure' }),

  // Session counter stored in THIS process only.
  // Without sticky sessions (ip_hash / hash $cookie_...) the count "resets"
  // whenever you land on a different instance.
  'GET /api/session': (req, res) => {
    let sid = parseCookies(req.headers.cookie).sid;
    let isNew = false;
    if (!sid || !sessions.has(sid)) {
      sid = Math.random().toString(36).slice(2, 12);
      sessions.set(sid, 0);
      isNew = true;
    }
    sessions.set(sid, sessions.get(sid) + 1);
    send(res, 200, {
      instance: INSTANCE, sessionId: sid, newSession: isNew, visits: sessions.get(sid),
    }, { 'Set-Cookie': `sid=${sid}; Path=/; HttpOnly; SameSite=Lax` });
  },

  // Server-Sent Events: practise proxy_buffering off / long-lived connections
  'GET /api/stream': (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Backend': INSTANCE,
    });
    let n = 0;
    const timer = setInterval(() => {
      res.write(`data: ${JSON.stringify({ instance: INSTANCE, tick: ++n, time: new Date().toISOString() })}\n\n`);
      if (n >= 10) { clearInterval(timer); res.end(); }
    }, 1000);
    req.on('close', () => clearInterval(timer));
  },

  // Kill this instance: practise failover. (Lab use only!)
  'POST /api/crash': (req, res) => {
    send(res, 200, { instance: INSTANCE, message: 'Shutting down in 200 ms' });
    console.log(`[${INSTANCE}] crash requested, exiting`);
    setTimeout(() => process.exit(1), 200);
  },
};

const server = http.createServer((req, res) => {
  requestCount++;
  const url = new URL(req.url, 'http://localhost');
  const handler = routes[`${req.method} ${url.pathname}`];
  console.log(`[${INSTANCE}] ${req.method} ${url.pathname} from ${req.headers['x-real-ip'] || req.socket.remoteAddress}`);
  if (handler) return handler(req, res, url);
  send(res, 404, { instance: INSTANCE, error: 'Not found', path: url.pathname });
});

server.listen(PORT, () => console.log(`[${INSTANCE}] listening on port ${PORT}`));

// Graceful shutdown (docker stop / Ctrl+C)
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    console.log(`[${INSTANCE}] ${sig} received, closing`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
