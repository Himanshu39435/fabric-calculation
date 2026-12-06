import { useState } from 'react';
import { api, qs } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useAction, useFetch } from '../hooks.js';
import Filters, { emptyFilters } from '../components/Filters.jsx';
import { Alert, day, Field, Loader, Pager, Table, Title } from '../components/ui.jsx';

export default function WorkHistory() {
  const isOwner = useAuth().user.role === 'owner';
  const [filters, setFilters] = useState(emptyFilters);
  const [page, setPage] = useState(1);
  const q = useFetch(`/production${qs({ ...filters, page })}`);
  const action = useAction();
  const change = (v) => { setFilters(v); setPage(1); };
  const remove = async (r) => {
    const employee = isOwner ? ` by ${r.employee_name}` : '';
    if (!window.confirm(`Move ${r.pcs} pcs (${r.size})${employee} to the Recycle Bin? The Owner can restore or permanently delete it there.`)) return;
    if (await action.run(() => api.del(`/production/${r.id}`), 'Entry moved to Recycle Bin.')) q.reload();
  };
  return (
    <>
      <Title>{isOwner ? 'Work entries' : 'My history'}</Title>
      {isOwner ? <Filters value={filters} onChange={change} /> : (
        <div className="card grid grid-cols-2 gap-3">
          <Field label="From date" type="date" value={filters.from} onChange={(e) => change({ ...filters, from: e.target.value })} />
          <Field label="To date" type="date" value={filters.to} onChange={(e) => change({ ...filters, to: e.target.value })} />
        </div>
      )}
      <Alert {...action} />
      <Loader q={q}>{(d) => (
        <>
          <Table head={['Work date', ...(isOwner ? ['Employee'] : []), 'Design', 'Issue', 'Size', 'Pcs', 'Actions']}
            rows={d.rows.map((r) => ({
              key: r.id,
              cells: [day(r.work_date), ...(isOwner ? [r.employee_name] : []), r.design_name, `#${r.issue_id}`, <b>{r.size}</b>, <b>{r.pcs}</b>,
                <button className="btn btn-soft text-sm" disabled={action.busy} onClick={() => remove(r)}>Delete</button>],
            }))} />
          <Pager data={d} onPage={setPage} />
        </>
      )}</Loader>
    </>
  );
}
