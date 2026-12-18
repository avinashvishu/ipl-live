'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useRequireAuth } from '@/lib/useRequireAuth';
import { useNotifications } from '@/lib/useNotifications';
import { cx } from '@/lib/format';
import { FullPageLoader } from '@/components/FullPageLoader';
import { Header } from '@/components/Header';
import { TeamsAdmin } from '@/components/admin/TeamsAdmin';
import { MatchAdmin } from '@/components/admin/MatchAdmin';
import { UsersAdmin } from '@/components/admin/UsersAdmin';
import { ActivityAdmin } from '@/components/admin/ActivityAdmin';

const TABS = [
  { id: 'teams', label: 'Teams' },
  { id: 'match', label: 'Live match' },
  { id: 'users', label: 'Users' },
  { id: 'activity', label: 'Activity' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export default function AdminPage() {
  const { user, token, ready, logout } = useRequireAuth('admin');
  const router = useRouter();
  const [tab, setTab] = useState<TabId>('teams');
  const { status } = useNotifications(ready ? token : null);

  if (!ready || !user) return <FullPageLoader />;

  return (
    <>
      <Header user={user} status={status} onLogout={() => { logout(); router.replace('/login'); }} active="admin" />
      <main className="mx-auto max-w-[1400px] px-5 py-6">
        <h1 className="text-3xl font-black text-ink">Admin panel</h1>
        <p className="mt-1 text-muted">Update the database and watch the changes reach subscribers in real time.</p>
        <nav className="mt-5 mb-6 flex gap-1 border-b border-line" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cx('-mb-px border-b-2 px-4 py-2.5 text-sm', tab === t.id ? 'border-brand font-bold text-brand' : 'border-transparent text-muted hover:text-ink')}
            >
              {t.label}
            </button>
          ))}
        </nav>
        {tab === 'teams' && <TeamsAdmin />}
        {tab === 'match' && <MatchAdmin />}
        {tab === 'users' && <UsersAdmin me={user} />}
        {tab === 'activity' && <ActivityAdmin />}
      </main>
    </>
  );
}
