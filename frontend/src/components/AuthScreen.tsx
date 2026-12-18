'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { cx } from '@/lib/format';

const SHORTS = ['CSK', 'MI', 'RCB', 'KKR', 'SRH', 'RR', 'DC', 'PBKS', 'GT', 'LSG'];

function Field({ label, type, value, onChange, autoComplete, reveal }: {
  label: string; type: string; value: string; onChange: (v: string) => void; autoComplete: string; reveal?: boolean;
}) {
  const [show, setShow] = useState(false);
  const id = label.toLowerCase();
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold text-ink">{label}</label>
      <div className="relative">
        <input
          id={id}
          type={reveal && show ? 'text' : type}
          value={value}
          autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-md border border-line bg-white px-3 py-2.5 pr-10 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20"
          required
        />
        {reveal && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute inset-y-0 right-2 my-auto h-7 rounded px-2 text-xs text-muted hover:text-ink"
            aria-label={show ? 'Hide password' : 'Show password'}
          >
            {show ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
    </div>
  );
}

export function AuthScreen({ mode }: { mode: 'login' | 'register' }) {
  const { user, loading, login, register } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';

  useEffect(() => {
    if (!loading && user) router.replace(user.role === 'admin' ? '/admin' : '/dashboard');
  }, [user, loading, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const u = isLogin ? await login(username, password) : await register(username, password);
      router.replace(u.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      <section className="relative hidden flex-col justify-between bg-ink px-14 py-12 text-white lg:flex">
        <p className="text-lg"><span className="font-black">IPL</span> Live</p>
        <div className="max-w-md">
          <h1 className="text-5xl font-black leading-[1.1]">Your team changes.<br />You know first.</h1>
          <p className="mt-5 text-[15px] leading-relaxed text-white/70">
            Follow the franchises you care about, choose exactly which details matter, and get every update the moment it
            happens — even the ones you missed while away.
          </p>
        </div>
        <div className="grid max-w-md grid-cols-5 gap-2">
          {SHORTS.map((s) => (
            <span key={s} className="rounded-md border border-white/25 py-2.5 text-center text-xs font-bold tracking-wide">{s}</span>
          ))}
        </div>
      </section>

      <section className="flex items-center justify-center bg-[#fbfbfb] px-6 py-12">
        <div className="w-full max-w-sm">
          <p className="mb-8 text-lg lg:hidden"><span className="font-black">IPL</span> Live</p>
          <h2 className="text-2xl font-black text-ink">{isLogin ? 'Welcome back' : 'Create your account'}</h2>
          <p className="mt-1 text-sm text-muted">{isLogin ? 'Log in to catch up on your teams.' : 'Pick a username to start following teams.'}</p>

          <div className="mt-6 mb-6 grid grid-cols-2 rounded-md bg-[#eceef1] p-1 text-sm" role="tablist">
            <Link href="/login" role="tab" aria-selected={isLogin} className={cx('rounded py-2 text-center transition', isLogin ? 'bg-brand font-bold text-white shadow' : 'text-muted hover:text-ink')}>Log in</Link>
            <Link href="/register" role="tab" aria-selected={!isLogin} className={cx('rounded py-2 text-center transition', !isLogin ? 'bg-brand font-bold text-white shadow' : 'text-muted hover:text-ink')}>Register</Link>
          </div>

          <form onSubmit={submit} noValidate={false}>
            <Field label="Username" type="text" value={username} onChange={setUsername} autoComplete="username" />
            <Field label="Password" type="password" value={password} onChange={setPassword} autoComplete={isLogin ? 'current-password' : 'new-password'} reveal />
            {!isLogin && <p className="-mt-2 mb-4 text-xs text-muted">At least 3 characters for the username and 6 for the password.</p>}
            {error && <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-dark disabled:opacity-60"
            >
              {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
