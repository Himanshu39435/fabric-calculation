import { query } from '../db.js';
import { where, issueCols } from './filters.js';

const ISSUE_SELECT = `
  SELECT i.id, i.issue_date, i.meters, i.target_pcs, i.used_meters, i.note,
         i.meters - i.used_meters AS leftover_meters,
         u.id AS employee_id, u.name AS employee_name,
         d.id AS design_id, d.name AS design_name, d.code AS design_code,
         a.completed_pcs, i.target_pcs - a.completed_pcs AS pending_pcs, a.completed_meters,
         a.items
  FROM fabric_issues i
  JOIN users u ON u.id = i.employee_id
  JOIN designs d ON d.id = i.design_id
  JOIN LATERAL (
    SELECT SUM(completed_pcs)::int AS completed_pcs,
           SUM(completed_pcs * meters_per_pc) AS completed_meters,
           json_agg(json_build_object('id', id, 'size', size, 'ratio', ratio,
             'meters_per_pc', meters_per_pc, 'target_pcs', target_pcs,
             'completed_pcs', completed_pcs) ORDER BY sort_order, id) AS items
    FROM issue_items WHERE issue_id = i.id
  ) a ON TRUE`;

export async function listIssues(user, f, { all = false } = {}) {
  const w = where(user, f, issueCols);
  const n = w.params.length;
  const paging = all ? 'LIMIT 5000' : `LIMIT $${n + 1} OFFSET $${n + 2}`;
  const params = all ? w.params : [...w.params, f.limit, (f.page - 1) * f.limit];
  const liveWhere = w.sql ? `${w.sql} AND i.deleted_at IS NULL` : 'WHERE i.deleted_at IS NULL';
  const [rows, count] = await Promise.all([
    query(`${ISSUE_SELECT} ${liveWhere} ORDER BY i.issue_date DESC, i.id DESC ${paging}`, params),
    query(`SELECT COUNT(*)::int AS n FROM fabric_issues i ${liveWhere}`, w.params),
  ]);
  return { rows: rows.rows, total: count.rows[0].n, page: f.page, limit: f.limit };
}

export async function summary(user, f) {
  const w = where(user, f, issueCols);
  const liveWhere = w.sql ? `${w.sql} AND i.deleted_at IS NULL` : 'WHERE i.deleted_at IS NULL';
  const base = `
    FROM fabric_issues i
    JOIN LATERAL (
      SELECT SUM(completed_pcs) AS done, SUM(completed_pcs * meters_per_pc) AS done_m
      FROM issue_items WHERE issue_id = i.id
    ) a ON TRUE`;
  const sums = `
    COALESCE(SUM(i.meters),0) AS meters,
    COALESCE(SUM(i.target_pcs),0)::int AS target,
    COALESCE(SUM(a.done),0)::int AS completed,
    (COALESCE(SUM(i.target_pcs),0) - COALESCE(SUM(a.done),0))::int AS pending,
    COALESCE(SUM(i.meters - i.used_meters),0) AS leftover,
    COALESCE(SUM(a.done_m),0) AS completed_meters,
    COALESCE(SUM(i.used_meters - a.done_m),0) AS pending_meters`;
  const [totals, byDesign, byEmployee, bySize] = await Promise.all([
    query(`SELECT ${sums} ${base} ${liveWhere}`, w.params),
    query(`SELECT d.name, ${sums} ${base} JOIN designs d ON d.id = i.design_id ${liveWhere}
           GROUP BY d.id ORDER BY target DESC`, w.params),
    query(`SELECT u.name, ${sums} ${base} JOIN users u ON u.id = i.employee_id ${liveWhere}
           GROUP BY u.id ORDER BY target DESC LIMIT 15`, w.params),
    query(`SELECT t.size AS name, SUM(t.target_pcs)::int AS target, SUM(t.completed_pcs)::int AS completed,
                  SUM(t.target_pcs - t.completed_pcs)::int AS pending
           FROM fabric_issues i JOIN issue_items t ON t.issue_id = i.id ${liveWhere}
           GROUP BY t.size ORDER BY COALESCE(array_position(ARRAY['XS','S','M','L','XL','XXL','3XL','4XL','5XL','6XL'], upper(t.size)), 99), t.size`, w.params),
  ]);
  return { totals: totals.rows[0], byDesign: byDesign.rows, byEmployee: byEmployee.rows, bySize: bySize.rows };
}
