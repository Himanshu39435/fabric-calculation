import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { HttpError } from '../middleware/error.js';
import { requireRole } from '../middleware/auth.js';
import * as v from '../lib/validate.js';

const router = Router();
router.use(requireRole('owner'));
const COLS = `id, name, username, mobile, active, created_at, reset_requested_at, COALESCE(locked_until > now(), FALSE) AS locked`;

router.get('/', async (req, res) => {
  const f = v.parse(z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(500).default(20),
    search: z.string().trim().max(60).default(''),
  }), req.query);
  const cond = `role = 'employee' AND ($1 = '' OR strpos(lower(name || ' ' || username || ' ' || COALESCE(mobile,'')), lower($1)) > 0)`;
  const [rows, count] = await Promise.all([
    query(`SELECT ${COLS} FROM users WHERE ${cond} ORDER BY reset_requested_at DESC NULLS LAST, active DESC, name, id LIMIT $2 OFFSET $3`,
      [f.search, f.limit, (f.page - 1) * f.limit]),
    query(`SELECT COUNT(*)::int AS n FROM users WHERE ${cond}`, [f.search]),
  ]);
  res.json({ rows: rows.rows, total: count.rows[0].n, page: f.page, limit: f.limit });
});

router.post('/', async (req, res) => {
  const b = v.parse(z.object({ name: v.name, username: v.username, mobile: v.mobile, password: v.password }), req.body);
  const { rows } = await query(
    `INSERT INTO users (name, username, mobile, password_hash, role) VALUES ($1,$2,$3,$4,'employee') RETURNING ${COLS}`,
    [b.name, b.username, b.mobile, await bcrypt.hash(b.password, 12)]);
  res.status(201).json(rows[0]);
});

router.patch('/:id', async (req, res) => {
  const userId = v.parse(v.id, req.params.id);
  const b = v.parse(z.object({ name: v.name, username: v.username, mobile: v.mobile, active: z.boolean() }), req.body);
  const row = await tx(async (db) => {
    const { rows } = await db.query(
      `UPDATE users SET name=$2, username=$3, mobile=$4, active=$5
       WHERE id=$1 AND role='employee' RETURNING ${COLS}`,
      [userId, b.name, b.username, b.mobile, b.active]);
    if (!rows[0]) throw new HttpError(404, 'Employee not found');
    if (!b.active) await db.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
    return rows[0];
  });
  res.json(row);
});

router.post('/:id/reset-password', async (req, res) => {
  const userId = v.parse(v.id, req.params.id);
  const b = v.parse(z.object({ password: v.password }), req.body);
  const hash = await bcrypt.hash(b.password, 12);
  await tx(async (db) => {
    const r = await db.query(
      `UPDATE users SET password_hash=$2, failed_attempts=0, locked_until=NULL, reset_requested_at=NULL WHERE id=$1 AND role='employee'`,
      [userId, hash]);
    if (!r.rowCount) throw new HttpError(404, 'Employee not found');
    await db.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
  });
  res.json({ ok: true });
});

export default router;
