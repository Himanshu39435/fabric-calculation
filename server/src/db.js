import pg from 'pg';
import { config } from './config.js';

pg.types.setTypeParser(1082, (v) => v);          // DATE as 'YYYY-MM-DD' string
pg.types.setTypeParser(1700, (v) => Number(v));  // NUMERIC as number
pg.types.setTypeParser(20, (v) => Number(v));    // BIGINT as number

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: config.dbSsl ? { rejectUnauthorized: true } : undefined,
  max: 10,
});
pool.on('error', (e) => console.error('Database pool error:', e.message));

export const query = (text, params) => pool.query(text, params);

export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}
