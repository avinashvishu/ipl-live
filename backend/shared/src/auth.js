import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { HttpError } from './http.js';

export function signToken(user) {
  return jwt.sign(
    { sub: String(user._id), username: user.username, role: user.role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn },
  );
}

export function verifyToken(token) {
  return jwt.verify(token, config.jwtSecret);
}

function readBearer(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' ? token : null;
}

/** Express middleware: requires a valid JWT and exposes req.user = { id, username, role }. */
export function requireAuth(req, _res, next) {
  const token = readBearer(req);
  if (!token) return next(new HttpError(401, 'Authentication required'));
  try {
    const payload = verifyToken(token);
    req.user = { id: payload.sub, username: payload.username, role: payload.role };
    next();
  } catch {
    next(new HttpError(401, 'Invalid or expired token'));
  }
}

/** Express middleware: must run after requireAuth. */
export function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') return next(new HttpError(403, 'Admin access required'));
  next();
}
