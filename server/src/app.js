import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { query } from './db.js';
import { requireAuth, requireAppHeader } from './middleware/auth.js';
import { errorHandler, HttpError } from './middleware/error.js';
import auth from './routes/auth.js';
import employees from './routes/employees.js';
import designs from './routes/designs.js';
import issues from './routes/issues.js';
import production from './routes/production.js';
import dashboard from './routes/dashboard.js';
import reports from './routes/reports.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.use(helmet({
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: config.cookieSecure ? [] : null } },
    hsts: config.cookieSecure,
  }));
  app.use(compression());

  const api = express.Router();
  api.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.use(express.json({ limit: '50kb' }), cookieParser(), requireAppHeader);
  api.get('/health', async (_req, res) => { await query('SELECT 1'); res.json({ ok: true }); });
  api.use('/auth', auth);
  api.use('/employees', requireAuth, employees);
  api.use('/designs', requireAuth, designs);
  api.use('/issues', requireAuth, issues);
  api.use('/production', requireAuth, production);
  api.use('/reports', requireAuth, reports);
  api.use('/dashboard', requireAuth, dashboard);
  api.use(() => { throw new HttpError(404, 'Not found'); });
  app.use('/api', api);

  // In production the same server delivers the built React app.
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (fs.existsSync(dist)) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(dist));
    app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: dist }));
  }
  app.use(errorHandler);
  return app;
}
