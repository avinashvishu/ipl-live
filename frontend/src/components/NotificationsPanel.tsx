'use client';

import { useEffect, useState } from 'react';
import type { AppNotification } from '@/lib/types';
import { cx, timeAgo } from '@/lib/format';
import { TeamBadge } from './TeamBadge';

export function NotificationsPanel({ items, unreadCount, onMarkAllRead, onMarkRead, loading }: {
  items: AppNotification[];
  unreadCount: number;
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  loading: boolean;
}) {
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000); // keep "x min ago" fresh
    return () => clearInterval(t);
  }, []);
  const list = tab === 'unread' ? items.filter((n) => !n.read) : items;

  return (
    <aside className="flex max-h-[calc(100vh-5.5rem)] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm lg:sticky lg:top-[4.5rem]" aria-label="Notifications">
      <div className="px-5 pt-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Notifications</h2>
          <button onClick={onMarkAllRead} disabled={!unreadCount} className="text-sm text-brand hover:underline disabled:text-muted disabled:no-underline">Mark all read</button>
        </div>
        <div className="mt-4 grid grid-cols-2 rounded-lg border border-line text-sm">
          {(['all', 'unread'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cx('flex items-center justify-center gap-2 py-2', t === 'unread' && 'border-l border-line', tab === t ? 'text-brand' : 'bg-[#f6f7f8] text-muted')}
            >
              {t === 'all' ? 'All' : 'Unread'}
              <span className={cx('rounded-full px-1.5 text-[11px]', tab === t ? 'bg-brand/10 text-brand' : 'bg-gray-200 text-muted')}>
                {t === 'all' ? items.length : unreadCount}
              </span>
            </button>
          ))}
        </div>
      </div>

      <ul className="mt-4 flex-1 overflow-y-auto">
        {loading && <li className="px-5 py-8 text-center text-sm text-muted">Loading…</li>}
        {!loading && list.length === 0 && (
          <li className="px-5 py-10 text-center text-sm text-muted">
            {tab === 'unread' ? 'You are all caught up.' : 'No notifications yet. Follow a team to start receiving updates.'}
          </li>
        )}
        {list.map((n) => (
          <li
            key={n.id}
            onClick={() => !n.read && onMarkRead(n.id)}
            className={cx('flex cursor-default gap-3 border-b border-line px-5 py-4 animate-slide-in', !n.read && 'cursor-pointer bg-[#eef3fb]')}
          >
            <TeamBadge short={n.teamShort} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[15px]">{n.title}</p>
                {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}
              </div>
              {n.changes.length === 1 ? (
                <p className="text-[15px] font-bold break-words">{String(n.changes[0].value)}</p>
              ) : (
                <table className="mt-1.5 w-full overflow-hidden rounded-lg border border-line bg-white text-sm">
                  <tbody>
                    {n.changes.map((c) => (
                      <tr key={c.field} className="border-b border-line last:border-0">
                        <td className="w-24 px-3 py-1.5 text-muted">{c.label}</td>
                        <td className="px-3 py-1.5 font-bold break-words">{String(c.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="mt-1 text-xs text-muted">{n.teamName} · {timeAgo(n.createdAt, now)}</p>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}
