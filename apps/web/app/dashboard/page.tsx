'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart } from '../../components/BarChart';
import { KpiCard } from '../../components/KpiCard';
import { NewProjectForm } from '../../components/NewProjectForm';
import { ProjectSetup } from '../../components/ProjectSetup';
import {
  ApiError,
  apiFetch,
  getSession,
  setToken,
  type Me,
  type Project,
  type Session,
  type Summary,
  type TimeseriesResponse,
} from '../../lib/api';
import { dateInputToIso, toDateInput } from '../../lib/format';

interface DashboardData {
  summary: Summary;
  series: TimeseriesResponse;
}

export default function DashboardPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [projectId, setProjectId] = useState<string>('');
  const [from, setFrom] = useState(() => toDateInput(new Date(Date.now() - 13 * 864e5)));
  const [to, setTo] = useState(() => toDateInput(new Date()));
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [creating, setCreating] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);

  /** An expired or revoked session sends the user back to sign in. */
  const handleError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiError && err.status === 401) {
        setToken(null);
        router.replace('/');
        return;
      }
      setError(err instanceof Error ? err.message : fallback);
    },
    [router],
  );

  // Load projects; bounce to sign-in when there is no session.
  useEffect(() => {
    const current = getSession();
    if (!current) {
      setToken(null);
      router.replace('/');
      return;
    }
    setSession(current);
    Promise.all([apiFetch<{ user: Me }>('/auth/me'), apiFetch<{ projects: Project[] }>('/projects')])
      .then(([{ user }, { projects }]) => {
        // The role can change after sign-in (an admin may promote or demote you).
        setSession({ email: user.email, role: user.role });
        setProjects(projects);
        setProjectId((id) => id || projects[0]?.id || '');
      })
      .catch((err: unknown) => handleError(err, 'Failed to load projects'));
  }, [router, handleError]);

  // Fetch analytics whenever the selection changes. The effect is cancelled on re-run.
  useEffect(() => {
    if (!projectId || !from || !to) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    const qs = new URLSearchParams({
      projectId,
      from: dateInputToIso(from),
      to: dateInputToIso(addDays(to, 1)),
    });

    Promise.all([
      apiFetch<Summary>(`/analytics/summary?${qs}`),
      apiFetch<TimeseriesResponse>(`/analytics/timeseries?${qs}&interval=day`),
    ])
      .then(([summary, series]) => {
        if (cancelled) return;
        setData({ summary, series });
        // A project with no data yet: show how to send events.
        if (summary.totalEvents === 0) setSetupOpen(true);
      })
      .catch((err: unknown) => {
        if (!cancelled) handleError(err, 'Failed to load analytics');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, from, to, refreshKey, handleError]);

  const chartData = useMemo(
    () =>
      (data?.series.series ?? []).map((p) => ({
        label: p.bucket.slice(5, 10),
        value: p.count,
      })),
    [data],
  );

  const selected = projects?.find((p) => p.id === projectId) ?? null;
  const isAdmin = session?.role === 'admin';

  function onProjectCreated(project: Project) {
    setProjects((list) => [project, ...(list ?? [])]);
    setProjectId(project.id);
    setData(null);
    setCreating(false);
    setSetupOpen(true);
  }

  if (!projects) {
    return error ? <p role="alert" className="error">{error}</p> : <p className="muted">Loading…</p>;
  }

  if (projects.length === 0) {
    return (
      <div className="card" style={{ maxWidth: 560 }}>
        <h1 style={{ marginTop: 0 }}>Create your first project</h1>
        {isAdmin ? (
          <>
            <p className="muted">
              A project is one app or site you want to track. Each project gets its own API key for sending events.
            </p>
            <NewProjectForm onCreated={onProjectCreated} />
          </>
        ) : (
          <p className="muted">Your organization has no projects yet. Ask an admin to create one.</p>
        )}
        {error ? <p role="alert" className="error">{error}</p> : null}
      </div>
    );
  }

  return (
    <>
      <div className="toolbar">
        <label>
          Project
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button type="button" className="button-secondary" onClick={() => setRefreshKey((k) => k + 1)} disabled={loading}>
          {loading ? 'Updating…' : 'Refresh'}
        </button>
        {isAdmin && !creating ? (
          <button type="button" onClick={() => setCreating(true)} style={{ marginLeft: 'auto' }}>
            New project
          </button>
        ) : null}
      </div>

      {creating ? (
        <section className="card" style={{ marginBottom: 20 }}>
          <h2 style={{ marginTop: 0, fontSize: 18 }}>New project</h2>
          <NewProjectForm onCreated={onProjectCreated} onCancel={() => setCreating(false)} />
        </section>
      ) : null}

      {selected ? (
        <ProjectSetup
          key={selected.id}
          project={selected}
          open={setupOpen}
          onToggle={setSetupOpen}
          onEventsSent={() => {
            // Make sure today is in range so the new events show up.
            const today = toDateInput(new Date());
            if (to < today) setTo(today);
            setRefreshKey((k) => k + 1);
          }}
        />
      ) : null}

      {error ? <p role="alert" className="error">{error}</p> : null}

      {data ? (
        <>
          <div className="kpis">
            <KpiCard label="Total events" value={data.summary.totalEvents} />
            <KpiCard label="Unique users" value={data.summary.uniqueUsers} hint="Distinct userRef values" />
          </div>

          <section className="card" style={{ marginBottom: 20 }}>
            <h2 style={{ marginTop: 0, fontSize: 18 }}>Events per day</h2>
            <BarChart data={chartData} />
          </section>

          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: 18 }}>Top events</h2>
            {data.summary.topEvents.length === 0 ? (
              <p className="muted">No events in this range. Send a test event above to see data here.</p>
            ) : (
              <ol className="top-events">
                {data.summary.topEvents.map((e) => (
                  <li key={e.name}>
                    <strong>{e.name}</strong> <span className="muted">({e.count})</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      ) : null}
    </>
  );
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return toDateInput(d);
}
