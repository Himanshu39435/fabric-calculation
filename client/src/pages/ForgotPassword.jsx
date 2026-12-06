import { useState } from 'react';
import { api } from '../api.js';
import { useAction } from '../hooks.js';
import { Alert, Field, PasswordField } from '../components/ui.jsx';

const empty = { identifier: '', recoveryCode: '', newPassword: '', confirm: '' };

export default function ForgotPassword({ onBack }) {
  const [role, setRole] = useState('employee');
  const [f, setF] = useState(empty);
  const action = useAction();
  const bind = (k) => ({ value: f[k], required: true, onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const choose = (r) => { setRole(r); setF(empty); action.run(async () => {}); };

  const submit = async (e) => {
    e.preventDefault();
    const employee = role === 'employee';
    const ok = await action.run(async () => {
      if (employee) return api.post('/auth/forgot', { identifier: f.identifier });
      if (f.newPassword !== f.confirm) throw new Error('New passwords do not match');
      return api.post('/auth/recover', f);
    }, employee
      ? 'If this employee account exists, the request was sent. Ask the Owner for your new password.'
      : 'Password reset. Go back and log in, then create a new recovery code in Account.');
    if (ok) setF(empty);
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-md space-y-4 !p-6">
        <h1 className="text-2xl font-bold">Forgot password</h1>
        <div className="grid grid-cols-2 gap-2">
          {['employee', 'owner'].map((r) => (
            <button key={r} type="button" aria-pressed={role === r} className={`btn ${role === r ? 'btn-primary' : 'btn-soft'}`} onClick={() => choose(r)}>
              {r === 'owner' ? 'Owner' : 'Employee'}
            </button>
          ))}
        </div>
        <p className="text-sm text-slate-500">
          {role === 'owner' ? 'Enter your recovery code and choose a new password.' : 'Send a request. The Owner will set a new password for you.'}
        </p>
        <Alert {...action} />
        <Field label="Mobile number or username" autoCapitalize="none" autoComplete="username" {...bind('identifier')} />
        {role === 'owner' && (
          <>
            <Field label="Recovery code" autoComplete="off" {...bind('recoveryCode')} />
            <PasswordField label="New password (8+ characters, letters and numbers)" autoComplete="new-password" {...bind('newPassword')} />
            <PasswordField label="Confirm new password" autoComplete="new-password" {...bind('confirm')} />
          </>
        )}
        <button className="btn btn-primary w-full" disabled={action.busy}>
          {action.busy ? 'Please wait…' : role === 'owner' ? 'Reset password' : 'Send request to Owner'}
        </button>
        <button type="button" className="btn btn-soft w-full" onClick={onBack}>Back to login</button>
      </form>
    </main>
  );
}
