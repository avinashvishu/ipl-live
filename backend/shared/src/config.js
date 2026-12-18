import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// Load the single root .env so every service shares the same configuration.
const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, '../../../.env'), quiet: true });

const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export const config = {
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
    gateway: num(process.env.GATEWAY_PORT, 4000),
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
