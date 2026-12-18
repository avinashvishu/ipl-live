import { sendJson } from '@ipl/shared';

/** In-memory registry of open WebSocket connections, keyed by user id (a user can have many tabs). */
const sockets = new Map(); // userId -> Set<WebSocket>

export const hub = {
  add(userId, socket) {
    if (!sockets.has(userId)) sockets.set(userId, new Set());
    sockets.get(userId).add(socket);
  },
  remove(userId, socket) {
    const set = sockets.get(userId);
    if (!set) return;
    set.delete(socket);
    if (!set.size) sockets.delete(userId);
  },
  sendToUser(userId, payload) {
    const set = sockets.get(userId);
    if (!set) return 0;
    for (const s of set) sendJson(s, payload);
    return set.size;
  },
  stats() {
    let connections = 0;
    for (const set of sockets.values()) connections += set.size;
    return { onlineUsers: sockets.size, connections };
  },
};
