'use client';

import type { Scorecard as Score } from '@/lib/types';
import type { SocketStatus } from '@/lib/useSocket';
import { cx } from '@/lib/format';

function Ball({ b, last }: { b: string; last: boolean }) {
  const style =
    b === 'W' ? 'bg-live text-white'
      : b === '6' ? 'bg-brand text-white'
        : b === '4' ? 'bg-brand/15 text-brand'
          : b === 'Wd' || b === 'Nb' ? 'bg-amber-100 text-amber-800'
            : 'bg-[#eef0f2] text-ink';
  return (
    <span className={cx('flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold', style, last && 'ring-2 ring-brand ring-offset-2')}>
      {b}
    </span>
  );
}

export function Scorecard({ match, status }: { match: Score | null; status: SocketStatus }) {
  if (!match) {
    return (
      <div className="rounded-2xl bg-ink p-6 text-white/70">
        {status === 'open' ? 'No match in progress right now.' : 'Connecting to the live score feed…'}
      </div>
    );
  }
  const progress = Math.min(100, (Number(match.overs.split('.')[0]) * 6 + Number(match.overs.split('.')[1])) / (match.totalOvers * 6) * 100);
  const live = match.status === 'live';
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm" aria-label="Live scorecard">
      <div className="bg-ink px-6 pt-5 pb-6 text-white">
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-3">
            <span className={cx('rounded-full px-2.5 py-0.5 text-[11px] font-black tracking-wider', live ? 'bg-live' : 'bg-white/20')}>
              {live ? '● LIVE' : match.status === 'innings-break' ? 'INNINGS BREAK' : 'RESULT'}
            </span>
            <span className="text-white/80">{match.title}</span>
          </div>
          <span className="flex items-center gap-1.5 text-xs text-white/70">
            <span className={cx('h-2 w-2 rounded-full', status === 'open' ? 'bg-emerald-400' : 'bg-amber-400')} />
            {status === 'open' ? 'Feed live' : 'Reconnecting'}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <p className="flex items-baseline gap-3">
            <span className="text-xl font-bold text-brand">{match.battingTeam.short}</span>
            <span className="text-6xl font-black tabular-nums">{match.runs}/{match.wickets}</span>
          </p>
          <div className="flex gap-8 text-right">
            {match.target && (
              <div>
                <p className="text-[10px] font-bold tracking-widest text-white/60">TARGET</p>
                <p className="text-2xl font-bold tabular-nums">{match.target}</p>
              </div>
            )}
            <div>
              <p className="text-[10px] font-bold tracking-widest text-white/60">OVERS</p>
              <p className="text-2xl font-bold tabular-nums">{match.overs} <span className="font-normal text-white/50">/ {match.totalOvers}</span></p>
            </div>
            <div>
              <p className="text-[10px] font-bold tracking-widest text-white/60">RUN RATE</p>
              <p className="text-2xl font-bold tabular-nums">{match.runRate.toFixed(2)}</p>
            </div>
          </div>
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${progress}%` }} />
        </div>
        <p className="mt-3 text-sm text-white/70" aria-live="polite">
          {match.result || (match.target && match.runsNeeded !== null
            ? `${match.battingTeam.short} need ${match.runsNeeded} from ${match.ballsLeft} balls${match.requiredRunRate ? ` · RRR ${match.requiredRunRate}` : ''}`
            : match.firstInnings ? `1st innings: ${match.firstInnings.team} ${match.firstInnings.runs}/${match.firstInnings.wickets}` : match.lastEvent)}
        </p>
      </div>

      <div className="grid md:grid-cols-[1fr_1fr]">
        <div className="border-b border-line p-6 md:border-r md:border-b-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[11px] tracking-widest text-muted">
                <th className="pb-2 text-left font-bold">BATTER</th>
                <th className="pb-2 text-right font-bold">R</th>
                <th className="pb-2 text-right font-bold">B</th>
                <th className="pb-2 text-right font-bold">SR</th>
              </tr>
            </thead>
            <tbody>
              {match.batters.map((b) => (
                <tr key={b.name}>
                  <td className="py-1.5 text-[15px]">
                    {b.name}
                    {b.onStrike && <span className="ml-0.5 text-brand" title="On strike">*</span>}
                  </td>
                  <td className="py-1.5 text-right text-[15px] font-bold tabular-nums">{b.runs}</td>
                  <td className="py-1.5 text-right tabular-nums text-muted">{b.balls}</td>
                  <td className="py-1.5 text-right tabular-nums text-muted">{b.strikeRate.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {match.bowler && (
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="text-[11px] tracking-widest text-muted">
                  <th className="pb-2 text-left font-bold">BOWLER</th>
                  <th className="pb-2 text-right font-bold">O</th>
                  <th className="pb-2 text-right font-bold">R-W</th>
                  <th className="pb-2 text-right font-bold">ECON</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="py-1.5 text-[15px]">{match.bowler.name}</td>
                  <td className="py-1.5 text-right tabular-nums">{match.bowler.overs}</td>
                  <td className="py-1.5 text-right font-bold tabular-nums">{match.bowler.runs}-{match.bowler.wickets}</td>
                  <td className="py-1.5 text-right tabular-nums text-muted">{match.bowler.economy.toFixed(1)}</td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
        <div className="p-6">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold tracking-widest text-muted">THIS OVER · {match.overNumber}</p>
            <p className="text-sm">{match.thisOverRuns} runs</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {match.thisOver.length === 0 && <p className="text-sm text-muted">New over about to start…</p>}
            {match.thisOver.map((b, i) => <Ball key={i} b={b} last={i === match.thisOver.length - 1} />)}
          </div>
          {match.lastEvent && <p className="mt-5 text-sm text-muted">{match.lastEvent}</p>}
        </div>
      </div>
    </section>
  );
}
