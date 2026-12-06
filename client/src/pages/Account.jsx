import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useAction } from '../hooks.js';
import { Alert, PasswordField, Title } from '../components/ui.jsx';

const empty = { currentPassword: '', newPassword: '', confirm: '' };

function RecoveryCode() {
  const { user, refresh } = useAuth();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const action = useAction();
  const submit = (e) => {
    e.preventDefault();
    action.run(async () => {
      const r = await api.post('/auth/recovery-code', { currentPassword: password });
      setCode(r.recoveryCode);
      setPassword('');
      await refresh();
    });
  };
  return (
    <form onSubmit={submit} className="card max-w-md space-y-4">
      <h2 className="text-xl font-bold">Owner recovery code</h2>
      <p className="text-sm text-slate-500">
        Use it if you forget your password. {user.has_recovery ? 'A code is active; a new one replaces it.' : 'No code is active yet.'}
      </p>
      <Alert error={action.error} />
      {code && (
        <div className="space-y-2 rounded-xl bg-amber-100 p-3 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <p className="select-all break-all text-center font-mono text-lg font-bold">{code}</p>
          <p className="text-sm">Write it down and keep it safe. It is shown only now and works only once.</p>
        </div>
      )}
      <PasswordField label="Your password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <button className="btn btn-primary w-full" disabled={action.busy}>{action.busy ? 'Please wait…' : 'Generate recovery code'}</button>
    </form>
  );
}

export default function Account() {
  const { user } = useAuth();
  const [f, setF] = useState(empty);
  const action = useAction();
  const bind = (k) => ({ value: f[k], required: true, onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const submit = async (e) => {
    e.preventDefault();
    const ok = await action.run(async () => {
      if (f.newPassword !== f.confirm) throw new Error('New passwords do not match');
      await api.post('/auth/change-password', f);
    }, 'Password changed. Other devices were logged out.');
    if (ok) setF(empty);
  };
  return (
    <>
      <Title>Change password</Title>
      <form onSubmit={submit} className="card max-w-md space-y-4">
        <Alert {...action} />
        <PasswordField label="Current password" autoComplete="current-password" {...bind('currentPassword')} />
        <PasswordField label="New password" autoComplete="new-password" {...bind('newPassword')} />
        <PasswordField label="Confirm new password" autoComplete="new-password" {...bind('confirm')} />
        <button className="btn btn-primary w-full" disabled={action.busy}>{action.busy ? 'Saving…' : 'Change password'}</button>
      </form>
      {user.role === 'owner' && <RecoveryCode />}
    </>
  );
}
