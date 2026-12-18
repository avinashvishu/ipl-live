'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useLiveScore } from '@/lib/useLiveScore';
import { Scorecard } from '../Scorecard';
import { Button, Card, Notice } from './ui';

interface SimStatus { running: boolean; intervalMs: number; outcomes: string[] }

export function MatchAdmin() {
  const live = useLiveScore();
  const [sim, setSim] = useState<SimStatus | null>(null);
  const [teamCodes, setTeamCodes] = useState<string[]>([]);
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [overs, setOvers] = useState(20);
  const [interval, setIntervalMs] = useState(4000);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    api<{ simulator: SimStatus; teams: string[] }>('/api/matches/simulator')
      .then((res) => { if (active) { setSim(res.simulator); setTeamCodes(res.teams); setIntervalMs(res.simulator.intervalMs); } })
      .catch((e) => active && setMsg({ kind: 'error', text: e.message }));
    return () => { active = false; };
  }, []);

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setMsg(null);
    try {
      const res = (await fn()) as { simulator?: SimStatus };
      if (res?.simulator) setSim(res.simulator);
      if (ok) setMsg({ kind: 'ok', text: ok });
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
      <div className="space-y-4">
        <Scorecard match={live.match} status={live.status} />
        <p className="text-xs text-muted">This preview listens to the same <code>/ws/live</code> WebSocket the users see.</p>
      </div>
      <div className="space-y-6">
        <Card title="Simulator">
          <p className="text-sm">
            Status:{' '}
            <b className={sim?.running ? 'text-win' : 'text-muted'}>{sim ? (sim.running ? 'Running' : 'Paused') : '…'}</b>
            {sim && <span className="text-muted"> · one ball every {(sim.intervalMs / 1000).toFixed(1)}s</span>}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button disabled={!sim || sim.running} onClick={() => act(() => api('/api/matches/simulator/start', { method: 'POST' }))}>Start</Button>
            <Button variant="ghost" disabled={!sim || !sim.running} onClick={() => act(() => api('/api/matches/simulator/pause', { method: 'POST' }))}>Pause</Button>
          </div>
          <label className="mt-4 block text-sm">
            <span className="font-bold">Ball interval: {(interval / 1000).toFixed(1)}s</span>
            <input type="range" min={500} max={10000} step={500} value={interval} onChange={(e) => setIntervalMs(Number(e.target.value))} className="mt-2 w-full accent-brand" />
          </label>
          <Button variant="ghost" className="mt-2" onClick={() => act(() => api('/api/matches/simulator', { method: 'PATCH', body: { intervalMs: interval } }), 'Speed updated')}>Apply speed</Button>
        </Card>

        <Card title="Bowl a ball manually">
          <p className="mb-3 text-xs text-muted">Writes one ball to MongoDB; the change stream pushes it to every viewer.</p>
          <div className="flex flex-wrap gap-2">
            {(sim?.outcomes || []).map((o) => (
              <button key={o} onClick={() => act(() => api('/api/matches/live/ball', { method: 'POST', body: { outcome: o } }))} className="h-10 min-w-10 rounded-full border border-line px-3 text-sm font-bold hover:border-brand hover:text-brand">
                {o}
              </button>
            ))}
            <Button variant="ghost" onClick={() => act(() => api('/api/matches/live/ball', { method: 'POST', body: {} }))}>Random</Button>
          </div>
        </Card>

        <Card title="Start a new match">
          <div className="grid grid-cols-3 gap-2 text-sm">
            <select value={teamA} onChange={(e) => setTeamA(e.target.value)} className="rounded-md border border-line px-2 py-2" aria-label="Batting first">
              <option value="">Random</option>
              {teamCodes.map((c) => <option key={c}>{c}</option>)}
            </select>
            <select value={teamB} onChange={(e) => setTeamB(e.target.value)} className="rounded-md border border-line px-2 py-2" aria-label="Bowling first">
              <option value="">Random</option>
              {teamCodes.map((c) => <option key={c}>{c}</option>)}
            </select>
            <input type="number" min={1} max={50} value={overs} onChange={(e) => setOvers(Number(e.target.value))} className="rounded-md border border-line px-2 py-2" aria-label="Overs" />
          </div>
          <p className="mt-1 text-xs text-muted">Batting first · Bowling first · Overs</p>
          <Button className="mt-3" onClick={() => act(() => api('/api/matches/new', { method: 'POST', body: teamA && teamB ? { teamA, teamB, totalOvers: overs } : { totalOvers: overs } }), 'New match started')}>
            Start new match
          </Button>
        </Card>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      </div>
    </div>
  );
}
