import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useAction } from '../hooks.js';
import { Alert, Field, PasswordField } from '../components/ui.jsx';
import { ThemeButton } from '../components/Layout.jsx';
import ForgotPassword from './ForgotPassword.jsx';

export default function Login() {
  const { needsSetup, tokenRequired, notice, refresh } = useAuth();
  const [f, setF] = useState({ identifier: '', name: '', username: '', mobile: '', password: '', confirm: '', setupToken: '' });
  const action = useAction();
  const bind = (k) => ({ value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });

  const [forgot, setForgot] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    action.run(async () => {
      if (needsSetup) {
        if (f.password !== f.confirm) throw new Error('Passwords do not match');
        const { name, username, mobile, password, setupToken } = f;
        await api.post('/auth/setup', { name, username, mobile, password, setupToken });
      } else {
        await api.post('/auth/login', { identifier: f.identifier, password: f.password });
      }
      await refresh();
    });
  };

  if (forgot) return <ForgotPassword onBack={() => setForgot(false)} />;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-4">
      <form onSubmit={submit} className="card w-full max-w-md space-y-4 !p-6">
        <div>
          <h1 className="text-2xl font-bold">Pant Fabric Calculator</h1>
          <p className="text-slate-500">{needsSetup ? 'First-time setup: create the Owner account' : 'Log in to continue'}</p>
        </div>
        <Alert error={action.error || notice} />
        {needsSetup ? (
          <>
            <Field label="Full name" required autoComplete="name" {...bind('name')} />
            <Field label="Username" required autoCapitalize="none" autoComplete="username"
              pattern={'[A-Za-z0-9@._\\-]+'} title="Letters, numbers, @, dot, dash and underscore"
              {...bind('username')} />
            <Field label="Mobile number (optional)" inputMode="numeric" autoComplete="tel" {...bind('mobile')} />
          </>
        ) : <Field label="Mobile number or username" required autoCapitalize="none" autoComplete="username" {...bind('identifier')} />}
        <PasswordField label="Password" required autoComplete={needsSetup ? 'new-password' : 'current-password'} {...bind('password')} />
        {needsSetup && (
          <>
            <PasswordField label="Confirm password" required autoComplete="new-password" {...bind('confirm')} />
            <p className="text-sm text-slate-500">At least 8 characters, with letters and numbers.</p>
            {tokenRequired && <PasswordField label="Setup token (from server settings)" required autoComplete="off" {...bind('setupToken')} />}
          </>
        )}
        <button className="btn btn-primary w-full" disabled={action.busy}>
          {action.busy ? 'Please wait…' : needsSetup ? 'Create Owner account' : 'Log in'}
        </button>
        {!needsSetup && (
          <button type="button" className="min-h-12 w-full cursor-pointer font-semibold text-indigo-600 dark:text-indigo-400" onClick={() => setForgot(true)}>
            Forgot password?
          </button>
        )}
      </form>
      <ThemeButton />
    </main>
  );
}
