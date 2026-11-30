import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight, BellRing, ClipboardCheck, ClipboardList, FileClock, Gauge, LayoutDashboard, ListChecks, LogOut, Menu,
  PlayCircle, RotateCcw, Users,
} from 'lucide-react';
import { useCareNow, type Role } from '../../store/useCareNow';
import { ConfirmDialog, SyntheticBanner } from '../../components/ui';
import { fmtTime } from '../../engine/time';
import { Logo } from '../landing/Logo';

const SUPERVISOR_NAV = [
  { to: '/supervisor', end: true, label: 'Command center', icon: LayoutDashboard },
  { to: '/supervisor/workload', label: 'Workload', icon: Gauge },
  { to: '/supervisor/assign', label: 'Assignments', icon: Users },
  { to: '/supervisor/requests', label: 'Help requests', icon: BellRing },
  { to: '/supervisor/tasks', label: 'Tasks', icon: ListChecks },
  { to: '/supervisor/handover', label: 'Handover', icon: ClipboardList },
  { to: '/supervisor/transition', label: 'Shift transition', icon: ArrowLeftRight },
  { to: '/supervisor/simulator', label: 'Shift simulator', icon: PlayCircle },
  { to: '/supervisor/audit', label: 'Audit log', icon: FileClock },
];

const NURSE_NAV = [
  { to: '/nurse', end: true, label: 'My patients', icon: LayoutDashboard },
  { to: '/nurse/tasks', label: 'My tasks', icon: ListChecks },
  { to: '/nurse/requests', label: 'Ask for help', icon: BellRing },
  { to: '/nurse/handover', label: 'My handover', icon: ClipboardCheck },
];

export default function AppShell({ role }: { role: Role }) {
  const session = useCareNow((s) => s.session);
  const now = useCareNow((s) => s.data.now);
  const shift = useCareNow((s) => s.data.shift);
  const openRequests = useCareNow((s) => s.data.requests.filter((r) => r.status === 'open').length);
  const logout = useCareNow((s) => s.logout);
  const resetDemo = useCareNow((s) => s.resetDemo);
  const navigate = useNavigate();
  const [confirmReset, setConfirmReset] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const nav = role === 'supervisor' ? SUPERVISOR_NAV : NURSE_NAV;

  return (
    <div className="shell">
      <SyntheticBanner />
      <div className="shell-body">
        <aside className={`sidebar ${menuOpen ? 'open' : ''}`} aria-label="Main navigation">
          <div className="sidebar-brand">
            <Logo />
            <span className="xs muted">{role === 'supervisor' ? 'Supervisor' : 'Nurse'} view</span>
          </div>
          <nav>
            {nav.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className="nav-link" onClick={() => setMenuOpen(false)}>
                <item.icon size={18} aria-hidden />
                <span className="grow">{item.label}</span>
                {item.to.endsWith('/requests') && openRequests > 0 && <span className="nav-count num" aria-label={`${openRequests} open`}>{openRequests}</span>}
              </NavLink>
            ))}
          </nav>
          <div className="sidebar-foot">
            <button className="btn btn-ghost btn-sm" onClick={() => setConfirmReset(true)}>
              <RotateCcw size={15} /> Reset demo data
            </button>
          </div>
        </aside>
        <div className="main">
          <header className="topbar">
            <button className="btn btn-ghost btn-sm menu-btn" onClick={() => setMenuOpen((v) => !v)} aria-label="Toggle navigation" aria-expanded={menuOpen}>
              <Menu size={20} />
            </button>
            <div className="row topbar-shift">
              <span className="shift-dot" aria-hidden />
              <span className="small"><strong>ICU · {shift === 'day' ? 'Day' : 'Night'} shift</strong> <span className="muted">· 9 beds · simulated time</span> <span className="num"><strong>{fmtTime(now)}</strong></span></span>
            </div>
            <div className="row">
              <span className="small muted hide-sm">{session?.name}</span>
              <button className="btn btn-secondary btn-sm" onClick={() => { logout(); navigate('/'); }}>
                <LogOut size={15} /> Log out
              </button>
            </div>
          </header>
          <main className="content" id="main">
            <Outlet />
          </main>
        </div>
      </div>
      {confirmReset && (
        <ConfirmDialog
          title="Reset demo data?"
          body={<p>This restores the synthetic shift to 16:30 and clears all changes, approvals and acknowledgements made in this browser.</p>}
          confirmLabel="Reset"
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => { resetDemo(); setConfirmReset(false); }}
        />
      )}
    </div>
  );
}
