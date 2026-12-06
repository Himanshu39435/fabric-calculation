import { Suspense, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Spinner } from './ui.jsx';

export function ThemeButton() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () => {
    document.documentElement.classList.toggle('dark', !dark);
    try { localStorage.setItem('theme', dark ? 'light' : 'dark'); } catch { /* theme just is not remembered */ }
    setDark(!dark);
  };
  return <button className="btn btn-soft !px-3 text-sm" onClick={toggle}>{dark ? '☀️ Light' : '🌙 Dark'}</button>;
}

const LINKS = {
  owner: [['/owner', 'Dashboard'], ['/owner/issues', 'Issue fabric'], ['/owner/work', 'Work entries'], ['/owner/designs', 'Designs'],
    ['/owner/employees', 'Employees'], ['/owner/recycle', 'Recycle bin'], ['/owner/logins', 'Login history'], ['/account', 'Account']],
  employee: [['/employee', 'My fabric'], ['/employee/calculator', 'Fabric calculator'], ['/employee/history', 'My history'], ['/account', 'Account']],
};

export default function Layout() {
  const { user, logout } = useAuth();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex items-center justify-between gap-2 py-3">
            <div className="min-w-0">
              <p className="truncate font-bold text-indigo-600 dark:text-indigo-400">Pant Fabric Calculator</p>
              <p className="truncate text-xs text-slate-500">{user.name} · {user.role === 'owner' ? 'Owner' : 'Employee'}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <ThemeButton />
              <button className="btn btn-soft !px-3 text-sm" onClick={() => logout()}>Logout</button>
            </div>
          </div>
          <nav className="flex gap-2 overflow-x-auto pb-3">
            {LINKS[user.role].map(([to, label]) => (
              <NavLink key={to} to={to} end className={({ isActive }) => `btn shrink-0 !min-h-11 !px-4 text-sm ${isActive ? 'btn-primary' : 'btn-soft'}`}>{label}</NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-4 p-4 pb-16">{user.role === 'owner' && user.has_recovery === false && (
          <Link to="/account" className="block rounded-xl bg-amber-100 p-3 text-sm font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            Create your recovery code in Account, so you can reset a forgotten password. Tap here.
          </Link>
        )}
        <Suspense fallback={<Spinner />}><Outlet /></Suspense></main>
    </div>
  );
}
