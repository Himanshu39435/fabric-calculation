import { api } from '../api.js';
import { useAction, useFetch } from '../hooks.js';
import { Alert, day, Loader, Table, Title } from '../components/ui.jsx';

export default function RecycleBin() {
  const work = useFetch('/production/recycle');
  const issues = useFetch('/issues/recycle');
  const action = useAction();

  const restore = async (kind, id) => {
    if (await action.run(() => api.post(`/${kind}/${id}/restore`), 'Record restored.')) {
      work.reload();
      issues.reload();
    }
  };
  const permanent = async (kind, id, label) => {
    if (!window.confirm(`Permanently delete ${label}? This cannot be undone.`)) return;
    if (await action.run(() => api.del(`/${kind}/${id}/permanent`), 'Record permanently deleted.')) {
      work.reload();
      issues.reload();
    }
  };

  return (
    <>
      <Title>Recycle bin</Title>
      <Alert {...action} />
      <h2 className="text-lg font-bold">Deleted work entries</h2>
      <Loader q={work}>{(d) => d.rows.length ? (
        <Table head={['Deleted', 'Employee', 'Design', 'Issue', 'Size', 'Pcs', '']}
          rows={d.rows.map((r) => ({
            key: r.id,
            cells: [day(r.deleted_at?.slice(0, 10)), r.employee_name, r.design_name, `#${r.issue_id}`, r.size, <b>{r.pcs}</b>,
              <div className="flex gap-2">
                <button className="btn btn-primary text-sm" disabled={action.busy} onClick={() => restore('production', r.id)}>Restore</button>
                <button className="btn btn-soft text-sm" disabled={action.busy} onClick={() => permanent('production', r.id, `${r.pcs} pcs entry`)}>Delete forever</button>
              </div>],
          }))} />
      ) : <p className="card text-center text-slate-500">No deleted work entries.</p>}</Loader>

      <h2 className="text-lg font-bold">Deleted fabric issues</h2>
      <Loader q={issues}>{(d) => d.rows.length ? (
        <Table head={['Deleted', 'Employee', 'Design', 'Issue date', 'Meters', 'Pcs', '']}
          rows={d.rows.map((r) => ({
            key: r.id,
            cells: [day(r.deleted_at?.slice(0, 10)), r.employee_name, r.design_name, day(r.issue_date), r.meters, r.target_pcs,
              <div className="flex gap-2">
                <button className="btn btn-primary text-sm" disabled={action.busy} onClick={() => restore('issues', r.id)}>Restore</button>
                <button className="btn btn-soft text-sm" disabled={action.busy} onClick={() => permanent('issues', r.id, `issue #${r.id}`)}>Delete forever</button>
              </div>],
          }))} />
      ) : <p className="card text-center text-slate-500">No deleted fabric issues.</p>}</Loader>
    </>
  );
}
