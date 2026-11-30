import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useCareNow, type Role } from './store/useCareNow';
import { Toasts } from './components/ui';
import LandingPage from './features/landing/LandingPage';
import LoginPage from './features/auth/LoginPage';
import AppShell from './features/shell/AppShell';
import CommandCenter from './features/command/CommandCenter';
import WorkloadPage from './features/workload/WorkloadPage';
import AssignmentPage from './features/assign/AssignmentPage';
import RequestsPage from './features/requests/RequestsPage';
import TasksPage from './features/tasks/TasksPage';
import HandoverPage from './features/handover/HandoverPage';
import TransitionPage from './features/transition/TransitionPage';
import AuditPage from './features/audit/AuditPage';
import NurseHome from './features/nurse/NurseHome';
import NotFound from './features/shell/NotFound';

// The simulator pulls in the charting library; load it on demand.
const SimulatorPage = lazy(() => import('./features/sim/SimulatorPage'));

function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const session = useCareNow((s) => s.session);
  const loggedOut = useCareNow((s) => s.loggedOut);
  const location = useLocation();
  if (!session) return loggedOut ? <Navigate to="/" replace /> : <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (session.role !== role) return <Navigate to={session.role === 'supervisor' ? '/supervisor' : '/nurse'} replace />;
  return <>{children}</>;
}

const loading = <div className="page-loading" role="status">Loading…</div>;

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/supervisor" element={<RequireRole role="supervisor"><AppShell role="supervisor" /></RequireRole>}>
          <Route index element={<CommandCenter />} />
          <Route path="workload" element={<WorkloadPage />} />
          <Route path="assign" element={<AssignmentPage />} />
          <Route path="requests" element={<RequestsPage />} />
          <Route path="tasks" element={<TasksPage />} />
          <Route path="handover" element={<HandoverPage />} />
          <Route path="transition" element={<TransitionPage />} />
          <Route path="simulator" element={<Suspense fallback={loading}><SimulatorPage /></Suspense>} />
          <Route path="audit" element={<AuditPage />} />
        </Route>
        <Route path="/nurse" element={<RequireRole role="nurse"><AppShell role="nurse" /></RequireRole>}>
          <Route index element={<NurseHome />} />
          <Route path="tasks" element={<TasksPage mine />} />
          <Route path="requests" element={<RequestsPage nurseView />} />
          <Route path="handover" element={<HandoverPage mine />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Toasts />
    </>
  );
}
