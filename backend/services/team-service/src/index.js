import { config, connectDb, createApp, createLogger, errorHandler, listen, notFound } from '@ipl/shared';
import teamRoutes from './routes/teams.js';
import { Team } from './models/Team.js';
import { seedIfEmpty } from './seed.js';

const logger = createLogger('team-service');

/**
 * Enable pre-images on the teams collection (MongoDB 6+). This lets the notification
 * service see the previous value of each changed field, even for changes made in mongosh.
 * Best effort – older servers / standalone instances simply skip it.
 */
async function enablePreImages(connection) {
  try {
    await connection.db.command({ collMod: 'teams', changeStreamPreAndPostImages: { enabled: true } });
    logger.info('change stream pre-images enabled on teams');
  } catch (err) {
    logger.warn(`could not enable pre-images (${err.codeName || err.message}) – previous values will be omitted`);
  }
}

async function main() {
  const connection = await connectDb(config.db.teams, logger);
  await Team.init();
  await seedIfEmpty(logger);
  await enablePreImages(connection);

  const app = createApp('team-service');
  app.use('/api/teams', teamRoutes);
  app.use(notFound);
  app.use(errorHandler(logger));
  listen(app, config.ports.team, logger);
}

main().catch((err) => {
  logger.error(err);
  process.exit(1);
});
