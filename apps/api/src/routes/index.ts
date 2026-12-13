import { Router, json, type Request, type Response } from 'express';
import type { Db } from '../db.js';
import { unauthorized } from '../lib/errors.js';
import { signToken } from '../lib/tokens.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import {
  addMemberBody,
  changePasswordBody,
  memberParams,
  updateMemberBody,
  createProjectBody,
  ingestBody,
  loginBody,
  registerBody,
  summaryQuery,
  timeseriesQuery,
} from '../validation/schemas.js';
import { authenticate, registerOrganization } from '../services/auth.js';
import { createProject, listProjects, projectIdForApiKey } from '../services/projects.js';
import { getSummary, getTimeseries, ingestEvents } from '../services/events.js';
import {
  addMember,
  changePassword,
  listMembers,
  removeMember,
  updateMemberRole,
} from '../services/members.js';

export interface RouteDeps {
  db: Db;
  jwtSecret: string;
  jwtExpiresIn: string;
}

export function buildRouter({ db, jwtSecret, jwtExpiresIn }: RouteDeps): Router {
  const router = Router();
  const auth = requireAuth(jwtSecret, db);

  // --- Auth ---------------------------------------------------------------
  router.post('/auth/register', async (req: Request, res: Response) => {
    const body = registerBody.parse(req.body);
    const ctx = await registerOrganization(db, body);
    res.status(201).json({ token: signToken(ctx, jwtSecret, jwtExpiresIn) });
  });

  router.post('/auth/login', async (req: Request, res: Response) => {
    const body = loginBody.parse(req.body);
    const ctx = await authenticate(db, body);
    res.json({ token: signToken(ctx, jwtSecret, jwtExpiresIn) });
  });

  router.get('/auth/me', auth, (req: Request, res: Response) => {
    res.json({ user: req.auth });
  });

  router.post('/auth/password', auth, async (req: Request, res: Response) => {
    const body = changePasswordBody.parse(req.body);
    await changePassword(db, req.auth!.userId, body);
    res.status(204).end();
  });

  // --- Team members (same organization) ------------------------------------
  router.get('/members', auth, async (req: Request, res: Response) => {
    res.json({ members: await listMembers(db, req.auth!.orgId) });
  });

  router.post('/members', auth, requireAdmin, async (req: Request, res: Response) => {
    const body = addMemberBody.parse(req.body);
    res.status(201).json({ member: await addMember(db, req.auth!.orgId, body) });
  });

  router.patch('/members/:id', auth, requireAdmin, async (req: Request, res: Response) => {
    const { id } = memberParams.parse(req.params);
    const body = updateMemberBody.parse(req.body);
    res.json({ member: await updateMemberRole(db, req.auth!.orgId, id, body.role) });
  });

  router.delete('/members/:id', auth, requireAdmin, async (req: Request, res: Response) => {
    const { id } = memberParams.parse(req.params);
    await removeMember(db, req.auth!.orgId, req.auth!.userId, id);
    res.status(204).end();
  });

  // --- Projects (dashboard users) ----------------------------------------
  router.get('/projects', auth, async (req: Request, res: Response) => {
    res.json({ projects: await listProjects(db, req.auth!.orgId) });
  });

  router.post('/projects', auth, requireAdmin, async (req: Request, res: Response) => {
    const body = createProjectBody.parse(req.body);
    res.status(201).json({ project: await createProject(db, req.auth!.orgId, body.name) });
  });

  // --- Ingestion (SDKs / server-to-server, authenticated by project API key) -
  router.post(
    '/ingest/events',
    json({ limit: '256kb' }),
    async (req: Request, res: Response) => {
      const key = req.header('x-api-key');
      if (!key) throw unauthorized('Missing X-Api-Key header');
      const projectId = await projectIdForApiKey(db, key);
      if (!projectId) throw unauthorized('Invalid API key');

      const body = ingestBody.parse(req.body);
      const accepted = await ingestEvents(db, projectId, body.events);
      res.status(202).json({ accepted });
    },
  );

  // --- Analytics (dashboard users) ---------------------------------------
  router.get('/analytics/summary', auth, async (req: Request, res: Response) => {
    const q = summaryQuery.parse(req.query);
    const summary = await getSummary(db, req.auth!.orgId, q.projectId, q);
    res.json(summary);
  });

  router.get('/analytics/timeseries', auth, async (req: Request, res: Response) => {
    const q = timeseriesQuery.parse(req.query);
    const series = await getTimeseries(db, req.auth!.orgId, q.projectId, q, q.interval);
    res.json({ interval: q.interval, series });
  });

  return router;
}
