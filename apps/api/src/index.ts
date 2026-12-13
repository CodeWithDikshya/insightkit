import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createPool } from './db.js';

// Load the repo-root .env (npm workspaces run this from apps/api). Variables
// already set in the environment, e.g. by Docker, take precedence.
dotenv.config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });

const config = loadConfig();
const db = createPool(config.DATABASE_URL);

const app = createApp({
  db,
  jwtSecret: config.JWT_SECRET,
  jwtExpiresIn: config.JWT_EXPIRES_IN,
  corsOrigin: config.CORS_ORIGIN,
});

const server = app.listen(config.PORT, () => {
  console.log(`InsightKit API listening on http://localhost:${config.PORT}`);
});

// Graceful shutdown so Docker stop does not drop in-flight requests.
const shutdown = () => {
  server.close(() => {
    void db.end().then(() => process.exit(0));
  });
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
