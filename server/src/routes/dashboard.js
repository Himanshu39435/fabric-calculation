import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireRole } from '../middleware/auth.js';
import * as v from '../lib/validate.js';
import { summary } from '../lib/queries.js';

const router = Router();

router.get('/summary', requireRole('owner', 'employee'), async (req, res) => {
  res.json(await summary(req.user, v.parse(v.filters, req.query)));
});

router.get('/login-history', requireRole('owner'), async (req, res) => {
  const f = v.parse(z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }), req.query);
  const [rows, count] = await Promise.all([
    query(`SELECT h.id, h.identifier, h.success, h.reason, h.ip, h.user_agent, h.created_at, u.name
           FROM login_history h LEFT JOIN users u ON u.id = h.user_id
           ORDER BY h.created_at DESC, h.id DESC LIMIT $1 OFFSET $2`, [f.limit, (f.page - 1) * f.limit]),
    query('SELECT COUNT(*)::int AS n FROM login_history'),
  ]);
  res.json({ rows: rows.rows, total: count.rows[0].n, page: f.page, limit: f.limit });
});

export default router;
