import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BadgeCheck, Building2, CheckCircle2, ClipboardCheck, Copy, Eye, EyeOff, Gauge, KeyRound, Loader2, Lock, Mail, ShieldCheck, Stethoscope, UserCog } from 'lucide-react';
import { useCareNow, type Role } from '../../store/useCareNow';
import { Logo } from '../landing/Logo';
import { AuthError, DEMO_DAILY_CODE, DEMO_HOSPITAL_ID, HEX_ID, signIn, signInWithGoogle, type AuthResponse } from '../../services/auth';

const emailFor = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '.') + '@carenow.demo';

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function Field({ id, label, icon, hint, children }: { id: string; label: string; icon: ReactNode; hint?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-input">{icon}{children}</div>
      {hint && <p className="xs muted" style={{ margin: '4px 0 0' }}>{hint}</p>}
    </div>
  );
}

export default function LoginPage() {
  const nurses = useCareNow((s) => s.data.nurses);
  const login = useCareNow((s) => s.login);
  const navigate = useNavigate();
  const location = useLocation();
  const charge = nurses.find((n) => n.role === 'charge');
  const firstNurse = nurses.find((n) => n.role !== 'charge') ?? nurses[0];

  const [role, setRole] = useState<Role>('nurse');
  const [email, setEmail] = useState(emailFor(firstNurse?.name ?? 'nurse'));
  const [password, setPassword] = useState('demo-password');
  const [hospitalId, setHospitalId] = useState(DEMO_HOSPITAL_ID);
  const [dailyCode, setDailyCode] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AuthResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const isSup = role === 'supervisor';

  function switchRole(r: Role) {
    setRole(r);
    setError('');
    setResult(null);
    setEmail(emailFor(r === 'supervisor' ? charge?.name ?? 'supervisor' : firstNurse?.name ?? 'nurse'));
  }

  function nurseFieldsError() {
    if (!HEX_ID.test(hospitalId.trim())) return 'Hospital ID must be hexadecimal, for example 4F2A9C.';
    if (!dailyCode.trim()) return 'Enter today’s access code from your supervisor.';
    return '';
  }

  async function run(fn: () => Promise<AuthResponse>) {
    setBusy(true);
    setError('');
    try {
      setResult(await fn());
    } catch (e) {
      setError(e instanceof AuthError ? e.message : 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.');
    if (!password) return setError('Enter your password.');
    if (!isSup) {
      const msg = nurseFieldsError();
      if (msg) return setError(msg);
    }
    run(() => (isSup ? signIn({ role: 'supervisor', email, password }) : signIn({ role: 'nurse', email, password, hospitalId: hospitalId.trim(), dailyCode })));
  }

  function google() {
    if (!isSup) {
      const msg = nurseFieldsError();
      if (msg) return setError(`${msg} Google replaces only your email and password.`);
    }
    run(() => signInWithGoogle(role, isSup ? undefined : { hospitalId: hospitalId.trim(), dailyCode }));
  }

  /** Enters the prototype dashboards (outside the login spec, kept so the demo still works). */
  function openWorkspace() {
    if (isSup) {
      login({ role: 'supervisor', userId: charge?.id ?? 'SUP', name: `${charge?.name ?? 'Shift supervisor'} (charge nurse)` });
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from?.startsWith('/supervisor') ? from : '/supervisor');
      return;
    }
    const nurse = nurses.find((n) => emailFor(n.name) === email.toLowerCase()) ?? firstNurse;
    login({ role: 'nurse', userId: nurse.id, name: nurse.name });
    navigate('/nurse');
  }

  function copyCode() {
    navigator.clipboard?.writeText(DEMO_DAILY_CODE).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const points: [typeof Gauge, string][] = isSup
    ? [[Gauge, 'Real workload per nurse, not patient count'], [UserCog, 'Approve safe reassignments in one click'], [KeyRound, 'Share today’s nurse access code with your team']]
    : [[ClipboardCheck, 'Structured handover with missing-info checks'], [BadgeCheck, 'Interrupted tasks remember where you stopped'], [Building2, 'Hospital ID + daily code keep sign-in on site']];

  return (
    <div className="auth">
      <aside className={`auth-brand ${isSup ? 'is-admin' : ''}`}>
        <div className="auth-brand-top"><Logo /></div>
        <div className="auth-brand-body">
          <span className="auth-chip">{isSup ? <><ShieldCheck size={14} /> Supervisor console · admin access</> : <><Stethoscope size={14} /> Bedside workspace</>}</span>
          <h2>{isSup ? 'Run the whole shift from one calm screen.' : 'Your patients, tasks and handover in one place.'}</h2>
          <ul className="auth-points">
            {points.map(([I, t]) => <li key={t}><span><I size={16} /></span>{t}</li>)}
          </ul>
        </div>
        <div className="auth-glass" aria-hidden>
          <div className="auth-glass-row"><b>ICU · Day shift</b><span>16:30</span></div>
          <div className="auth-glass-bar"><i style={{ width: isSup ? '79%' : '45%' }} /></div>
          <small>{isSup ? '4 nurses · 8 patients · 1 open help request' : '2 patients · 3 tasks due this hour'}</small>
        </div>
        <p className="auth-legal">Prototype · synthetic data only · not for clinical use</p>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <Link to="/" className="auth-back"><ArrowLeft size={15} /> Back to home</Link>
          <h1>Sign in to CareNow</h1>
          <p className="muted small">Choose your workspace. Nurses and supervisors sign in differently.</p>

          <div className="auth-tabs" role="tablist" aria-label="Account type">
            <button type="button" role="tab" aria-selected={!isSup} onClick={() => switchRole('nurse')}><Stethoscope size={16} /> <span>Nurse</span></button>
            <button type="button" role="tab" aria-selected={isSup} onClick={() => switchRole('supervisor')}><ShieldCheck size={16} /> <span>Supervisor</span> <em>Admin</em></button>
          </div>

          {result ? (
            <div className="auth-success" role="status">
              <div className="auth-success-head"><CheckCircle2 size={22} /><div><strong>Signed in as {result.role}</strong><div className="xs muted">{email}</div></div></div>
              {result.role === 'supervisor' ? (
                <div className="auth-code-panel">
                  <div className="row spread"><span className="small" style={{ fontWeight: 650 }}>Today’s Nurse Access Code</span><span className="xs muted">Resets daily</span></div>
                  <div className="auth-code">{DEMO_DAILY_CODE.split('').map((ch, i) => <span key={i}>{ch}</span>)}</div>
                  <div className="row spread">
                    <span className="xs muted">Share it with your nurses by message, verbally or on the ward board.</span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={copyCode}><Copy size={14} /> {copied ? 'Copied' : 'Copy'}</button>
                  </div>
                </div>
              ) : (
                <p className="small" style={{ margin: 0 }}>Hospital <strong>{hospitalId.toUpperCase()}</strong> verified with today’s access code. You’re ready for your shift.</p>
              )}
              <button className={`btn btn-lg auth-submit ${isSup ? 'is-admin' : ''}`} onClick={openWorkspace}>Open {isSup ? 'supervisor' : 'nurse'} workspace <ArrowRight size={16} /></button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setResult(null)}>Sign out</button>
            </div>
          ) : (
            <>
              {isSup && <div className="auth-admin-note"><ShieldCheck size={16} /><span><strong>Admin access.</strong> Supervisors reassign patients, approve changes and issue the daily nurse access code. Every action is recorded in the audit log.</span></div>}
              <form onSubmit={submit} className="stack" noValidate>
                <Field id="email" label={isSup ? 'Work email' : 'Email'} icon={<Mail size={16} />}>
                  <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} required />
                </Field>
                <div className="field">
                  <label htmlFor="password">Password</label>
                  <div className="auth-input">
                    <Lock size={16} />
                    <input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(''); }} required />
                    <button type="button" className="auth-eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                  </div>
                </div>
                {!isSup && (
                  <div className="auth-split">
                    <Field id="hospital" label="Hospital ID" icon={<Building2 size={16} />} hint="Hexadecimal, e.g. 4F2A9C">
                      <input id="hospital" value={hospitalId} maxLength={16} spellCheck={false} style={{ fontFamily: 'ui-monospace, monospace', textTransform: 'uppercase' }} onChange={(e) => { setHospitalId(e.target.value.replace(/[^0-9a-f]/gi, '')); setError(''); }} required />
                    </Field>
                    <Field id="daily" label="Daily access code" icon={<KeyRound size={16} />} hint="From your supervisor today">
                      <input id="daily" value={dailyCode} maxLength={12} spellCheck={false} placeholder="A1B2C3" style={{ fontFamily: 'ui-monospace, monospace', textTransform: 'uppercase' }} onChange={(e) => { setDailyCode(e.target.value); setError(''); }} required />
                    </Field>
                  </div>
                )}
                {error && <p className="error-text" role="alert">{error}</p>}
                <button className={`btn btn-lg auth-submit ${isSup ? 'is-admin' : ''}`} type="submit" disabled={busy}>
                  {busy ? <><Loader2 size={16} className="spin" /> Signing in…</> : `Continue as ${isSup ? 'supervisor' : 'nurse'}`}
                </button>
              </form>
              <div className="auth-or"><span>or</span></div>
              <button type="button" className="btn btn-secondary btn-lg auth-google" onClick={google} disabled={busy}>
                <GoogleMark /> {isSup ? 'Continue with Google Workspace' : 'Continue with Google'}
              </button>
              <p className="xs muted auth-foot">
                Demo: any email and password work. {isSup ? 'After sign-in you’ll see today’s nurse access code.' : <>Today’s access code is <strong>{DEMO_DAILY_CODE}</strong> (shown to supervisors after sign-in).</>}
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
