'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiFetch, getSession, setToken, type Me, type Member } from '../../lib/api';
import { generatePassword } from '../../lib/password';

export default function TeamPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [added, setAdded] = useState<{ email: string; password: string } | null>(null);

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        setToken(null);
        router.replace('/');
        return;
      }
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    },
    [router],
  );

  const load = useCallback(() => {
    Promise.all([apiFetch<{ user: Me }>('/auth/me'), apiFetch<{ members: Member[] }>('/members')])
      .then(([{ user }, { members }]) => {
        setMe(user);
        setMembers(members);
      })
      .catch(handleError);
  }, [handleError]);

  useEffect(() => {
    if (!getSession()) {
      setToken(null);
      router.replace('/');
      return;
    }
    load();
  }, [router, load]);

  async function changeRole(member: Member, role: Member['role']) {
    setError(null);
    setBusyId(member.id);
    try {
      const { member: updated } = await apiFetch<{ member: Member }>(`/members/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setMembers((list) => list?.map((m) => (m.id === updated.id ? updated : m)) ?? null);
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(member: Member) {
    if (!window.confirm(`Remove ${member.email} from your organization? They will lose access immediately.`)) return;
    setError(null);
    setBusyId(member.id);
    try {
      await apiFetch(`/members/${member.id}`, { method: 'DELETE' });
      setMembers((list) => list?.filter((m) => m.id !== member.id) ?? null);
    } catch (err) {
      handleError(err);
    } finally {
      setBusyId(null);
    }
  }

  const isAdmin = me?.role === 'admin';

  if (!members || !me) {
    return error ? <p role="alert" className="error">{error}</p> : <p className="muted">Loading…</p>;
  }

  return (
    <>
      <h1 style={{ marginTop: 0 }}>Team</h1>

      {isAdmin ? (
        <section className="card" style={{ marginBottom: 20 }}>
          <h2 style={{ marginTop: 0, fontSize: 18 }}>Add a teammate</h2>
          <AddMemberForm
            onAdded={(member, password) => {
              setMembers((list) => [...(list ?? []), member]);
              setAdded({ email: member.email, password });
            }}
          />
          {added ? (
            <div className="notice" role="status">
              <p style={{ margin: 0 }}>
                <strong>{added.email}</strong> can now sign in. Share these details with them privately; the password is not
                shown again.
              </p>
              <pre className="setup__code">{`Sign in at: ${window.location.origin}\nEmail: ${added.email}\nTemporary password: ${added.password}`}</pre>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                They should change it from the Account page after signing in.
              </p>
              <div className="setup__row">
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() =>
                    navigator.clipboard
                      ?.writeText(`Sign in at: ${window.location.origin}\nEmail: ${added.email}\nTemporary password: ${added.password}`)
                      .catch(() => undefined)
                  }
                >
                  Copy
                </button>
                <button type="button" className="button-secondary" onClick={() => setAdded(null)}>
                  Done
                </button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {error ? <p role="alert" className="error">{error}</p> : null}

      <section className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>
          Members <span className="muted">({members.length})</span>
        </h2>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col">Added</th>
              {isAdmin ? <th scope="col"><span className="visually-hidden">Actions</span></th> : null}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const isSelf = m.id === me.userId;
              return (
                <tr key={m.id}>
                  <td>
                    {m.email}
                    {isSelf ? <span className="muted"> (you)</span> : null}
                  </td>
                  <td>
                    {isAdmin && !isSelf ? (
                      <select
                        aria-label={`Role for ${m.email}`}
                        value={m.role}
                        disabled={busyId === m.id}
                        onChange={(e) => changeRole(m, e.target.value as Member['role'])}
                      >
                        <option value="member">Member</option>
                        <option value="admin">Admin</option>
                      </select>
                    ) : m.role === 'admin' ? (
                      'Admin'
                    ) : (
                      'Member'
                    )}
                  </td>
                  <td className="muted">{new Date(m.createdAt).toLocaleDateString()}</td>
                  {isAdmin ? (
                    <td style={{ textAlign: 'right' }}>
                      {!isSelf ? (
                        <button
                          type="button"
                          className="button-danger"
                          disabled={busyId === m.id}
                          onClick={() => remove(m)}
                        >
                          Remove
                        </button>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>
          Admins can create projects and manage the team. Members can view every project&apos;s analytics.
        </p>
      </section>
    </>
  );
}

function AddMemberForm({ onAdded }: { onAdded: (member: Member, password: string) => void }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Member['role']>('member');
  const [password, setPassword] = useState(() => generatePassword());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { member } = await apiFetch<{ member: Member }>('/members', {
        method: 'POST',
        body: JSON.stringify({ email, password, role }),
      });
      onAdded(member, password);
      setEmail('');
      setRole('member');
      setPassword(generatePassword());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not add the teammate. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="inline-form" onSubmit={onSubmit}>
      <label>
        Email
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="off" />
      </label>
      <label style={{ flex: '0 1 140px' }}>
        Role
        <select value={role} onChange={(e) => setRole(e.target.value as Member['role'])}>
          <option value="member">Member</option>
          <option value="admin">Admin</option>
        </select>
      </label>
      <label>
        Temporary password
        <span className="input-with-button">
          <input value={password} onChange={(e) => setPassword(e.target.value)} required minLength={10} autoComplete="off" />
          <button type="button" className="button-secondary" onClick={() => setPassword(generatePassword())}>
            New
          </button>
        </span>
      </label>
      <button type="submit" disabled={submitting || !email}>
        {submitting ? 'Adding…' : 'Add teammate'}
      </button>
      {error ? (
        <p role="alert" className="error" style={{ flexBasis: '100%', margin: 0 }}>
          {error}
        </p>
      ) : null}
    </form>
  );
}
