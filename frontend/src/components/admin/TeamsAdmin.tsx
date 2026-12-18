'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { TEAM_FIELDS, type Team, type TeamFieldKey } from '@/lib/types';
import { cx } from '@/lib/format';
import { TeamBadge } from '../TeamBadge';
import { Button, Card, Notice } from './ui';

type Draft = Record<TeamFieldKey, string>;
const toDraft = (t: Team): Draft => Object.fromEntries(TEAM_FIELDS.map((f) => [f.key, String(t[f.key])])) as Draft;

export function TeamsAdmin() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await api<{ teams: Team[] }>('/api/teams', { auth: false });
    setTeams(res.teams);
    return res.teams;
  }, []);

  useEffect(() => {
    let active = true;
    api<{ teams: Team[] }>('/api/teams', { auth: false })
      .then(({ teams: t }) => {
        if (!active) return;
        setTeams(t);
        if (t[0]) { setSelectedId(t[0].id); setDraft(toDraft(t[0])); }
      })
      .catch((e) => active && setMsg({ kind: 'error', text: e.message }));
    // Pick up changes made elsewhere (other admins, scripts, mongosh).
    const refresh = setInterval(() => load().catch(() => {}), 10000);
    return () => { active = false; clearInterval(refresh); };
  }, [load]);

  const selected = teams.find((t) => t.id === selectedId) || null;
  const changed = useMemo(() => {
    if (!selected || !draft) return [];
    return TEAM_FIELDS.filter((f) => String(selected[f.key]) !== draft[f.key].trim());
  }, [selected, draft]);

  const select = (t: Team) => { setSelectedId(t.id); setDraft(toDraft(t)); setMsg(null); };

  const act = async (fn: () => Promise<string>) => {
    setBusy(true);
    setMsg(null);
    try {
      const text = await fn();
      const fresh = await load();
      const cur = fresh.find((t) => t.id === selectedId);
      if (cur) setDraft(toDraft(cur));
      setMsg({ kind: 'ok', text });
    } catch (e) {
      setMsg({ kind: 'error', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const save = () => act(async () => {
    const body = Object.fromEntries(changed.map((f) => [f.key, f.type === 'number' ? Number(draft![f.key]) : draft![f.key].trim()]));
    const res = await api<{ changedFields: string[] }>(`/api/teams/${selectedId}`, { method: 'PATCH', body });
    return res.changedFields.length
      ? `Saved ${res.changedFields.length} field(s). Subscribers get ONE grouped notification.`
      : 'Nothing changed.';
  });

  const result = (r: 'win' | 'loss' | 'no-result') => act(async () => {
    await api(`/api/teams/${selectedId}/result`, { method: 'POST', body: { result: r } });
    return `Recorded a ${r} for ${selected?.short}.`;
  });

  const reset = () => act(async () => {
    if (!window.confirm('Reset all 10 teams to their default values? Followers will be notified of every change.')) throw new Error('Reset cancelled');
    const res = await api<{ changedTeams: number }>('/api/teams/admin/reset', { method: 'POST' });
    return `Reset complete – ${res.changedTeams} team(s) changed.`;
  });

  return (
    <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
      <Card title="Teams" actions={<Button variant="danger" onClick={reset} disabled={busy}>Reset to defaults</Button>}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[11px] tracking-widest text-muted">
                <th className="py-2 pr-2 font-bold">TEAM</th>
                <th className="py-2 pr-2 font-bold">CAPTAIN</th>
                <th className="py-2 pr-2 font-bold">COACH</th>
                <th className="py-2 pr-2 text-right font-bold">TITLES</th>
                <th className="py-2 pr-2 text-right font-bold">W-L</th>
                <th className="py-2 text-right font-bold">PTS</th>
              </tr>
            </thead>
            <tbody>
              {teams.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => select(t)}
                  className={cx('cursor-pointer border-b border-line last:border-0 hover:bg-[#f6f7f8]', t.id === selectedId && 'bg-brand/5')}
                >
                  <td className="py-2.5 pr-2">
                    <span className="flex items-center gap-2"><TeamBadge short={t.short} size="sm" /> {t.name}</span>
                  </td>
                  <td className="py-2.5 pr-2">{t.captain}</td>
                  <td className="py-2.5 pr-2">{t.headCoach}</td>
                  <td className="py-2.5 pr-2 text-right tabular-nums">{t.titles}</td>
                  <td className="py-2.5 pr-2 text-right tabular-nums">{t.wins}-{t.losses}</td>
                  <td className="py-2.5 text-right font-bold tabular-nums">{t.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {selected && draft && (
        <Card title={`Edit ${selected.name}`}>
          <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              {TEAM_FIELDS.map((f) => {
                const dirty = String(selected[f.key]) !== draft[f.key].trim();
                return (
                  <label key={f.key} className={cx('block text-sm', f.type === 'string' && f.key !== 'short' && 'col-span-2')}>
                    <span className="mb-1 flex items-center gap-1.5 font-bold">
                      {f.label}
                      {dirty && <span className="rounded bg-amber-100 px-1.5 text-[10px] text-amber-800">changed</span>}
                    </span>
                    <input
                      type={f.type === 'number' ? 'number' : 'text'}
                      min={f.type === 'number' ? 0 : undefined}
                      value={draft[f.key]}
                      onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                      className={cx('w-full rounded-md border px-3 py-2 outline-none focus:ring-2 focus:ring-brand/20', dirty ? 'border-amber-400' : 'border-line')}
                    />
                  </label>
                );
              })}
            </div>
            <p className="text-xs text-muted">
              {changed.length
                ? `${changed.length} field(s) changed: ${changed.map((f) => f.label).join(', ')}. Saving sends one grouped notification to each follower of these fields.`
                : 'Edit any field. All changes are saved in a single update.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy || !changed.length}>Save changes</Button>
              <Button type="button" variant="ghost" disabled={busy || !changed.length} onClick={() => setDraft(toDraft(selected))}>Discard</Button>
            </div>
          </form>

          <div className="mt-6 border-t border-line pt-4">
            <p className="mb-2 text-sm font-bold">Record a match result</p>
            <p className="mb-3 text-xs text-muted">Updates wins / losses / points together – a quick way to test grouped notifications.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" disabled={busy} onClick={() => result('win')}>Win (+2 pts)</Button>
              <Button variant="ghost" disabled={busy} onClick={() => result('loss')}>Loss</Button>
              <Button variant="ghost" disabled={busy} onClick={() => result('no-result')}>No result (+1 pt)</Button>
            </div>
          </div>
          {msg && <div className="mt-4"><Notice kind={msg.kind}>{msg.text}</Notice></div>}
        </Card>
      )}
    </div>
  );
}
