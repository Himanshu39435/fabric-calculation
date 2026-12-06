import { useId, useState } from 'react';

export const fmt = (n) => Number(n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const day = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
export const todayLocal = () => new Date().toLocaleDateString('en-CA');

export function Field({ label, className = '', children, ...props }) {
  const id = useId();
  return (
    <div className={className}>
      <label className="label" htmlFor={id}>{label}</label>
      {children ? <select id={id} className="input" {...props}>{children}</select> : <input id={id} className="input" {...props} />}
    </div>
  );
}

const EyeIcon = ({ off }) => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
    {off && <path d="M4 4l16 16" />}
  </svg>
);

export function PasswordField({ label, ...props }) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        <input id={id} className="input !pr-14" type={show ? 'text' : 'password'} {...props} />
        <button type="button" onClick={() => setShow(!show)}
          className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-r-xl text-slate-500 hover:text-indigo-600 dark:text-slate-400"
          aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide password' : 'Show password'}>
          <EyeIcon off={!show} />
        </button>
      </div>
    </div>
  );
}

export const Alert = ({ error, success }) => {
  if (!error && !success) return null;
  return (
    <p role={error ? 'alert' : 'status'} className={`rounded-xl p-3 text-sm font-medium ${error
      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'}`}>
      {error || success}
    </p>
  );
};

export const Spinner = () => (
  <div className="flex items-center justify-center gap-3 p-8 text-slate-500" role="status">
    <span className="h-6 w-6 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent" />
    Loading…
  </div>
);

export function Loader({ q, children }) {
  if (q.error) {
    return (
      <div className="space-y-3">
        <Alert error={q.error} />
        <button className="btn btn-soft" onClick={q.reload}>Try again</button>
      </div>
    );
  }
  if (!q.data) return <Spinner />;
  return <div className={q.loading ? 'opacity-60 transition' : 'transition'}>{children(q.data)}</div>;
}

export const Title = ({ children, action }) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <h1 className="text-2xl font-bold">{children}</h1>
    {action}
  </div>
);

export const Stat = ({ label, value, unit, tone = '' }) => (
  <div className="card">
    <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
    <p className={`mt-1 text-2xl font-bold tabular-nums ${tone}`}>{fmt(value)} <span className="text-sm font-medium">{unit}</span></p>
  </div>
);

export const Badge = ({ ok, children }) => (
  <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${ok
    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'}`}>{children}</span>
);

export function Table({ head, rows, empty = 'No records found.' }) {
  if (!rows.length) return <p className="card text-center text-slate-500">{empty}</p>;
  return (
    <div className="card overflow-x-auto !p-0">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
          <tr>{head.map((h) => <th key={h} className="whitespace-nowrap px-3 py-3 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((r) => (
            <tr key={r.key}>{r.cells.map((c, i) => <td key={i} className="px-3 py-3 align-middle tabular-nums">{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({ data, onPage }) {
  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  if (pages === 1 && data.page === 1) return null;
  return (
    <nav className="mt-3 flex items-center justify-between gap-2">
      <button className="btn btn-soft" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous</button>
      <span className="text-sm">Page {data.page} of {pages}</span>
      <button className="btn btn-soft" disabled={data.page >= pages} onClick={() => onPage(data.page + 1)}>Next</button>
    </nav>
  );
}

export function SizeTable({ items }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-center text-sm tabular-nums">
        <thead className="text-slate-500 dark:text-slate-400">
          <tr><th className="py-2 text-left">Size</th><th>Target</th><th>Done</th><th>Pending</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((i) => (
            <tr key={i.size}>
              <td className="py-2 text-left font-bold">{i.size}</td>
              <td>{i.target_pcs}</td>
              <td className="text-emerald-600 dark:text-emerald-400">{i.completed_pcs}</td>
              <td className="font-semibold">{i.target_pcs - i.completed_pcs}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function IssueCard({ issue, showEmployee, children }) {
  const percent = Math.round((issue.completed_pcs / issue.target_pcs) * 100);
  return (
    <article className="card space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-bold">{issue.design_name}</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {showEmployee && `${issue.employee_name} · `}{day(issue.issue_date)} · #{issue.id}
          </p>
        </div>
        <Badge ok={!issue.pending_pcs}>{issue.pending_pcs ? `${issue.pending_pcs} pending` : 'Completed'}</Badge>
      </div>
      <p className="text-sm">
        <b>{fmt(issue.meters)} m</b> fabric · <b>{issue.target_pcs}</b> target pcs · <b>{issue.completed_pcs}</b> done · {fmt(issue.leftover_meters)} m leftover
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-emerald-500" style={{ width: `${percent}%` }} />
      </div>
      {issue.note && <p className="text-sm italic text-slate-500">{issue.note}</p>}
      <SizeTable items={issue.items} />
      {children}
    </article>
  );
}
