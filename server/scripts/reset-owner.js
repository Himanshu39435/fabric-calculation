// Emergency reset if the owner forgets the password:  NEW_PASSWORD='abc12345x' npm run reset-owner
import bcrypt from 'bcryptjs';
import { pool } from '../src/db.js';
import { password } from '../src/lib/validate.js';

const parsed = password.safeParse(process.env.NEW_PASSWORD || '');
if (!parsed.success) {
  console.error(`Set NEW_PASSWORD. ${parsed.error.issues[0].message}`);
  process.exit(1);
}
const { rows } = await pool.query(
  `UPDATE users SET password_hash=$1, failed_attempts=0, locked_until=NULL, active=TRUE
   WHERE role='owner' RETURNING id, username`, [await bcrypt.hash(parsed.data, 12)]);
for (const r of rows) await pool.query('DELETE FROM sessions WHERE user_id=$1', [r.id]);
console.log(rows.length ? `Password reset for: ${rows.map((r) => r.username).join(', ')}` : 'No owner found.');
await pool.end();
