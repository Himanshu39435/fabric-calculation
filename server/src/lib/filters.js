/** Builds a safe WHERE clause. Employees are always restricted to their own rows. */
export function where(user, f, cols) {
  const clauses = [];
  const params = [];
  const add = (sql, v) => { params.push(v); clauses.push(sql.replace('?', `$${params.length}`)); };
  const employee = user.role === 'employee' ? user.id : f.employee;
  if (employee) add(`${cols.employee} = ?`, employee);
  if (f.design) add(`${cols.design} = ?`, f.design);
  if (f.from) add(`${cols.date} >= ?`, f.from);
  if (f.to) add(`${cols.date} <= ?`, f.to);
  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

export const issueCols = { employee: 'i.employee_id', design: 'i.design_id', date: 'i.issue_date' };

export const today = (tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
