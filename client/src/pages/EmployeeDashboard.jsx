import { useState } from 'react';
import { api } from '../api.js';
import { useAction, useDraft, useFetch } from '../hooks.js';
import { Alert, Field, IssueCard, Loader, Pager, Stat, Title, todayLocal } from '../components/ui.jsx';

function WorkForm({ issue, onSaved }) {
  const [draft, setDraft, clearDraft] = useDraft(`pfc-work-${issue.id}`, { open: false, pcs: {}, workDate: todayLocal() });
  const { open, pcs, workDate } = draft;
  const setOpen = (value) => setDraft((d) => ({ ...d, open: value }));
  const setPcs = (value) => setDraft((d) => ({ ...d, pcs: typeof value === 'function' ? value(d.pcs) : value }));
  const setWorkDate = (value) => setDraft((d) => ({ ...d, workDate: value }));
  const action = useAction();
  const pending = issue.items.filter((i) => i.target_pcs > i.completed_pcs);
  if (!pending.length) return null;
  const entries = Object.entries(pcs).filter(([, v]) => Number(v) > 0).map(([id, v]) => ({ itemId: Number(id), pcs: Number(v) }));
  const submit = async (e) => {
    e.preventDefault();
    const total = entries.reduce((a, x) => a + x.pcs, 0);
    if (!window.confirm(`Save ${total} completed pcs?`)) return;
    if (await action.run(() => api.post('/production', { issueId: issue.id, workDate, entries }), `${total} pcs saved.`)) {
      clearDraft({ open: false, pcs: {}, workDate: todayLocal() }); onSaved();
    }
  };
  if (!open) {
    return (
      <>
        <Alert success={action.success} />
        <button className="btn btn-primary w-full" onClick={() => setOpen(true)}>Enter completed pcs</button>
      </>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
      <Field label="Work date" type="date" required min={issue.issue_date} max={todayLocal()} value={workDate} onChange={(e) => setWorkDate(e.target.value)} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {pending.map((i) => (
          <Field key={i.id} label={`${i.size} (max ${i.target_pcs - i.completed_pcs})`} type="number" inputMode="numeric" min="0" step="1"
            max={i.target_pcs - i.completed_pcs} value={pcs[i.id] ?? ''} onChange={(e) => setPcs({ ...pcs, [i.id]: e.target.value })} />
        ))}
      </div>
      <Alert error={action.error} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-soft" onClick={() => setOpen(false)}>Cancel</button>
        <button className="btn btn-primary" disabled={action.busy || !entries.length}>{action.busy ? 'Saving…' : 'Save work'}</button>
      </div>
    </form>
  );
}

export default function EmployeeDashboard() {
  const [page, setPage] = useState(1);
  const summary = useFetch('/dashboard/summary');
  const issues = useFetch(`/issues?page=${page}&limit=6`);
  const reload = () => { summary.reload(); issues.reload(); };
  return (
    <>
      <Title>My fabric and targets</Title>
      <Loader q={summary}>{({ totals: t }) => (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="My fabric" value={t.meters} unit="m" />
          <Stat label="Target" value={t.target} unit="pcs" />
          <Stat label="Completed" value={t.completed} unit="pcs" tone="text-emerald-600 dark:text-emerald-400" />
          <Stat label="Pending" value={t.pending} unit="pcs" tone="text-amber-600 dark:text-amber-400" />
          <Stat label="Leftover fabric" value={t.leftover} unit="m" />
        </div>
      )}</Loader>
      <Loader q={issues}>{(d) => (
        <>
          {!d.rows.length && <p className="card text-center text-slate-500">No fabric has been issued to you yet.</p>}
          <div className="grid items-start gap-4 md:grid-cols-2">
            {d.rows.map((i) => <IssueCard key={i.id} issue={i}><WorkForm issue={i} onSaved={reload} /></IssueCard>)}
          </div>
          <Pager data={d} onPage={setPage} />
        </>
      )}</Loader>
    </>
  );
}
