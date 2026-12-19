import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// Load the single root .env so every service shares the same configuration.
const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, '../../../.env'), quiet: true });

const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

const isProduction = process.env.NODE_ENV === 'production';

export const config = {
  isProduction,
  // Number of reverse proxies in front of the gateway (load balancer, CDN). Needed for correct client IPs.
  trustProxy: num(process.env.TRUST_PROXY, isProduction ? 1 : 0),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/?replicaSet=rs0&directConnection=true',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:3000').split(',').map((s) => s.trim()),
  db: {
    auth: process.env.AUTH_DB || 'ipl_auth',
    teams: process.env.TEAMS_DB || 'ipl_teams',
    notify: process.env.NOTIFY_DB || 'ipl_notify',
    match: process.env.MATCH_DB || 'ipl_matches',
  },
  ports: {
    // Hosting platforms (Render, Railway, Fly, Heroku…) inject PORT for the public service.
    gateway: num(process.env.GATEWAY_PORT || process.env.PORT, 4000),
    auth: num(process.env.AUTH_PORT, 4001),
    team: num(process.env.TEAM_PORT, 4002),
    notify: num(process.env.NOTIFY_PORT, 4003),
    match: num(process.env.MATCH_PORT, 4004),
  },
  urls: {
    auth: process.env.AUTH_SERVICE_URL || 'http://localhost:4001',
    team: process.env.TEAM_SERVICE_URL || 'http://localhost:4002',
    notify: process.env.NOTIFY_SERVICE_URL || 'http://localhost:4003',
    match: process.env.MATCH_SERVICE_URL || 'http://localhost:4004',
  },
  admin: {
    username: process.env.ADMIN_USERNAME || 'admin',
    password: process.env.ADMIN_PASSWORD || 'admin123',
  },
  simulator: {
    autostart: (process.env.SIMULATOR_AUTOSTART || 'true') === 'true',
    intervalMs: num(process.env.SIMULATOR_INTERVAL_MS, 4000),
  },
};

// Refuse to start in production with the development JWT secret.
if (isProduction && (!process.env.JWT_SECRET || config.jwtSecret.length < 32 || /change-me/.test(config.jwtSecret))) {
  console.error('FATAL: set JWT_SECRET to a random string of at least 32 characters in production.');
  process.exit(1);
}
