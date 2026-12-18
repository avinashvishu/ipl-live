import { URL } from 'node:url';
import {
  config, connectDb, createApp, createLogger, createWsServer, errorHandler, listen, notFound,
  sendJson, verifyToken, watchCollection,
} from '@ipl/shared';
import subscriptionRoutes from './routes/subscriptions.js';
import notificationRoutes from './routes/notifications.js';
import { Notification } from './models/Notification.js';
import { Subscription } from './models/Subscription.js';
import { resumeStore } from './models/StreamState.js';
import { hub } from './hub.js';
import { handleTeamChange } from './notifier.js';
import { watcherState } from './watcherState.js';

const logger = createLogger('notification-service');

async function main() {
  const connection = await connectDb(config.db.notify, logger);
  await Promise.all([Notification.init(), Subscription.init()]);

  const app = createApp('notification-service');
  app.use('/api/subscriptions', subscriptionRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use(notFound);
  app.use(errorHandler(logger));
  const server = listen(app, config.ports.notify, logger);

  // ---- WebSocket: ws://host/ws/notifications?token=<JWT> ----
  createWsServer({
    server,
    path: '/ws/notifications',
    logger,
    onConnection: async (socket, req) => {
      const token = new URL(req.url, 'http://x').searchParams.get('token');
      let user;
      try {
        const p = verifyToken(token || '');
        user = { id: p.sub, username: p.username };
      } catch {
        sendJson(socket, { type: 'error', error: 'unauthorized' });
        return socket.close(4401, 'unauthorized');
      }
      hub.add(user.id, socket);
      socket.on('close', () => hub.remove(user.id, socket));
      socket.on('message', (raw) => {
        // Simple client ping support: {"type":"ping"}
        try { if (JSON.parse(raw).type === 'ping') sendJson(socket, { type: 'pong' }); } catch { /* ignore */ }
      });
      const unreadCount = await Notification.countDocuments({ userId: user.id, read: false });
      sendJson(socket, { type: 'hello', user, unreadCount, watcherMode: watcherState.mode });
    },
  });

  // ---- Subscribe to every change of the teams collection (API, scripts and mongosh alike) ----
  const watcher = await watchCollection({
    connection,
    dbName: config.db.teams,
    collection: 'teams',
    logger,
    resumeStore: resumeStore('teams'),
    onChange: (evt) => handleTeamChange(evt, logger),
  });
  watcherState.mode = watcher.mode;
}

main().catch((err) => {
  logger.error(err);
  process.exit(1);
});
