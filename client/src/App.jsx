import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import { Alert, Spinner } from './components/ui.jsx';
import Login from './pages/Login.jsx';

const OwnerDashboard = lazy(() => import('./pages/OwnerDashboard.jsx'));
const Issues = lazy(() => import('./pages/Issues.jsx'));
const Designs = lazy(() => import('./pages/Designs.jsx'));
const Employees = lazy(() => import('./pages/Employees.jsx'));
const Logins = lazy(() => import('./pages/Logins.jsx'));
const EmployeeDashboard = lazy(() => import('./pages/EmployeeDashboard.jsx'));
const FabricCalculator = lazy(() => import('./pages/FabricCalculator.jsx'));
const WorkHistory = lazy(() => import('./pages/WorkHistory.jsx'));
const Account = lazy(() => import('./pages/Account.jsx'));
const RecycleBin = lazy(() => import('./pages/RecycleBin.jsx'));

export default function App() {
  const { loading, error, user, refresh } = useAuth();
  if (loading) return <Spinner />;
  if (error) {
    return (
      <main className="mx-auto max-w-md space-y-3 p-6">
        <Alert error={error} />
        <button className="btn btn-primary w-full" onClick={refresh}>Try again</button>
      </main>
    );
  }
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }
  const home = `/${user.role}`;
  // Route guards are for convenience only; the API enforces every permission itself.
  return (
    <Routes>
      <Route element={<Layout />}>
        {user.role === 'owner' ? (
          <>
            <Route path="/owner" element={<OwnerDashboard />} />
            <Route path="/owner/issues" element={<Issues />} />
            <Route path="/owner/work" element={<WorkHistory />} />
            <Route path="/owner/designs" element={<Designs />} />
            <Route path="/owner/employees" element={<Employees />} />
            <Route path="/owner/logins" element={<Logins />} />
            <Route path="/owner/recycle" element={<RecycleBin />} />
          </>
        ) : (
          <>
            <Route path="/employee" element={<EmployeeDashboard />} />
            <Route path="/employee/calculator" element={<FabricCalculator />} />
            <Route path="/employee/history" element={<WorkHistory />} />
          </>
        )}
        <Route path="/account" element={<Account />} />
        <Route path="*" element={<Navigate to={home} replace />} />
      </Route>
    </Routes>
  );
}
