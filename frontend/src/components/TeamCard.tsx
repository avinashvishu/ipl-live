'use client';

import { useState } from 'react';
import type { Subscription, Team, TeamFieldKey } from '@/lib/types';
import { FOLLOWABLE_FIELDS } from '@/lib/types';
import { cx } from '@/lib/format';
import { TeamBadge } from './TeamBadge';

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg bg-[#f5f6f7] px-3 py-2.5">
      <p className="text-[10px] font-bold tracking-widest text-muted">{label}</p>
      <p className="mt-0.5 text-xl font-black tabular-nums">{value}</p>
    </div>
  );
}

export function TeamCard({ team, sub, highlight, onUnfollow, onFieldsChange }: {
  team: Team;
  sub: Subscription;
  highlight: boolean;
  onUnfollow: () => Promise<void>;
  onFieldsChange: (fields: TeamFieldKey[]) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const following = new Set(sub.fields);

  const toggle = async (key: TeamFieldKey | 'everything') => {
    let next: TeamFieldKey[];
    if (key === 'everything') next = [];
    else {
      const s = new Set(following);
      if (s.has(key)) s.delete(key);
      else s.add(key);
      next = [...s];
      // Selecting every individual field is the same as "Everything".
      if (next.length === FOLLOWABLE_FIELDS.length) next = [];
    }
    setBusy(true);
    try {
      await onFieldsChange(next);
    } finally {
      setBusy(false);
    }
  };

  const summary = sub.everything ? 'All updates' : `${sub.fields.length} field${sub.fields.length === 1 ? '' : 's'}`;
  const isFollowed = (k: TeamFieldKey) => sub.everything || following.has(k);

  return (
    <article className={cx('rounded-2xl border border-line bg-white p-5 shadow-sm transition', highlight && 'animate-flash')}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <TeamBadge short={team.short} />
          <div>
            <h3 className="text-[17px] font-bold leading-tight">{team.name}</h3>
            <p className="text-sm text-muted">{summary} · {sub.notificationCount} notification{sub.notificationCount === 1 ? '' : 's'}</p>
          </div>
        </div>
        <button
          onClick={async () => { setBusy(true); try { await onUnfollow(); } finally { setBusy(false); } }}
          disabled={busy}
          className="rounded-md px-3 py-1.5 text-sm hover:bg-[#f3f4f6] disabled:opacity-50"
        >
          Unfollow
        </button>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2.5">
        <Stat label="TITLES" value={team.titles} />
        <Stat label="RECORD" value={`${team.wins}–${team.losses}`} />
        <Stat label="POINTS" value={team.points} />
      </div>

      <dl className="mt-4 space-y-2 border-b border-line pb-4 text-sm">
        {([['Captain', team.captain, 'captain'], ['Head coach', team.headCoach, 'headCoach'], ['Home ground', team.homeGround, 'homeGround']] as const).map(([label, value, key]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="flex items-center gap-2 text-muted">
              <span className={cx('h-1.5 w-1.5 rounded-full', isFollowed(key) ? 'bg-brand' : 'bg-gray-300')} />
              {label}
            </dt>
            <dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-3 text-sm">Notify me about</p>
      <div className={cx('mt-2 flex flex-wrap gap-1.5', busy && 'pointer-events-none opacity-60')}>
        <Chip active={sub.everything} onClick={() => toggle('everything')}>Everything</Chip>
        {FOLLOWABLE_FIELDS.map((f) => (
          <Chip key={f.key} active={!sub.everything && following.has(f.key)} onClick={() => toggle(f.key)}>{f.label}</Chip>
        ))}
      </div>
    </article>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cx('rounded-full border px-3 py-1 text-sm transition', active ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink hover:border-gray-300')}
    >
      {children}
    </button>
  );
}
