import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, ClipboardCheck } from 'lucide-react';
import { useCareNow } from '../../store/useCareNow';
import { BandTag, LoadMeter, Notice, PageHeader, Panel, Tag } from '../../components/ui';
import { AcuityTag, TrendTag } from '../../components/clinical';
import { nurseWorkload, isOverdue } from '../../engine/workload';
import { buildPatientHandover } from '../../engine/handover';
import { fmtTime } from '../../engine/time';
import PatientPanel from '../command/PatientPanel';

export default function NurseHome() {
  const data = useCareNow((s) => s.data);
  const session = useCareNow((s) => s.session);
  const me = data.nurses.find((n) => n.id === session?.userId);
  const mine = data.patients.filter((p) => p.assignedNurseId === me?.id && p.status === 'active');
  const [selected, setSelected] = useState<string | null>(mine[0]?.id ?? null);
  const load = useMemo(() => (me ? nurseWorkload(me, data) : null), [me, data]);
  const myTasks = data.tasks.filter((t) => t.ownerId === me?.id && t.status !== 'done');
  const responding = data.requests.filter((r) => r.responderId === me?.id && r.status === 'assigned');

  if (!me || !load) {
    return (
      <>
        <PageHeader title="My patients" />
        <Notice tone="amber">You are not on the current shift roster (the shift may have changed). <Link to="/login">Log in again</Link> as a nurse on this shift.</Notice>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={`Good afternoon, ${me.name.split(' ')[0]}`}
        subtitle={`${mine.length} patient(s) · ${myTasks.length} open task(s) · shift ends ${fmtTime(data.shiftEndsAt)}`}
        actions={<><Link to="/nurse/requests" className="btn btn-primary"><BellRing size={16} /> Ask for help</Link><Link to="/nurse/handover" className="btn btn-secondary"><ClipboardCheck size={16} /> My handover</Link></>}
      />
      {responding.length > 0 && <Notice tone="blue">You are responding to: {responding.map((r) => `${data.patients.find((p) => p.id === r.patientId)?.bed} — ${r.description}`).join('; ')}. <Link to="/nurse/requests">Mark resolved when done</Link>.</Notice>}
      <Panel title="My workload">
        <div className="stack">
          <div className="row spread"><span className="small muted">Estimated from my patients’ needs and open tasks (prototype)</span><BandTag band={load.band} percent={load.percent} /></div>
          <LoadMeter percent={load.percent} band={load.band} label="My workload" />
          <p className="xs muted">Largest factors: {load.topFactors.map((f) => `${f.label} (${f.points})`).join(' · ')}</p>
        </div>
      </Panel>
      <div className="grid-main-side">
        <div className="nurse-cards">
          {mine.map((p) => {
            const tasks = data.tasks.filter((t) => t.patientId === p.id && t.status !== 'done');
            const h = buildPatientHandover(p.id, data);
            return (
              <button key={p.id} className={`nurse-card ${selected === p.id ? 'selected' : ''}`} onClick={() => setSelected(p.id)} aria-pressed={selected === p.id}>
                <div className="row spread"><strong>{p.bed} · {p.label}</strong><AcuityTag acuity={p.acuity} /></div>
                <span className="small">{p.problem}</span>
                <div className="row wrap"><TrendTag trend={p.trend} />{h.missingCount > 0 && <Tag tone="amber">{h.missingCount} handover gap(s)</Tag>}</div>
                <span className="xs muted">{tasks.length} open task(s){tasks.some((t) => isOverdue(t, data.now)) ? ' · some overdue' : ''}</span>
              </button>
            );
          })}
          {mine.length === 0 && <p className="small muted">No patients assigned to you right now.</p>}
        </div>
        <PatientPanel patientId={selected} basePath="/nurse" />
      </div>
    </>
  );
}
