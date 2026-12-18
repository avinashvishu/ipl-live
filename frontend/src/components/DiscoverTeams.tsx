'use client';

import { useState } from 'react';
import type { Team } from '@/lib/types';
import { TeamBadge } from './TeamBadge';

export function DiscoverTeams({ teams, onFollow }: { teams: Team[]; onFollow: (teamId: string) => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  if (!teams.length) return <p className="text-sm text-muted">You follow every team. Nice!</p>;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {teams.map((t) => (
        <article key={t.id} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-sm">
          <TeamBadge short={t.short} tone="light" />
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] leading-tight">{t.name}</h3>
            <p className="mt-0.5 text-xs text-muted">{t.titles} title{t.titles === 1 ? '' : 's'} · {t.captain}</p>
          </div>
          <button
            disabled={busy === t.id}
            onClick={async () => { setBusy(t.id); try { await onFollow(t.id); } finally { setBusy(null); } }}
            className="rounded-md border border-brand/30 bg-brand/10 px-3.5 py-1.5 text-sm text-brand transition hover:bg-brand hover:text-white disabled:opacity-50"
          >
            Follow
          </button>
        </article>
      ))}
    </div>
  );
}
