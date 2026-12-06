import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { config } from '../config.js';
import { HttpError } from '../middleware/error.js';
import { requireRole } from '../middleware/auth.js';
import * as v from '../lib/validate.js';
import { where, today } from '../lib/filters.js';

const router = Router();
const cols = { employee: 'p.employee_id', design: 'i.design_id', date: 'p.work_date' };

router.get('/', requireRole('owner', 'employee'), async (req, res) => {
  const f = v.parse(v.filters, req.query);
  const w = where(req.user, f, cols);
  const liveWhere = w.sql ? `${w.sql} AND p.deleted_at IS NULL` : 'WHERE p.deleted_at IS NULL';
  const from = `FROM production_entries p
    JOIN issue_items t ON t.id = p.item_id
    JOIN fabric_issues i ON i.id = t.issue_id
    JOIN designs d ON d.id = i.design_id
    JOIN users u ON u.id = p.employee_id ${liveWhere}`;
  const n = w.params.length;
  const [rows, count] = await Promise.all([
    query(`SELECT p.id, p.pcs, p.work_date, p.created_at, t.size, i.id AS issue_id,
             d.name AS design_name, u.name AS employee_name ${from}
           ORDER BY p.work_date DESC, p.id DESC LIMIT $${n + 1} OFFSET $${n + 2}`,
    [...w.params, f.limit, (f.page - 1) * f.limit]),
    query(`SELECT COUNT(*)::int AS n ${from}`, w.params),
  ]);
  res.json({ rows: rows.rows, total: count.rows[0].n, page: f.page, limit: f.limit });
});

// Employees record finished pieces against their own fabric only. All sizes save together or not at all.
router.post('/', requireRole('employee'), async (req, res) => {
  const b = v.parse(z.object({
    issueId: v.id,
    workDate: v.date.optional(),
    entries: z.array(z.object({ itemId: v.id, pcs: z.number().int().positive().max(1000000) })).min(1).max(30)
      .refine((a) => new Set(a.map((e) => e.itemId)).size === a.length, 'Duplicate size'),
  }), req.body);
  const now = today(config.timezone);
  const workDate = b.workDate || now;
  if (workDate > now) throw new HttpError(400, 'Work date cannot be in the future');

  await tx(async (db) => {
    const issue = await db.query(
      'SELECT issue_date FROM fabric_issues WHERE id=$1 AND employee_id=$2 AND deleted_at IS NULL',
      [b.issueId, req.user.id]);
    if (!issue.rows[0]) throw new HttpError(404, 'Fabric issue not found');
    if (workDate < issue.rows[0].issue_date) throw new HttpError(400, 'Work date cannot be before the issue date');
    // Fixed lock order prevents deadlocks between parallel submissions.
    for (const e of [...b.entries].sort((x, y) => x.itemId - y.itemId)) {
      const { rows } = await db.query(
        'SELECT size, target_pcs - completed_pcs AS pending FROM issue_items WHERE id=$1 AND issue_id=$2 FOR UPDATE',
        [e.itemId, b.issueId]);
      if (!rows[0]) throw new HttpError(404, 'Size not found');
      if (e.pcs > rows[0].pending) {
        throw new HttpError(409, `Size ${rows[0].size}: only ${rows[0].pending} pcs are pending`);
      }
      await db.query('UPDATE issue_items SET completed_pcs = completed_pcs + $2 WHERE id=$1', [e.itemId, e.pcs]);
      await db.query('INSERT INTO production_entries (item_id, employee_id, pcs, work_date) VALUES ($1,$2,$3,$4)',
        [e.itemId, req.user.id, e.pcs, workDate]);
    }
  });
  res.status(201).json({ ok: true });
});

router.get('/recycle', requireRole('owner'), async (req, res) => {
  const f = v.parse(z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }), req.query);
  const from = `FROM production_entries p
    JOIN issue_items t ON t.id = p.item_id
    JOIN fabric_issues i ON i.id = t.issue_id
    JOIN designs d ON d.id = i.design_id
    JOIN users u ON u.id = p.employee_id
    WHERE p.deleted_at IS NOT NULL`;
  const [rows, count] = await Promise.all([
    query(`SELECT p.id, p.pcs, p.work_date, p.deleted_at, t.size, i.id AS issue_id,
             d.name AS design_name, u.name AS employee_name ${from}
           ORDER BY p.deleted_at DESC, p.id DESC LIMIT $1 OFFSET $2`,
      [f.limit, (f.page - 1) * f.limit]),
    query(`SELECT COUNT(*)::int AS n ${from}`),
  ]);
  res.json({ rows: rows.rows, total: count.rows[0].n, page: f.page, limit: f.limit });
});

// Employees can only remove their own entries; all deletes remain recoverable by the Owner.
router.delete('/:id', requireRole('owner', 'employee'), async (req, res) => {
  const entryId = v.parse(v.id, req.params.id);
  await tx(async (db) => {
    const employeeOnly = req.user.role === 'employee' ? ' AND employee_id=$3' : '';
    const params = req.user.role === 'employee'
      ? [entryId, req.user.id, req.user.id]
      : [entryId, req.user.id];
    const { rows } = await db.query(
      `UPDATE production_entries SET deleted_at=now(), deleted_by=$2
       WHERE id=$1 AND deleted_at IS NULL${employeeOnly} RETURNING item_id, pcs`,
      params);
    if (!rows[0]) throw new HttpError(404, 'Entry not found');
    await db.query('UPDATE issue_items SET completed_pcs = completed_pcs - $2 WHERE id=$1', [rows[0].item_id, rows[0].pcs]);
  });
  res.json({ ok: true });
});

router.post('/:id/restore', requireRole('owner'), async (req, res) => {
  const entryId = v.parse(v.id, req.params.id);
  await tx(async (db) => {
    const { rows } = await db.query(
      `UPDATE production_entries SET deleted_at=NULL, deleted_by=NULL
       WHERE id=$1 AND deleted_at IS NOT NULL RETURNING item_id, pcs`,
      [entryId]);
    if (!rows[0]) throw new HttpError(404, 'Deleted entry not found');
    const capacity = await db.query(
      'SELECT target_pcs - completed_pcs AS pending FROM issue_items WHERE id=$1 FOR UPDATE',
      [rows[0].item_id]);
    if (!capacity.rows[0] || rows[0].pcs > capacity.rows[0].pending) {
      await db.query(
        `UPDATE production_entries SET deleted_at=now(), deleted_by=NULL WHERE id=$1`,
        [entryId]);
      throw new HttpError(409, 'Cannot restore: this size no longer has enough pending capacity');
    }
    await db.query('UPDATE issue_items SET completed_pcs = completed_pcs + $2 WHERE id=$1', [rows[0].item_id, rows[0].pcs]);
  });
  res.json({ ok: true });
});

router.delete('/:id/permanent', requireRole('owner'), async (req, res) => {
  const entryId = v.parse(v.id, req.params.id);
  const r = await query('DELETE FROM production_entries WHERE id=$1 AND deleted_at IS NOT NULL', [entryId]);
  if (!r.rowCount) throw new HttpError(404, 'Deleted entry not found');
  res.json({ ok: true });
});

export default router;
