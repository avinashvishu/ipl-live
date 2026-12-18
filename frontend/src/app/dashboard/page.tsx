'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { greeting } from '@/lib/format';
import type { AppNotification, Subscription, Team, TeamFieldKey } from '@/lib/types';
import { useRequireAuth } from '@/lib/useRequireAuth';
import { useNotifications } from '@/lib/useNotifications';
import { useLiveScore } from '@/lib/useLiveScore';
import { FullPageLoader } from '@/components/FullPageLoader';
import { Header } from '@/components/Header';
import { Scorecard } from '@/components/Scorecard';
import { TeamCard } from '@/components/TeamCard';
import { NotificationsPanel } from '@/components/NotificationsPanel';
import { SeasonRecord, TitlesChart } from '@/components/Charts';
import { DiscoverTeams } from '@/components/DiscoverTeams';
import { Toasts } from '@/components/Toasts';

export default function DashboardPage() {
  const { user, token, ready, logout } = useRequireAuth();
  const router = useRouter();
  const [teams, setTeams] = useState<Team[]>([]);
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [error, setError] = useState('');
  const [toasts, setToasts] = useState<AppNotification[]>([]);
  const [flash, setFlash] = useState<string | null>(null);

  const loadTeams = useCallback(async () => {
    const res = await api<{ teams: Team[] }>('/api/teams', { auth: false });
    setTeams(res.teams);
  }, []);
  const loadSubs = useCallback(async () => {
    const res = await api<{ subscriptions: Subscription[] }>('/api/subscriptions');
    setSubs(res.subscriptions);
  }, []);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    Promise.all([
      api<{ teams: Team[] }>('/api/teams', { auth: false }),
      api<{ subscriptions: Subscription[] }>('/api/subscriptions'),
    ])
      .then(([t, s]) => { if (active) { setTeams(t.teams); setSubs(s.subscriptions); } })
      .catch((e) => active && setError(e.message));
    // Keep team stats fresh for changes the user is not subscribed to.
    const refresh = setInterval(() => loadTeams().catch(() => {}), 30000);
    return () => { active = false; clearInterval(refresh); };
  }, [ready, loadTeams]);

  // A real-time notification arrived: show a toast and refresh the team data + counters.
  const onNew = useCallback((n: AppNotification) => {
    setToasts((t) => [n, ...t].slice(0, 4));
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== n.id)), 6000);
    setFlash(n.teamId);
    setTimeout(() => setFlash(null), 1600);
    loadTeams().catch(() => {});
    loadSubs().catch(() => {});
  }, [loadTeams, loadSubs]);

  const notifications = useNotifications(ready ? token : null, onNew);
  const live = useLiveScore(ready);

  const subByTeam = useMemo(() => new Map(subs.map((s) => [s.teamId, s])), [subs]);
  const followedTeams = teams.filter((t) => subByTeam.has(t.id));
  const discover = teams.filter((t) => !subByTeam.has(t.id)).sort((a, b) => a.name.localeCompare(b.name));
  const followedIds = useMemo(() => new Set(subs.map((s) => s.teamId)), [subs]);

  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try { await fn(); } catch (e) { setError((e as Error).message); }
  };
  const follow = (teamId: string) => run(async () => { await api('/api/subscriptions', { method: 'POST', body: { teamId } }); await loadSubs(); });
  const unfollow = (teamId: string) => run(async () => { await api(`/api/subscriptions/${teamId}`, { method: 'DELETE' }); await loadSubs(); });
  const setFields = (teamId: string, fields: TeamFieldKey[]) => run(async () => {
    const res = await api<{ subscription: Subscription }>(`/api/subscriptions/${teamId}`, { method: 'PATCH', body: { fields } });
    setSubs((prev) => prev.map((s) => (s.teamId === teamId ? res.subscription : s)));
  });

  if (!ready || !user) return <FullPageLoader />;

  const unread = notifications.unreadCount;
  return (
    <>
      <Header user={user} status={notifications.status} onLogout={() => { logout(); router.replace('/login'); }} active="dashboard" />
      <main className="mx-auto grid max-w-[1400px] gap-6 px-5 py-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          <div>
            <h1 className="text-3xl font-black text-ink">{greeting()}, {user.displayName}</h1>
            <p className="mt-1 text-muted">
              Following {subs.length} team{subs.length === 1 ? '' : 's'} · {unread ? `${unread} unread update${unread === 1 ? '' : 's'}` : 'all caught up'}
            </p>
          </div>
          {error && <p role="alert" className="rounded-md bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

          <Scorecard match={live.match} status={live.status} />

          <section>
            <div className="mb-3 flex items-end justify-between">
              <h2 className="text-xl font-bold">My teams</h2>
              <span className="text-sm text-muted">{subs.length} of {teams.length} subscribed</span>
            </div>
            {followedTeams.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-300 bg-white/60 p-8 text-center text-muted">
                You are not following any team yet. Pick one from <b>Discover teams</b> below.
              </div>
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {followedTeams.map((t) => (
                  <TeamCard
                    key={t.id}
                    team={t}
                    sub={subByTeam.get(t.id)!}
                    highlight={flash === t.id}
                    onUnfollow={() => unfollow(t.id)}
                    onFieldsChange={(fields) => setFields(t.id, fields)}
                  />
                ))}
              </div>
            )}
          </section>

          <div className="grid gap-4 xl:grid-cols-2">
            <TitlesChart teams={teams} followed={followedIds} />
            <SeasonRecord teams={followedTeams} />
          </div>

          <section>
            <h2 className="mb-3 text-xl font-bold">Discover teams</h2>
            <DiscoverTeams teams={discover} onFollow={follow} />
          </section>
        </div>

        <NotificationsPanel
          items={notifications.items}
          unreadCount={notifications.unreadCount}
          loading={notifications.loading}
          onMarkAllRead={() => run(notifications.markAllRead)}
          onMarkRead={(id) => run(() => notifications.markRead(id))}
        />
      </main>
      <Toasts toasts={toasts} onClose={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
    </>
  );
}
