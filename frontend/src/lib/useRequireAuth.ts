'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from './auth';

/** Redirects to /login when signed out (and to /dashboard when an admin page is opened by a non-admin). */
export function useRequireAuth(role?: 'admin') {
  const auth = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (auth.loading) return;
    if (!auth.user) router.replace('/login');
    else if (role === 'admin' && auth.user.role !== 'admin') router.replace('/dashboard');
  }, [auth.loading, auth.user, role, router]);
  const ready = !auth.loading && !!auth.user && (!role || auth.user.role === role);
  return { ...auth, ready };
}
