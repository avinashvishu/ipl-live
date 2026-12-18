'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore } from './api';
import type { User } from './types';

interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<User>;
  register: (username: string, password: string) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    tokenStore.clear();
    setToken(null);
    setUser(null);
  }, []);

  // Restore the session from localStorage on first load.
  useEffect(() => {
    const saved = tokenStore.get();
    const restore = saved ? api<{ user: User }>('/api/auth/me').then(({ user }) => ({ user, token: saved })) : Promise.resolve(null);
    restore
      .then((session) => {
        if (session) { setToken(session.token); setUser(session.user); }
      })
      .catch(() => logout())
      .finally(() => setLoading(false));
  }, [logout]);

  useEffect(() => {
    const onUnauthorized = () => logout();
    window.addEventListener('ipl:unauthorized', onUnauthorized);
    return () => window.removeEventListener('ipl:unauthorized', onUnauthorized);
  }, [logout]);

  const authenticate = useCallback(async (path: string, username: string, password: string) => {
    const res = await api<{ token: string; user: User }>(path, { method: 'POST', body: { username, password }, auth: false });
    tokenStore.set(res.token);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      token,
      loading,
      logout,
      login: (u, p) => authenticate('/api/auth/login', u, p),
      register: (u, p) => authenticate('/api/auth/register', u, p),
    }),
    [user, token, loading, logout, authenticate],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
