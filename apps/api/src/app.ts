import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { Db } from './db.js';
import { buildRouter } from './routes/index.js';
import { errorHandler } from './middleware/error.js';

export interface AppOptions {
  db: Db;
  jwtSecret: string;
  jwtExpiresIn: string;
  corsOrigin: string;
}

export function createApp(opts: AppOptions) {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: opts.corsOrigin, credentials: false }));
  app.use(express.json({ limit: '256kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(
    '/api/v1',
    buildRouter({ db: opts.db, jwtSecret: opts.jwtSecret, jwtExpiresIn: opts.jwtExpiresIn }),
  );

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' });
  });
  app.use(errorHandler);

  return app;
}
