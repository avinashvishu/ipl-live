'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { User } from '@/lib/types';
import { timeAgo } from '@/lib/format';
import { Button, Card, Notice } from './ui';

export function UsersAdmin({ me }: { me: User }) {
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const res = await api<{ users: User[] }>('/api/auth/users');
    setUsers(res.users);
  }, []);
  useEffect(() => {
    let active = true;
    api<{ users: User[] }>('/api/auth/users')
      .then((res) => active && setUsers(res.users))
      .catch((e) => active && setError(e.message));
    return () => { active = false; };
  }, []);

  const act = async (fn: () => Promise<unknown>) => {
    setError('');
    try { await fn(); await load(); } catch (e) { setError((e as Error).message); }
  };

  return (
    <Card title={`Users (${users.length})`}>
      {error && <div className="mb-3"><Notice kind="error">{error}</Notice></div>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-[11px] tracking-widest text-muted">
              <th className="py-2 font-bold">USERNAME</th>
              <th className="py-2 font-bold">ROLE</th>
              <th className="py-2 font-bold">JOINED</th>
              <th className="py-2 font-bold">LAST LOGIN</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-line last:border-0">
                <td className="py-2.5 font-bold">{u.username}{u.id === me.id && <span className="ml-2 text-xs font-normal text-muted">(you)</span>}</td>
                <td className="py-2.5">
                  <span className={u.role === 'admin' ? 'rounded bg-brand/10 px-2 py-0.5 text-xs font-bold text-brand' : 'rounded bg-gray-100 px-2 py-0.5 text-xs'}>{u.role}</span>
                </td>
                <td className="py-2.5 text-muted">{u.createdAt ? timeAgo(u.createdAt) : '–'}</td>
                <td className="py-2.5 text-muted">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : '–'}</td>
                <td className="py-2.5 text-right">
                  {u.id !== me.id && (
                    <span className="inline-flex gap-2">
                      <Button variant="ghost" onClick={() => act(() => api(`/api/auth/users/${u.id}/role`, { method: 'PATCH', body: { role: u.role === 'admin' ? 'user' : 'admin' } }))}>
                        {u.role === 'admin' ? 'Make user' : 'Make admin'}
                      </Button>
                      <Button variant="danger" onClick={() => window.confirm(`Delete ${u.username}?`) && act(() => api(`/api/auth/users/${u.id}`, { method: 'DELETE' }))}>Delete</Button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
