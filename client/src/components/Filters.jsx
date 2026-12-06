import { useFetch } from '../hooks.js';
import { Field, Alert } from './ui.jsx';

export const emptyFilters = { from: '', to: '', design: '', employee: '' };

export default function Filters({ value, onChange }) {
  const designs = useFetch('/designs');
  const employees = useFetch('/employees?limit=500');
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  return (
    <div className="card grid grid-cols-2 gap-3 lg:grid-cols-5">
      <Field label="From date" type="date" value={value.from} onChange={set('from')} />
      <Field label="To date" type="date" value={value.to} onChange={set('to')} />
      <Field label="Design" value={value.design} onChange={set('design')}>
        <option value="">All designs</option>
        {designs.data?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </Field>
      <Field label="Employee" value={value.employee} onChange={set('employee')}>
        <option value="">All employees</option>
        {employees.data?.rows.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </Field>
      <button className="btn btn-soft col-span-2 self-end lg:col-span-1" onClick={() => onChange(emptyFilters)}>Clear filters</button>
      {(designs.error || employees.error) && <div className="col-span-full"><Alert error={designs.error || employees.error} /></div>}
    </div>
  );
}
