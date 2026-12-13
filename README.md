# InsightKit

A multi-tenant product analytics platform for B2B teams. Organizations create projects, SDKs send events with a per-project API key, and a dashboard shows totals, unique users, top events, and a daily time series.

**Stack:** TypeScript · Node.js · Express 5 · PostgreSQL · React · Next.js (App Router) · Docker · GitHub Actions · Vitest · supertest

## Features

- Register an organization (first user becomes admin) and sign in with JWT
- Role check: only admins create projects
- Tenant isolation: every analytics query is scoped to the caller's organization and returns 404 for projects outside it
- Batch event ingestion (up to 500 events per request) authenticated by project API key
- Analytics endpoints: summary (totals, unique users, top events) and time series (hour or day buckets, zero-filled gaps)
- Input validation with zod, bcrypt password hashing, Helmet headers, CORS allowlist, request body size limits
- Dashboard with KPI cards and a dependency-free SVG chart, with a table fallback for accessibility
- Self-serve onboarding in the dashboard: admins create projects, copy the API key and a ready-made request, and send test events with one click

## Repository layout

```
apps/
  api/        Express REST API (routes → services → SQL), Dockerfile, Vitest tests
  web/        Next.js dashboard, React components, Vitest tests
db/schema.sql PostgreSQL schema with indexes for time-range queries
.github/      CI: typecheck, test, build, Docker image
.vscode/      Settings, recommended extensions, debug configurations
```

## Quick start

Requirements: Node.js 20+ (22 recommended), Docker (for PostgreSQL).

```bash
cp .env.example .env          # then set a JWT_SECRET of 32+ characters
docker compose up -d postgres # creates the schema from db/schema.sql
npm install
npm run dev                   # API on :4000 and dashboard on :3000 together
# or separately: npm run dev:api / npm run dev:web
```

Or run the API in a container too: `docker compose up --build`.

## API overview

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/api/v1/auth/register` | none | Create organization and admin |
| POST | `/api/v1/auth/login` | none | Get a JWT |
| GET | `/api/v1/projects` | JWT | List projects in your org |
| POST | `/api/v1/projects` | JWT (admin) | Create a project, returns its API key |
| POST | `/api/v1/ingest/events` | `X-Api-Key` | Send up to 500 events |
| GET | `/api/v1/analytics/summary?projectId&from&to` | JWT | Totals, unique users, top events |
| GET | `/api/v1/analytics/timeseries?projectId&from&to&interval=day\|hour` | JWT | Bucketed counts |

Example:

```bash
curl -X POST localhost:4000/api/v1/ingest/events \
  -H "X-Api-Key: ik_..." -H "Content-Type: application/json" \
  -d '{"events":[{"name":"signup","userRef":"user-42","properties":{"plan":"pro"}}]}'
```

## Testing

```bash
npm test          # all workspaces
npm run typecheck
npm run build
```

API tests cover auth failures, tenant isolation (404 across orgs), validation, admin-only routes, batch limits, range limits, and the bucketing logic. Route tests use a fake database so they run without Postgres.

## Design decisions

- **Express factory pattern.** `createApp({ db, jwtSecret, ... })` lets tests inject fakes and keeps configuration out of module scope.
- **Single-round-trip ingestion.** Event batches are inserted with `jsonb_array_elements`, so 500 events cost one query.
- **Timing-safe login.** Bcrypt runs even for unknown emails, so response time does not reveal which accounts exist.
- **Zero-filled time series.** Gaps are filled in application code so charts show real zeros, and the logic is unit tested.
- **Interval as a bound parameter.** `date_trunc` receives `hour` or `day` as a parameter, and the zod enum guards the value.

## Known limitations and next steps

- The dashboard stores the JWT in `localStorage`. Production would use an httpOnly cookie with CSRF protection.
- Analytics run on raw events. At scale, use rollup tables or a materialized view refreshed on a schedule.
- No rate limiting yet on ingestion. Add a per-key limiter (e.g. Redis-backed) before public exposure.
- Add Playwright end-to-end tests against docker-compose.

