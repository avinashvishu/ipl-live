'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, WS_URL } from './api';
import { useSocket } from './useSocket';
import type { AppNotification } from './types';

type ServerMessage =
  | { type: 'hello'; unreadCount: number }
  | { type: 'notification'; notification: AppNotification }
  | { type: 'read-all' }
  | { type: 'read'; id: string; unreadCount: number };

/**
 * Loads the user's stored notifications (including ones created while logged out)
 * and then receives new ones in real time over /ws/notifications.
 */
export function useNotifications(token: string | null, onNew?: (n: AppNotification) => void) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await api<{ notifications: AppNotification[]; unreadCount: number }>('/api/notifications?limit=100');
    setItems(res.notifications);
    setUnreadCount(res.unreadCount);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    api<{ notifications: AppNotification[]; unreadCount: number }>('/api/notifications?limit=100')
      .then((res) => { if (active) { setItems(res.notifications); setUnreadCount(res.unreadCount); } })
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [token]);

  const status = useSocket<ServerMessage>(token ? `${WS_URL}/ws/notifications?token=${encodeURIComponent(token)}` : null, (msg) => {
    switch (msg.type) {
      case 'hello':
        // (Re)connected – resync in case anything arrived while the socket was down.
        load().catch(() => {});
        break;
      case 'notification':
        setItems((prev) => (prev.some((p) => p.id === msg.notification.id) ? prev : [msg.notification, ...prev]));
        setUnreadCount((c) => c + 1);
        onNew?.(msg.notification);
        break;
      case 'read-all':
        setItems((prev) => prev.map((n) => ({ ...n, read: true })));
        setUnreadCount(0);
        break;
      case 'read':
        setItems((prev) => prev.map((n) => (n.id === msg.id ? { ...n, read: true } : n)));
        setUnreadCount(msg.unreadCount);
        break;
    }
  });

  const markAllRead = useCallback(async () => {
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    await api('/api/notifications/read-all', { method: 'POST' });
  }, []);

  const markRead = useCallback(async (id: string) => {
    const res = await api<{ unreadCount: number }>(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setUnreadCount(res.unreadCount);
  }, []);

  return { items, unreadCount, loading, status, markAllRead, markRead, reload: load };
}
