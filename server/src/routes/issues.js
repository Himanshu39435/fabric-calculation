import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { config } from '../config.js';
import { HttpError } from '../middleware/error.js';
import { requireRole } from '../middleware/auth.js';
import * as v from '../lib/validate.js';
import { calculate } from '../lib/calc.js';
import { listIssues } from '../lib/queries.js';
import { today } from '../lib/filters.js';
import { getDesign } from './designs.js';

const router = Router();

router.get('/', requireRole('owner', 'employee'), async (req, res) => {
  res.json(await listIssues(req.user, v.parse(v.filters, req.query)));
});

router.post('/', requireRole('owner'), async (req, res) => {
  const b = v.parse(z.object({
    employeeId: v.id, designId: v.id, meters: v.twoDecimals(1000000),
    issueDate: v.date.optional(), note: z.string().trim().max(200).optional(),
  }), req.body);
  const issueId = await tx(async (db) => {
    const emp = await db.query("SELECT 1 FROM users WHERE id=$1 AND role='employee' AND active FOR SHARE", [b.employeeId]);
    if (!emp.rowCount) throw new HttpError(400, 'Select an active employee');
    const design = await getDesign(b.designId, db);
    if (!design.active) throw new HttpError(400, 'This design is inactive');
    const c = calculate(b.meters, design.sizes);
    if (c.totalPcs < 1) throw new HttpError(400, 'This fabric is not enough for even one piece');
    const r = await db.query(
      `INSERT INTO fabric_issues (employee_id, design_id, meters, target_pcs, used_meters, issue_date, note, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [b.employeeId, b.designId, c.meters, c.totalPcs, c.usedMeters,
        b.issueDate || today(config.timezone), b.note || null, req.user.id]);
    for (const [i, item] of c.items.entries()) {
      await db.query(
        `INSERT INTO issue_items (issue_id, size, ratio, meters_per_pc, target_pcs, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [r.rows[0].id, item.size, item.ratio, item.meters_per_pc, item.pcs, i + 1]);
    }
    return r.rows[0].id;
  });
  res.status(201).json({ id: issueId });
});

router.get('/recycle', requireRole('owner'), async (req, res) => {
  const f = v.parse(v.filters, req.query);
  const [rows, count] = await Promise.all([
    query(`SELECT i.id, i.issue_date, i.meters, i.target_pcs, i.note, i.deleted_at,
             u.name AS employee_name, d.name AS design_name
           FROM fabric_issues i
           JOIN users u ON u.id=i.employee_id
           JOIN designs d ON d.id=i.design_id
           WHERE i.deleted_at IS NOT NULL
           ORDER BY i.deleted_at DESC, i.id DESC LIMIT $1 OFFSET $2`,
      [f.limit, (f.page - 1) * f.limit]),
    query(`SELECT COUNT(*)::int AS n FROM fabric_issues WHERE deleted_at IS NOT NULL`),
  ]);
  res.json({ rows: rows.rows, total: count.rows[0].n, page: f.page, limit: f.limit });
});

// Cancelled issues stay recoverable until the Owner permanently deletes them.
router.delete('/:id', requireRole('owner'), async (req, res) => {
  const issueId = v.parse(v.id, req.params.id);
  await tx(async (db) => {
    const { rows } = await db.query(
      'SELECT completed_pcs FROM issue_items WHERE issue_id=$1 AND EXISTS (SELECT 1 FROM fabric_issues WHERE id=$1 AND deleted_at IS NULL) FOR UPDATE',
      [issueId]);
    if (!rows.length) throw new HttpError(404, 'Fabric issue not found');
    if (rows.some((r) => r.completed_pcs > 0)) {
      throw new HttpError(409, 'Work is already recorded. Delete those entries first.');
    }
    await db.query('UPDATE fabric_issues SET deleted_at=now(), deleted_by=$2 WHERE id=$1 AND deleted_at IS NULL',
      [issueId, req.user.id]);
  });
  res.json({ ok: true });
});

router.post('/:id/restore', requireRole('owner'), async (req, res) => {
  const issueId = v.parse(v.id, req.params.id);
  const r = await query('UPDATE fabric_issues SET deleted_at=NULL, deleted_by=NULL WHERE id=$1 AND deleted_at IS NOT NULL', [issueId]);
  if (!r.rowCount) throw new HttpError(404, 'Deleted issue not found');
  res.json({ ok: true });
});

router.delete('/:id/permanent', requireRole('owner'), async (req, res) => {
  const issueId = v.parse(v.id, req.params.id);
  await tx(async (db) => {
    const { rows } = await db.query(
      'SELECT 1 FROM fabric_issues WHERE id=$1 AND deleted_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM issue_items WHERE issue_id=$1 AND completed_pcs>0)',
      [issueId]);
    if (!rows[0]) throw new HttpError(404, 'Deleted issue not found or it contains completed work');
    await db.query('DELETE FROM fabric_issues WHERE id=$1', [issueId]);
  });
  res.json({ ok: true });
});

export default router;
