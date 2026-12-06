import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, qs } from '../api.js';
import { useAction, useFetch } from '../hooks.js';
import Filters, { emptyFilters } from '../components/Filters.jsx';
import { Alert, IssueCard, Loader, Pager, Spinner, Stat, Title } from '../components/ui.jsx';

const Charts = lazy(() => import('../components/Charts.jsx'));

export default function OwnerDashboard() {
  const [filters, setFilters] = useState(emptyFilters);
  const [page, setPage] = useState(1);
  const summary = useFetch(`/dashboard/summary${qs(filters)}`);
  const issues = useFetch(`/issues${qs({ ...filters, page, limit: 6 })}`);
  const employees = useFetch('/employees?limit=500');
  const requests = employees.data?.rows.filter((u) => u.reset_requested_at) ?? [];
  const download = useAction();
  const report = (type, ext) => download.run(() => api.download(`/reports/${type}${qs(filters)}`, `fabric-report.${ext}`));

  return (
    <>
      <Title action={(
        <div className="flex gap-2">
          <button className="btn btn-soft" disabled={download.busy} onClick={() => report('excel', 'xlsx')}>⬇ Excel</button>
          <button className="btn btn-soft" disabled={download.busy} onClick={() => report('pdf', 'pdf')}>⬇ PDF</button>
        </div>
      )}>Owner dashboard</Title>
      <Alert error={download.error} />
      {requests.length > 0 && (
        <Link to="/owner/employees" className="block rounded-xl bg-amber-100 p-3 text-sm font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Password reset requested by: {requests.map((u) => u.name).join(', ')}. Tap to reset.
        </Link>
      )}
      <Filters value={filters} onChange={(v) => { setFilters(v); setPage(1); }} />
      <p className="text-sm text-slate-500">Date filters use the fabric issue date.</p>
      <Loader q={summary}>{(s) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label="Total fabric issued" value={s.totals.meters} unit="m" />
            <Stat label="Target" value={s.totals.target} unit="pcs" />
            <Stat label="Completed" value={s.totals.completed} unit="pcs" tone="text-emerald-600 dark:text-emerald-400" />
            <Stat label="Pending" value={s.totals.pending} unit="pcs" tone="text-amber-600 dark:text-amber-400" />
            <Stat label="Leftover fabric (after targets)" value={s.totals.leftover} unit="m" />
            <Stat label="Fabric used in completed pcs" value={s.totals.completed_meters} unit="m" />
            <Stat label="Fabric for pending pcs" value={s.totals.pending_meters} unit="m" />
          </div>
          <Suspense fallback={<Spinner />}><Charts summary={s} /></Suspense>
        </div>
      )}</Loader>
      <h2 className="text-xl font-bold">Fabric issues</h2>
      <Loader q={issues}>{(d) => (
        <>
          {!d.rows.length && <p className="card text-center text-slate-500">No fabric issues found.</p>}
          <div className="grid gap-4 md:grid-cols-2">{d.rows.map((i) => <IssueCard key={i.id} issue={i} showEmployee />)}</div>
          <Pager data={d} onPage={setPage} />
        </>
      )}</Loader>
    </>
  );
}
