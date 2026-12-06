import fs from 'node:fs/promises';
import { pool } from '../src/db.js';

export async function migrate() {
  const sql = await fs.readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(727000)');
    await client.query(sql);
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

if (process.argv[1]?.endsWith('migrate.js')) {
  await migrate();
  console.log('Database is ready.');
  await pool.end();
}
