'use client';

import type { AppNotification } from '@/lib/types';
import { TeamBadge } from './TeamBadge';

export function Toasts({ toasts, onClose }: { toasts: AppNotification[]; onClose: (id: string) => void }) {
  return (
    <div className="pointer-events-none fixed right-5 bottom-5 z-50 flex w-80 flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto flex animate-slide-in gap-3 rounded-xl border border-line bg-white p-4 shadow-lg">
          <TeamBadge short={t.teamShort} size="sm" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-bold">{t.title}</p>
            <p className="truncate text-muted">{t.changes.map((c) => `${c.label}: ${c.value}`).join(' · ')}</p>
          </div>
          <button onClick={() => onClose(t.id)} className="self-start text-muted hover:text-ink" aria-label="Dismiss">×</button>
        </div>
      ))}
    </div>
  );
}
