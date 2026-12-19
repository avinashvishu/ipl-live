/**
 * API Gateway – the single entry point for the frontend.
 *   HTTP  /api/*  -> routed to the owning microservice
 *   WS    /ws/*   -> upgraded and proxied to the service that owns the socket
 */
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { config, createLogger } from '@ipl/shared';

const logger = createLogger('gateway');

const ROUTES = [
  { prefix: '/api/auth', target: config.urls.auth, name: 'auth-service' },
  { prefix: '/api/teams', target: config.urls.team, name: 'team-service' },
  { prefix: '/api/subscriptions', target: config.urls.notify, name: 'notification-service' },
  { prefix: '/api/notifications', target: config.urls.notify, name: 'notification-service' },
  { prefix: '/api/matches', target: config.urls.match, name: 'match-service' },
];
const WS_ROUTES = [
  { prefix: '/ws/notifications', target: config.urls.notify },
  { prefix: '/ws/live', target: config.urls.match },
];

const app = express();
app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', config.trustProxy);
app.use(helmet());
app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(morgan('[gateway] :method :url :status :response-time ms'));

// Brute-force protection on login / register.
app.use(['/api/auth/login', '/api/auth/register'], rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: 'draft-8', legacyHeaders: false }));

/** GET /api/health – gateway + every downstream service. */
app.get('/api/health', async (_req, res) => {
  const unique = [...new Map(ROUTES.map((r) => [r.name, r])).values()];
  const services = await Promise.all(
    unique.map(async (r) => {
      try {
        const resp = await fetch(`${r.target}/health`, { signal: AbortSignal.timeout(2000) });
        return { service: r.name, status: resp.ok ? 'ok' : 'down' };
      } catch {
        return { service: r.name, status: 'down' };
      }
    }),
  );
  const ok = services.every((s) => s.status === 'ok');
  res.status(ok ? 200 : 503).json({ gateway: 'ok', services });
});

const onError = (err, _req, res) => {
  logger.warn(`proxy error: ${err.message}`);
  if (res && typeof res.writeHead === 'function' && !res.headersSent) {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Service unavailable' }));
  } else res?.destroy?.();
};

// HTTP proxies (pathFilter keeps the full /api/... path when forwarding).
for (const r of ROUTES) {
  app.use(createProxyMiddleware({ target: r.target, changeOrigin: true, pathFilter: r.prefix, on: { error: onError } }));
}

// WebSocket proxies.
const wsProxies = WS_ROUTES.map((r) =>
  createProxyMiddleware({ target: r.target, changeOrigin: true, ws: true, pathFilter: r.prefix, on: { error: onError } }),
);
for (const p of wsProxies) app.use(p);

app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));

const server = app.listen(config.ports.gateway, () => logger.info(`listening on http://localhost:${config.ports.gateway}`));
server.on('upgrade', (req, socket, head) => {
  const idx = WS_ROUTES.findIndex((r) => req.url.startsWith(r.prefix));
  if (idx === -1) return socket.destroy();
  wsProxies[idx].upgrade(req, socket, head);
});
