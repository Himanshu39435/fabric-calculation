import { useState } from 'react';
import { api, qs } from '../api.js';
import { useAction, useFetch } from '../hooks.js';
import { Alert, Badge, Field, Loader, Pager, PasswordField, Table, Title } from '../components/ui.jsx';

function EmployeeForm({ mode, user, onClose, onSaved }) {
  const [f, setF] = useState({ name: user.name ?? '', username: user.username ?? '', mobile: user.mobile ?? '', password: '' });
  const action = useAction();
  const bind = (k) => ({ value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const submit = async (e) => {
    e.preventDefault();
    const save = {
      create: () => api.post('/employees', f),
      edit: () => api.patch(`/employees/${user.id}`, { ...f, active: user.active }),
      reset: () => api.post(`/employees/${user.id}/reset-password`, { password: f.password }),
    }[mode];
    if (await action.run(save)) onSaved({ create: 'Employee created.', edit: 'Employee updated.', reset: `Password reset for ${user.name}.` }[mode]);
  };
  return (
    <form onSubmit={submit} className="card max-w-lg space-y-4">
      <h2 className="text-xl font-bold">{{ create: 'New employee', edit: 'Edit employee', reset: `Reset password: ${user.name}` }[mode]}</h2>
      {mode !== 'reset' && (
        <>
          <Field label="Full name" required autoComplete="off" {...bind('name')} />
          <Field label="Username" required autoCapitalize="none" autoComplete="off"
            pattern={'[A-Za-z0-9@._\\-]+'} title="Letters, numbers, @, dot, dash and underscore"
            {...bind('username')} />
          <Field label="Mobile number (optional)" inputMode="numeric" autoComplete="off" {...bind('mobile')} />
        </>
      )}
      {mode !== 'edit' && <PasswordField label="Password (8+ characters, letters and numbers)" required autoComplete="new-password" {...bind('password')} />}
      <Alert error={action.error} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-soft" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={action.busy}>{action.busy ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  );
}

export default function Employees() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState('');
  const q = useFetch(`/employees${qs({ page, search })}`);
  const action = useAction();
  const open = (mode, user = {}) => { setMessage(''); setForm({ mode, user }); };
  const toggle = async (u) => {
    if (u.active && !window.confirm(`Disable ${u.name}? They will be logged out.`)) return;
    setMessage('');
    const body = { name: u.name, username: u.username, mobile: u.mobile ?? '', active: !u.active };
    if (await action.run(() => api.patch(`/employees/${u.id}`, body))) q.reload();
  };
  if (form) return <EmployeeForm {...form} onClose={() => setForm(null)} onSaved={(m) => { setForm(null); setMessage(m); q.reload(); }} />;
  return (
    <>
      <Title action={<button className="btn btn-primary" onClick={() => open('create')}>+ New employee</button>}>Employees</Title>
      <Alert error={action.error} success={message} />
      <input className="input" type="search" aria-label="Search employees" placeholder="Search name, username or mobile" value={search}
        onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      <Loader q={q}>{(d) => (
        <>
          <Table head={['Name', 'Username', 'Mobile', 'Status', 'Actions']} rows={d.rows.map((u) => ({
            key: u.id,
            cells: [<b>{u.name}</b>, u.username, u.mobile || '—',
              <Badge ok={u.active && !u.locked && !u.reset_requested_at}>{!u.active ? 'Disabled' : u.reset_requested_at ? 'Reset requested' : u.locked ? 'Locked' : 'Active'}</Badge>,
              <div className="flex gap-2">
                <button className="btn btn-soft text-sm" onClick={() => open('edit', u)}>Edit</button>
                <button className="btn btn-soft whitespace-nowrap text-sm" onClick={() => open('reset', u)}>Reset password</button>
                <button className={`btn text-sm ${u.active ? 'btn-danger' : 'btn-primary'}`} disabled={action.busy} onClick={() => toggle(u)}>{u.active ? 'Disable' : 'Enable'}</button>
              </div>],
          }))} />
          <Pager data={d} onPage={setPage} />
        </>
      )}</Loader>
    </>
  );
}
