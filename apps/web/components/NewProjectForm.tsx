'use client';

import { useState, type FormEvent } from 'react';
import { ApiError, apiFetch, type Project } from '../lib/api';

interface NewProjectFormProps {
  onCreated: (project: Project) => void;
  onCancel?: () => void;
}

export function NewProjectForm({ onCreated, onCancel }: NewProjectFormProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { project } = await apiFetch<{ project: Project }>('/projects', {
        method: 'POST',
        body: JSON.stringify({ name }),
      });
      setName('');
      onCreated(project);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create the project. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="inline-form" onSubmit={onSubmit}>
      <label>
        Project name
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Web app"
          required
          maxLength={100}
          autoFocus
        />
      </label>
      <button type="submit" disabled={submitting || !name.trim()}>
        {submitting ? 'Creating…' : 'Create project'}
      </button>
      {onCancel ? (
        <button type="button" className="button-secondary" onClick={onCancel}>
          Cancel
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="error" style={{ flexBasis: '100%', margin: 0 }}>
          {error}
        </p>
      ) : null}
    </form>
  );
}
