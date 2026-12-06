import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';
import { migrate } from '../scripts/migrate.js';

if (config.isProd && !config.setupToken) {
  console.warn('WARNING: SETUP_TOKEN is not set. Anyone who opens a fresh installation can create the Owner.');
}
await migrate();
const server = createApp().listen(config.port, () => console.log(`Server running on port ${config.port}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => pool.end().then(() => process.exit(0))));
}
