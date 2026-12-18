import type { Team } from '@/lib/types';
import { cx } from '@/lib/format';

const ORDER = ['CSK', 'MI', 'KKR', 'RCB', 'SRH', 'RR', 'GT', 'DC', 'PBKS', 'LSG'];

export function TitlesChart({ teams, followed }: { teams: Team[]; followed: Set<string> }) {
  const sorted = [...teams].sort((a, b) => b.titles - a.titles || ORDER.indexOf(a.short) - ORDER.indexOf(b.short));
  const max = Math.max(1, ...sorted.map((t) => t.titles));
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h3 className="font-bold">IPL titles</h3>
        <div className="flex gap-3 text-xs text-muted">
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-brand" />Following</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#e8eaee]" />Other</span>
        </div>
      </div>
      <div className="mt-4 flex h-40 items-end gap-2" role="img" aria-label="IPL titles per team">
        {sorted.map((t) => (
          <div key={t.id} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-xs font-bold tabular-nums">{t.titles}</span>
            <div
              className={cx('w-full rounded-t transition-all duration-500', followed.has(t.id) ? 'bg-brand' : 'bg-[#e8eaee]')}
              style={{ height: `${Math.max(3, (t.titles / max) * 100)}%` }}
              title={`${t.name}: ${t.titles}`}
            />
            <span className={cx('text-[10px]', followed.has(t.id) ? 'font-bold text-brand' : 'text-muted')}>{t.short}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function SeasonRecord({ teams }: { teams: Team[] }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h3 className="font-bold">Season record</h3>
        <div className="flex gap-3 text-xs text-muted">
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-win" />Won</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#dde1e7]" />Lost</span>
        </div>
      </div>
      {teams.length === 0 && <p className="mt-6 text-sm text-muted">Follow a team to see its record here.</p>}
      <ul className="mt-4 space-y-3">
        {teams.map((t) => {
          const played = t.wins + t.losses;
          const pct = played ? (t.wins / played) * 100 : 0;
          return (
            <li key={t.id} className="flex items-center gap-3 text-sm">
              <span className="w-10 font-bold">{t.short}</span>
              <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#dde1e7]">
                <div className="h-full rounded-full bg-win transition-all duration-500" style={{ width: `${pct}%` }} />
              </div>
              <span className="w-28 text-right text-muted tabular-nums">{t.wins}W {t.losses}L · <b className="text-ink">{t.points} pts</b></span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
