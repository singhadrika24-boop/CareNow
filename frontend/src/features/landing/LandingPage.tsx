import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BellRing, ClipboardCheck, Gauge, ListTodo, Stethoscope, UserCog } from 'lucide-react';
import { Logo } from './Logo';
import { Modal, BandTag, LoadMeter } from '../../components/ui';
import { seedData } from '../../data/seed';
import { nurseWorkload } from '../../engine/workload';

const FEATURES = [
  {
    icon: Gauge,
    title: 'Real workload, not just patient count',
    text: 'Two nurses may have the same number of patients but very different amounts of work. CareNow helps supervisors see actual workload.',
  },
  {
    icon: ClipboardCheck,
    title: 'Complete handovers',
    text: 'Structured handover notes or speech input help identify missing information before the next nurse takes over.',
  },
  {
    icon: ListTodo,
    title: 'Unfinished work stays visible',
    text: 'Tasks that remain incomplete at shift end are tracked and transferred with ownership.',
  },
  {
    icon: BellRing,
    title: 'Help requests in one place',
    text: 'Nurses can ask for help, while supervisors see pending requests and can assign available qualified staff.',
  },
];

/** Live preview: computed by the real workload engine on the synthetic seed shift. */
function HeroPreview() {
  const rows = useMemo(() => {
    const d = seedData();
    return ['N1', 'N2'].map((id) => {
      const nurse = d.nurses.find((n) => n.id === id)!;
      const w = nurseWorkload(nurse, d);
      return { nurse, w, beds: d.patients.filter((p) => p.assignedNurseId === id).map((p) => p.bed.replace('B', 'Bed ')) };
    });
  }, []);
  return (
    <figure className="hero-preview panel" aria-label="Example from the CareNow workload view">
      <div className="hero-preview-head">
        <span className="small"><strong>Workload view</strong> · 16:30</span>
        <span className="xs muted">Synthetic data</span>
      </div>
      {rows.map(({ nurse, w, beds }) => (
        <div key={nurse.id} className="hero-row">
          <div className="row spread">
            <div>
              <div style={{ fontWeight: 600 }}>{nurse.name}</div>
              <div className="xs muted">2 patients · {beds.join(', ')}</div>
            </div>
            <BandTag band={w.band} percent={w.percent} />
          </div>
          <LoadMeter percent={w.percent} band={w.band} label={`${nurse.name} workload`} />
          <div className="xs muted">{w.topFactors.slice(0, 3).map((f) => `${f.label} ${Math.round(f.points)} pts`).join(' · ')}</div>
        </div>
      ))}
      <figcaption className="hero-caption">
        Same patient count, very different workload.
      </figcaption>
    </figure>
  );
}

function RequestAccess({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Request access" onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>Close</button>}>
      <p style={{ margin: 0 }}>CareNow accounts are set up by your hospital. Please contact your hospital administrator or ward supervisor to get access.</p>
    </Modal>
  );
}

export default function LandingPage() {
  const [requesting, setRequesting] = useState(false);
  return (
    <div className="landing">
      <header className="landing-nav">
        <Logo />
        <nav className="row">
          <a href="#how" className="btn btn-ghost btn-sm hide-sm">How it helps</a>
          <a href="#who" className="btn btn-ghost btn-sm hide-sm">Who it’s for</a>
          <Link to="/login" className="btn btn-secondary btn-sm">Log in</Link>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">ICU shift coordination</p>
          <h1>Stop critical information and unfinished work from getting lost during an understaffed ICU shift.</h1>
          <p className="lead">
            CareNow is a coordination tool for ICU nurses and supervisors. It does not treat patients or make medical decisions — it makes sure nothing falls through the cracks when everyone is overloaded.
          </p>
          <div className="row wrap" style={{ gap: 12 }}>
            <Link to="/login" className="btn btn-primary btn-lg">Log in <ArrowRight size={18} /></Link>
            <button className="btn btn-secondary btn-lg" onClick={() => setRequesting(true)}>Request access</button>
          </div>
        </div>
        <HeroPreview />
      </section>

      <section className="landing-section problem">
        <h2>The problem</h2>
        <p>
          In an understaffed ICU, supervisors usually see how many patients each nurse has — not how much work those patients need.
          At shift change, hours of context are squeezed into a few rushed minutes, so important details are missed.
          Tasks that were not finished can quietly disappear between shifts.
        </p>
      </section>

      <section className="landing-section" id="how">
        <h2>How it helps</h2>
        <div className="feature-grid">
          {FEATURES.map((f) => (
            <article key={f.title} className="feature">
              <f.icon size={22} aria-hidden className="feature-icon" />
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section" id="who">
        <h2>Who it’s for</h2>
        <div className="who-grid">
          <article className="who">
            <UserCog size={24} aria-hidden />
            <div>
              <h3>Supervisor</h3>
              <p>Sees workload, assignments, help requests and shift-level coordination.</p>
            </div>
          </article>
          <article className="who">
            <Stethoscope size={24} aria-hidden />
            <div>
              <h3>Nurse</h3>
              <p>Sees patient responsibilities, assigned tasks, help requests and handover.</p>
            </div>
          </article>
        </div>
      </section>

      <footer className="landing-foot">
        <div className="row wrap spread" style={{ gap: 16 }}>
          <Logo />
          <Link to="/login" className="btn btn-primary">Log in to the demo</Link>
        </div>
        <p className="small muted">
          CareNow is a prototype built for the TX-HSM-02 hackathon challenge. All patients, staff and results shown are synthetic. CareNow supports coordination only — it does not diagnose, treat or make clinical decisions, and it is not for clinical use.
        </p>
      </footer>
      {requesting && <RequestAccess onClose={() => setRequesting(false)} />}
    </div>
  );
}
