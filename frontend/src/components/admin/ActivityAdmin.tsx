'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { AppNotification } from '@/lib/types';
import { timeAgo } from '@/lib/format';
import { TeamBadge } from '../TeamBadge';
import { Card, Notice } from './ui';

interface Stats {
  notifications: { total: number; unread: number };
  subscriptions: { total: number; byTeam: { team: string; followers: number; fieldLevel: number }[] };
  realtime: { onlineUsers: number; connections: number; watcherMode: string };
}
interface Health { gateway: string; services: { service: string; status: string }[] }

function Tile({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4 shadow-sm">
      <p className="text-[11px] font-bold tracking-widest text-muted">{label}</p>
      <p className="mt-1 text-3xl font-black tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function ActivityAdmin() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<(AppNotification & { userId: string })[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [s, r, h] = await Promise.all([
      api<Stats>('/api/notifications/admin/stats'),
      api<{ notifications: (AppNotification & { userId: string })[] }>('/api/notifications/admin/recent'),
      api<Health>('/api/health', { auth: false }).catch((e) => ({ gateway: 'ok', services: [], error: e.message }) as Health),
    ]);
    setStats(s);
    setRecent(r.notifications);
    setHealth(h);
  }, []);

  useEffect(() => {
    const first = setTimeout(() => load().catch((e) => setError(e.message)), 0);
    const t = setInterval(() => load().catch(() => {}), 5000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  return (
    <div className="space-y-6">
      {error && <Notice kind="error">{error}</Notice>}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Tile label="NOTIFICATIONS" value={stats?.notifications.total ?? '–'} hint={`${stats?.notifications.unread ?? 0} unread`} />
        <Tile label="SUBSCRIPTIONS" value={stats?.subscriptions.total ?? '–'} />
        <Tile label="ONLINE USERS" value={stats?.realtime.onlineUsers ?? '–'} hint={`${stats?.realtime.connections ?? 0} sockets`} />
        <Tile label="WATCHER" value={stats?.realtime.watcherMode === 'change-stream' ? 'Stream' : stats?.realtime.watcherMode === 'polling' ? 'Polling' : '–'} hint="how DB changes are detected" />
        <Tile label="SERVICES UP" value={health ? `${health.services.filter((s) => s.status === 'ok').length}/${health.services.length}` : '–'} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.4fr]">
        <Card title="Followers per team">
          {!stats?.subscriptions.byTeam.length && <p className="text-sm text-muted">No subscriptions yet.</p>}
          <ul className="space-y-2 text-sm">
            {stats?.subscriptions.byTeam.map((b) => (
              <li key={b.team} className="flex items-center justify-between">
                <span className="flex items-center gap-2"><TeamBadge short={b.team} size="sm" /> {b.team}</span>
                <span>{b.followers} follower{b.followers === 1 ? '' : 's'} <span className="text-muted">· {b.fieldLevel} field-level</span></span>
              </li>
            ))}
          </ul>
          {health && (
            <div className="mt-6 border-t border-line pt-4">
              <p className="mb-2 text-sm font-bold">Service health</p>
              <ul className="space-y-1 text-sm">
                {health.services.map((s) => (
                  <li key={s.service} className="flex justify-between">
                    <span>{s.service}</span>
                    <span className={s.status === 'ok' ? 'text-win' : 'text-live'}>{s.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
        <Card title="Latest notifications (all users)">
          {!recent.length && <p className="text-sm text-muted">Nothing sent yet. Edit a team that someone follows.</p>}
          <ul className="max-h-[480px] space-y-3 overflow-y-auto">
            {recent.map((n) => (
              <li key={n.id} className="flex gap-3 border-b border-line pb-3 text-sm last:border-0">
                <TeamBadge short={n.teamShort} size="sm" />
                <div className="flex-1">
                  <p><b>{n.title}</b> <span className="text-muted">· {timeAgo(n.createdAt)} · {n.read ? 'read' : 'unread'}</span></p>
                  <p className="text-muted">{n.changes.map((c) => `${c.label}: ${c.value}`).join(' · ')}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
