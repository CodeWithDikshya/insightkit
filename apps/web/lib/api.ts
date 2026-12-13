export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

const TOKEN_KEY = 'insightkit.token';
/** Fired on window whenever the session token changes in this tab. */
export const AUTH_EVENT = 'insightkit:auth';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
  window.dispatchEvent(new Event(AUTH_EVENT));
}

export interface Session {
  email: string;
  role: 'admin' | 'member';
}

/**
 * Reads display info from the stored JWT. The token is not verified here (the API does that);
 * this only decides what to show. Expired or malformed tokens count as signed out.
 */
export function getSession(): Session | null {
  const token = getToken();
  if (!token) return null;
  try {
    const part = token.split('.')[1] ?? '';
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(json) as { email?: string; role?: string; exp?: number };
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;
    return { email: payload.email ?? '', role: payload.role === 'admin' ? 'admin' : 'member' };
  } catch {
    return null;
  }
}

interface ErrorBody {
  error?: string;
  details?: { path: string; message: string }[];
}

/** Turns an API error body into one readable sentence, including validation details. */
export function errorMessage(body: ErrorBody, status: number): string {
  if (body.details?.length) {
    return body.details.map((d) => (d.path ? `${humanize(d.path)}: ${d.message}` : d.message)).join('. ');
  }
  return body.error ?? `Request failed (${status})`;
}

function humanize(path: string): string {
  const labels: Record<string, string> = { orgName: 'Organization name', email: 'Email', password: 'Password', name: 'Name' };
  return labels[path] ?? path;
}

/** Typed fetch wrapper: attaches the bearer token and normalises API errors. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body) headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token && !headers.has('X-Api-Key')) headers.set('Authorization', `Bearer ${token}`);

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, `Cannot reach the API at ${API_URL}. Is it running?`);
  }
  const data = (await res.json().catch(() => ({}))) as ErrorBody;

  if (!res.ok) {
    throw new ApiError(res.status, errorMessage(data, res.status));
  }
  return data as T;
}

/** Sends events the way an SDK would: authenticated by the project API key, not the user. */
export function sendEvents(apiKey: string, events: { name: string; userRef?: string; properties?: Record<string, unknown> }[]) {
  return apiFetch<{ accepted: number }>('/ingest/events', {
    method: 'POST',
    headers: { 'X-Api-Key': apiKey },
    body: JSON.stringify({ events }),
  });
}

/** The signed-in user as the API sees them now (role may differ from the token's). */
export interface Me {
  userId: string;
  orgId: string;
  role: 'admin' | 'member';
  email: string;
}

export interface Member {
  id: string;
  email: string;
  role: 'admin' | 'member';
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  apiKey: string;
  createdAt: string;
}

export interface Summary {
  totalEvents: number;
  uniqueUsers: number;
  topEvents: { name: string; count: number }[];
}

export interface TimeseriesResponse {
  interval: 'hour' | 'day';
  series: { bucket: string; count: number }[];
}
