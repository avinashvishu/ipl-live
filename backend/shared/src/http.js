import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { ZodError } from 'zod';
import { config } from './config.js';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Creates an Express app with the common middleware stack used by every service. */
export function createApp(serviceName) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan(`[${serviceName}] :method :url :status :response-time ms`));
  app.get('/health', (_req, res) => res.json({ service: serviceName, status: 'ok', time: new Date().toISOString() }));
  return app;
}

/** Validates req.body (or another key) with a zod schema and replaces it with the parsed value. */
export const validate = (schema, key = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[key] ?? {});
  if (!result.success) return next(result.error);
  if (key === 'body') req.body = result.data;
  else req.validated = { ...(req.validated || {}), [key]: result.data };
  next();
};

export function notFound(_req, _res, next) {
  next(new HttpError(404, 'Route not found'));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(logger) {
  return (err, _req, res, _next) => {
    if (err instanceof ZodError) {
      return res.status(400).json({
        error: 'Validation failed',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'Duplicate value', details: err.keyValue });
    }
    if (err?.name === 'CastError') {
      return res.status(400).json({ error: `Invalid ${err.path}` });
    }
    const status = err.status || 500;
    if (status >= 500) logger?.error(err);
    res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message, details: err.details });
  };
}

export function listen(app, port, logger) {
  const server = app.listen(port, () => logger.info(`listening on http://localhost:${port}`));
  return server;
}
