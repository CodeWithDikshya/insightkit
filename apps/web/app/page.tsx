'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiFetch, getSession, setToken } from '../lib/api';

type Mode = 'login' | 'register';

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('login');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Already signed in: go straight to the dashboard.
  useEffect(() => {
    if (getSession()) router.replace('/dashboard');
  }, [router]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const form = new FormData(e.currentTarget);
    const email = String(form.get('email') ?? '');
    const password = String(form.get('password') ?? '');

    try {
      const body =
        mode === 'login'
          ? { email, password }
          : { orgName: String(form.get('orgName') ?? ''), email, password };
      const { token } = await apiFetch<{ token: string }>(
        mode === 'login' ? '/auth/login' : '/auth/register',
        { method: 'POST', body: JSON.stringify(body) },
      );
      setToken(token);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="card" style={{ maxWidth: 420, margin: '40px auto' }}>
      <h1 style={{ marginTop: 0 }}>{mode === 'login' ? 'Sign in' : 'Create your organization'}</h1>
      <form className="form" onSubmit={onSubmit} noValidate>
        {mode === 'register' ? (
          <label>
            Organization name
            <input name="orgName" required minLength={2} autoComplete="organization" />
          </label>
        ) : null}
        <label>
          Work email
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength={mode === 'register' ? 10 : 1}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </label>
        {mode === 'register' ? (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            At least 10 characters with upper and lowercase letters and a digit.
          </p>
        ) : null}
        {error ? <p role="alert" className="error">{error}</p> : null}
        <button type="submit" disabled={submitting}>
          {submitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
        </button>
      </form>
      <p className="muted" style={{ fontSize: 14 }}>
        {mode === 'login' ? 'New here? ' : 'Already have an account? '}
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setError(null);
            setMode(mode === 'login' ? 'register' : 'login');
          }}
        >
          {mode === 'login' ? 'Create an organization' : 'Sign in'}
        </button>
      </p>
    </div>
  );
}
