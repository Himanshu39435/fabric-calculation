import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { HttpError } from '../middleware/error.js';
import { requireRole } from '../middleware/auth.js';
import * as v from '../lib/validate.js';
import { calculate } from '../lib/calc.js';

const router = Router();

const schema = z.object({
  name: v.name,
  code: z.string().trim().min(1, 'Required').max(30),
  active: z.boolean().default(true),
  sizes: z.array(z.object({
    size: z.string().trim().toUpperCase().min(1, 'Required').max(10),
    ratio: v.twoDecimals(100000),
    meters_per_pc: v.twoDecimals(1000),
  })).min(1, 'Add at least one size').max(30)
    .refine((a) => new Set(a.map((s) => s.size)).size === a.length, 'Each size can appear only once'),
});

const SELECT = `
  SELECT d.id, d.name, d.code, d.active,
    COALESCE(json_agg(json_build_object('size', s.size, 'ratio', s.ratio, 'meters_per_pc', s.meters_per_pc)
      ORDER BY s.sort_order, s.id) FILTER (WHERE s.id IS NOT NULL), '[]') AS sizes
  FROM designs d LEFT JOIN design_sizes s ON s.design_id = d.id`;

export async function getDesign(designId, db = { query }) {
  const { rows } = await db.query(`${SELECT} WHERE d.id = $1 GROUP BY d.id`, [designId]);
  if (!rows[0]) throw new HttpError(404, 'Design not found');
  return rows[0];
}

async function saveSizes(db, designId, sizes) {
  await db.query('DELETE FROM design_sizes WHERE design_id = $1', [designId]);
  for (const [i, s] of sizes.entries()) {
    await db.query(
      'INSERT INTO design_sizes (design_id, size, ratio, meters_per_pc, sort_order) VALUES ($1,$2,$3,$4,$5)',
      [designId, s.size, s.ratio, s.meters_per_pc, i + 1]);
  }
}

router.get('/', requireRole('owner', 'employee'), async (req, res) => {
  const activeOnly = req.user.role === 'employee' ? 'WHERE d.active = TRUE' : '';
  const { rows } = await query(`${SELECT} ${activeOnly} GROUP BY d.id ORDER BY d.active DESC, d.id`);
  res.json(rows);
});

router.post('/', requireRole('owner'), async (req, res) => {
  const b = v.parse(schema, req.body);
  const design = await tx(async (db) => {
    const r = await db.query('INSERT INTO designs (name, code, active) VALUES ($1,$2,$3) RETURNING id',
      [b.name, b.code, b.active]);
    await saveSizes(db, r.rows[0].id, b.sizes);
    return getDesign(r.rows[0].id, db);
  });
  res.status(201).json(design);
});

router.put('/:id', requireRole('owner'), async (req, res) => {
  const designId = v.parse(v.id, req.params.id);
  const b = v.parse(schema, req.body);
  const design = await tx(async (db) => {
    const r = await db.query('UPDATE designs SET name=$2, code=$3, active=$4 WHERE id=$1',
      [designId, b.name, b.code, b.active]);
    if (!r.rowCount) throw new HttpError(404, 'Design not found');
    await saveSizes(db, designId, b.sizes);
    return getDesign(designId, db);
  });
  res.json(design);
});

router.post('/:id/calculate', requireRole('owner', 'employee'), async (req, res) => {
  const designId = v.parse(v.id, req.params.id);
  const { meters } = v.parse(z.object({ meters: v.twoDecimals(1000000) }), req.body);
  const design = await getDesign(designId);
  if (req.user.role === 'employee' && !design.active) throw new HttpError(404, 'Design not found');
  res.json(calculate(meters, design.sizes));
});

export default router;
