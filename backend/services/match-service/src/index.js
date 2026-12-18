import {
  config, connectDb, createApp, createLogger, createWsServer, errorHandler, listen, notFound, sendJson, watchCollection,
} from '@ipl/shared';
import { Match } from './models/Match.js';
import { Simulator } from './simulator.js';
import { matchRoutes } from './routes/matches.js';
import { toScorecard } from './scorecard.js';

const logger = createLogger('match-service');

async function main() {
  const connection = await connectDb(config.db.match, logger);
  await Match.init();

  const simulator = new Simulator(logger);
  const app = createApp('match-service');
  app.use('/api/matches', matchRoutes(simulator));
  app.use(notFound);
  app.use(errorHandler(logger));
  const server = listen(app, config.ports.match, logger);

  // ---- WebSocket: ws://host/ws/live – public live scorecard feed ----
  const wss = createWsServer({
    server,
    path: '/ws/live',
    logger,
    onConnection: async (socket) => {
      sendJson(socket, { type: 'score', match: toScorecard(await simulator.current()) });
    },
  });

  // Broadcast the latest match whenever the matches collection changes (simulator, admin or mongosh).
  await watchCollection({
    connection,
    dbName: config.db.match,
    collection: 'matches',
    logger,
    pollIntervalMs: 1000,
    onChange: async (evt) => {
      if (!evt.fullDocument) return;
      const current = await simulator.current();
      if (!current || String(current._id) !== String(evt.documentKey._id)) return; // ignore old matches
      const payload = { type: 'score', match: toScorecard(evt.fullDocument) };
      for (const client of wss.clients) sendJson(client, payload);
    },
  });

  await simulator.init();
}

main().catch((err) => {
  logger.error(err);
  process.exit(1);
});
