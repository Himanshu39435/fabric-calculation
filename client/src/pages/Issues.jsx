import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAction, useDraft, useFetch } from '../hooks.js';
import { Alert, Field, fmt, IssueCard, Loader, Pager, Stat, Table, Title, todayLocal } from '../components/ui.jsx';

export default function Issues() {
  const designs = useFetch('/designs');
  const employees = useFetch('/employees?limit=500');
  const [f, setF, clearDraft] = useDraft('pfc-fabric-issue-draft', {
    employeeId: '', designId: '', meters: '', issueDate: todayLocal(), note: '',
  });
  const [preview, setPreview] = useState({ data: null, error: '' });
  const [page, setPage] = useState(1);
  const list = useFetch(`/issues?page=${page}&limit=6`);
  const action = useAction();
  const bind = (k) => ({ value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });

  // Live size-wise calculation while typing.
  useEffect(() => {
    setPreview({ data: null, error: '' });
    if (!f.designId || !(Number(f.meters) > 0)) return undefined;
    let current = true;
    const timer = setTimeout(() => {
      api.post(`/designs/${f.designId}/calculate`, { meters: f.meters })
        .then((data) => current && setPreview({ data, error: '' }))
        .catch((e) => current && setPreview({ data: null, error: e.message }));
    }, 350);
    return () => { current = false; clearTimeout(timer); };
  }, [f.designId, f.meters]);

  const submit = async (e) => {
    e.preventDefault();
    const ok = await action.run(() => api.post('/issues', f), 'Fabric issued and targets created.');
    if (ok) {
      clearDraft({ ...f, meters: '', note: '' });
      setPage(1);
      list.reload();
    }
  };
  const cancel = async (issue) => {
    if (!window.confirm(`Cancel issue #${issue.id} (${fmt(issue.meters)} m to ${issue.employee_name})?`)) return;
    if (await action.run(() => api.del(`/issues/${issue.id}`), 'Issue cancelled.')) list.reload();
  };

  const p = preview.data;
  return (
    <>
      <Title>Calculate and issue fabric</Title>
      <form onSubmit={submit} className="card grid gap-3 md:grid-cols-2">
        <Field label="Design" required {...bind('designId')}>
          <option value="">Select design</option>
          {designs.data?.filter((d) => d.active).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Field>
        <Field label="Fabric (meters)" type="number" min="0.01" step="0.01" inputMode="decimal" required {...bind('meters')} />
        <Field label="Employee" required {...bind('employeeId')}>
          <option value="">Select employee</option>
          {employees.data?.rows.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Field>
        <Field label="Issue date" type="date" required {...bind('issueDate')} />
        <Field label="Note (optional)" maxLength={200} className="md:col-span-2" {...bind('note')} />
        <div className="space-y-3 md:col-span-2">
          <Alert error={designs.error || employees.error || preview.error} />
          {p && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Stat label="Total pieces" value={p.totalPcs} unit="pcs" />
                <Stat label="Average per pc" value={p.averageMeters} unit="m" />
                <Stat label="Leftover" value={p.leftoverMeters} unit="m" />
              </div>
              <Table head={['Size', 'Ratio', 'Meters/pc', 'Pieces', 'Fabric (m)']} rows={p.items.map((i) => ({
                key: i.size, cells: [<b>{i.size}</b>, fmt(i.ratio), fmt(i.meters_per_pc), <b>{i.pcs}</b>, fmt(i.pcs * i.meters_per_pc)],
              }))} />
            </>
          )}
          <Alert {...action} />
          <button className="btn btn-primary w-full" disabled={action.busy || !p?.totalPcs}>{action.busy ? 'Saving…' : 'Issue fabric'}</button>
        </div>
      </form>
      <h2 className="text-xl font-bold">Recent issues</h2>
      <Loader q={list}>{(d) => (
        <>
          {!d.rows.length && <p className="card text-center text-slate-500">No fabric issued yet.</p>}
          <div className="grid gap-4 md:grid-cols-2">
            {d.rows.map((i) => (
              <IssueCard key={i.id} issue={i} showEmployee>
                {!i.completed_pcs && <button className="btn btn-soft w-full" disabled={action.busy} onClick={() => cancel(i)}>Cancel issue</button>}
              </IssueCard>
            ))}
          </div>
          <Pager data={d} onPage={setPage} />
        </>
      )}</Loader>
    </>
  );
}
