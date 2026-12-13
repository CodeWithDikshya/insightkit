'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiFetch, getSession, setToken, type Session } from '../../lib/api';

export default function AccountPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const current = getSession();
    if (!current) {
      setToken(null);
      router.replace('/');
      return;
    }
    setSession(current);
  }, [router]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const currentPassword = String(form.get('currentPassword') ?? '');
    const newPassword = String(form.get('newPassword') ?? '');
    setError(null);
    setDone(false);
    if (newPassword !== String(form.get('confirmPassword') ?? '')) {
      setError('The new passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/auth/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      formEl.reset();
      setDone(true);
    } catch (err) {
      // A wrong current password is a 401 here, not an expired session, so stay on the page.
      setError(err instanceof ApiError ? err.message : 'Could not change the password. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!session) return <p className="muted">Loading…</p>;

  return (
    <div className="card" style={{ maxWidth: 480 }}>
      <h1 style={{ marginTop: 0 }}>Account</h1>
      <p className="muted">
        Signed in as <strong>{session.email}</strong>
      </p>
      <h2 style={{ fontSize: 18 }}>Change password</h2>
      <form className="form" onSubmit={onSubmit}>
        <label>
          Current password
          <input name="currentPassword" type="password" required autoComplete="current-password" />
        </label>
        <label>
          New password
          <input name="newPassword" type="password" required minLength={10} autoComplete="new-password" />
        </label>
        <label>
          Confirm new password
          <input name="confirmPassword" type="password" required minLength={10} autoComplete="new-password" />
        </label>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          At least 10 characters with upper and lowercase letters and a digit.
        </p>
        {error ? <p role="alert" className="error">{error}</p> : null}
        {done ? <p role="status" className="success">Password changed.</p> : null}
        <button type="submit" disabled={submitting}>
          {submitting ? 'Saving…' : 'Change password'}
        </button>
      </form>
    </div>
  );
}
