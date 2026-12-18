import bcrypt from 'bcryptjs';
import { config, connectDb, createApp, createLogger, errorHandler, listen, notFound } from '@ipl/shared';
import authRoutes from './routes/auth.js';
import { User } from './models/User.js';

const logger = createLogger('auth-service');

async function ensureAdmin() {
  const { username, password } = config.admin;
  const existing = await User.findOne({ username });
  if (existing) {
    if (existing.role !== 'admin') await User.updateOne({ _id: existing._id }, { role: 'admin' });
    return;
  }
  await User.create({ username, displayName: 'Administrator', role: 'admin', passwordHash: await bcrypt.hash(password, 10) });
  logger.info(`admin user "${username}" created`);
}

async function main() {
  await connectDb(config.db.auth, logger);
  await User.init();
  await ensureAdmin();

  const app = createApp('auth-service');
  app.use('/api/auth', authRoutes);
  app.use(notFound);
  app.use(errorHandler(logger));
  listen(app, config.ports.auth, logger);
}

main().catch((err) => {
  logger.error(err);
  process.exit(1);
});
