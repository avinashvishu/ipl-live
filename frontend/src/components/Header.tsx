'use client';

import Link from 'next/link';
import type { SocketStatus } from '@/lib/useSocket';
import type { User } from '@/lib/types';
import { cx } from '@/lib/format';

export function StreamBadge({ status }: { status: SocketStatus }) {
  const map = {
    open: { text: 'Stream live', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    connecting: { text: 'Connecting…', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    closed: { text: 'Offline', cls: 'bg-gray-100 text-gray-600 border-gray-200' },
  }[status];
  return <span className={cx('rounded-full border px-2.5 py-0.5 text-xs font-bold', map.cls)}>{map.text}</span>;
}

export function Header({ user, status, onLogout, active }: { user: User; status: SocketStatus; onLogout: () => void; active?: 'dashboard' | 'admin' }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between px-5">
        <div className="flex items-center gap-3">
          <Link href="/dashboard" className="text-lg"><span className="font-black">IPL</span> Live</Link>
          <StreamBadge status={status} />
          {user.role === 'admin' && (
            <nav className="ml-4 flex gap-1 text-sm">
              <Link href="/dashboard" className={cx('rounded px-3 py-1.5', active === 'dashboard' ? 'bg-[#f1f2f4] font-bold' : 'text-muted hover:text-ink')}>Dashboard</Link>
              <Link href="/admin" className={cx('rounded px-3 py-1.5', active === 'admin' ? 'bg-[#f1f2f4] font-bold' : 'text-muted hover:text-ink')}>Admin panel</Link>
            </nav>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
            {user.displayName.charAt(0).toUpperCase()}
          </span>
          <span className="hidden text-sm font-bold sm:inline">{user.displayName}</span>
          <button onClick={onLogout} className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-[#f6f7f8]">Log out</button>
        </div>
      </div>
    </header>
  );
}
