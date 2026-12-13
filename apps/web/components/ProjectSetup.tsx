'use client';

import { useState } from 'react';
import { API_URL, ApiError, sendEvents, type Project } from '../lib/api';

interface ProjectSetupProps {
  project: Project;
  /** Called after test events are accepted, so the dashboard can refresh. */
  onEventsSent: () => void;
  open: boolean;
  onToggle: (open: boolean) => void;
}

const SAMPLE_EVENTS = ['page_view', 'signup', 'login', 'feature_used', 'checkout'];

/** Shows the project's API key and how to send events, plus a one-click test event. */
export function ProjectSetup({ project, onEventsSent, open, onToggle }: ProjectSetupProps) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [sending, setSending] = useState(false);

  const curl = [
    `curl -X POST ${API_URL}/api/v1/ingest/events \\`,
    `  -H "X-Api-Key: ${project.apiKey}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{"events":[{"name":"signup","userRef":"user-42","properties":{"plan":"pro"}}]}'`,
  ].join('\n');

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setStatus({ kind: 'error', text: 'Copy failed. Select the text and copy it manually.' });
    }
  }

  async function sendTest(count: number) {
    setSending(true);
    setStatus(null);
    try {
      const events = Array.from({ length: count }, (_, i) => ({
        name: SAMPLE_EVENTS[i % SAMPLE_EVENTS.length]!,
        userRef: `test-user-${(i % 7) + 1}`,
        properties: { source: 'dashboard-test' },
      }));
      const { accepted } = await sendEvents(project.apiKey, events);
      setStatus({ kind: 'ok', text: `Sent ${accepted} test event${accepted === 1 ? '' : 's'}.` });
      onEventsSent();
    } catch (err) {
      setStatus({ kind: 'error', text: err instanceof ApiError ? err.message : 'Sending failed.' });
    } finally {
      setSending(false);
    }
  }

  const masked = `${project.apiKey.slice(0, 7)}${'•'.repeat(16)}${project.apiKey.slice(-4)}`;

  return (
    <details className="card setup" open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary>
        <strong>Send events to “{project.name}”</strong>
        <span className="muted"> · API key and setup</span>
      </summary>

      <div className="setup__body">
        <div className="setup__row">
          <span className="muted">API key</span>
          <code className="setup__key">{revealed ? project.apiKey : masked}</code>
          <button type="button" className="button-secondary" onClick={() => setRevealed(!revealed)}>
            {revealed ? 'Hide' : 'Show'}
          </button>
          <button type="button" className="button-secondary" onClick={() => copy(project.apiKey, 'key')}>
            {copied === 'key' ? 'Copied' : 'Copy'}
          </button>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          Keep this key on your server. Anyone with it can send events to this project.
        </p>

        <div>
          <div className="setup__row" style={{ justifyContent: 'space-between' }}>
            <span className="muted">Example request</span>
            <button type="button" className="button-secondary" onClick={() => copy(curl, 'curl')}>
              {copied === 'curl' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="setup__code">{curl}</pre>
        </div>

        <div className="setup__row">
          <button type="button" onClick={() => sendTest(1)} disabled={sending}>
            {sending ? 'Sending…' : 'Send a test event'}
          </button>
          <button type="button" className="button-secondary" onClick={() => sendTest(25)} disabled={sending}>
            Send 25 sample events
          </button>
          {status ? (
            <span role="status" className={status.kind === 'error' ? 'error' : 'success'}>
              {status.text}
            </span>
          ) : null}
        </div>
      </div>
    </details>
  );
}
