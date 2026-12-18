import { WebSocketServer } from 'ws';

/**
 * Attaches a WebSocket server to an existing HTTP server on a given path and keeps
 * connections alive with ping/pong heartbeats (dead sockets are terminated).
 */
export function createWsServer({ server, path, onConnection, logger, heartbeatMs = 30000 }) {
  const wss = new WebSocketServer({ server, path });
  wss.on('connection', (socket, req) => {
    socket.isAlive = true;
    socket.on('pong', () => { socket.isAlive = true; });
    socket.on('error', (err) => logger?.warn(`ws error: ${err.message}`));
    Promise.resolve(onConnection(socket, req)).catch((err) => {
      logger?.error('ws connection handler failed', err);
      socket.close(1011, 'server error');
    });
  });
  const interval = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.isAlive) { socket.terminate(); continue; }
      socket.isAlive = false;
      socket.ping();
    }
  }, heartbeatMs);
  wss.on('close', () => clearInterval(interval));
  logger?.info(`WebSocket server ready at ${path}`);
  return wss;
}

export function sendJson(socket, payload) {
  if (socket.readyState === 1) socket.send(JSON.stringify(payload));
}
