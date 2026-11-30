import { Link } from 'react-router-dom';
import { MousePointerClick } from 'lucide-react';
import { useCareNow } from '../../store/useCareNow';
import { AcuityTag, NurseChip, TaskStatusTag, TrendTag, useStaffLookup } from '../../components/clinical';
import { EmptyState, Panel, Tag } from '../../components/ui';
import { patientCareLoad } from '../../engine/workload';
import { fmtTime } from '../../engine/time';

export default function PatientPanel({ patientId, basePath = '/supervisor' }: { patientId: string | null; basePath?: string }) {
  const data = useCareNow((s) => s.data);
  const staff = useStaffLookup();
  const p = data.patients.find((x) => x.id === patientId);
  if (!p) {
    return (
      <Panel title="Patient details">
        <EmptyState icon={<MousePointerClick size={28} />} title="Select a bed">Click a bed in the ward view to see the patient, their nurse and open tasks.</EmptyState>
      </Panel>
    );
  }
  const care = patientCareLoad(p);
  const tasks = data.tasks.filter((t) => t.patientId === p.id && t.status !== 'done');
  const last = p.vitals[p.vitals.length - 1];
  const requests = data.requests.filter((r) => r.patientId === p.id && r.status !== 'resolved');
  return (
    <Panel title={<div><h2>{p.bed} · {p.label}</h2><p className="xs muted">{p.ageBand} · {p.sex} · synthetic record</p></div>}>
      <div className="stack">
        <div className="row wrap"><AcuityTag acuity={p.acuity} /><TrendTag trend={p.trend} />{p.isolation && <Tag tone="grey">Isolation</Tag>}{p.allergies === null && <Tag tone="uncertain">Allergies not recorded</Tag>}</div>
        <p className="small">{p.problem}</p>
        <dl className="kv">
          <dt>Nurse</dt><dd><NurseChip nurse={staff(p.assignedNurseId)} small /></dd>
          <dt>Monitoring</dt><dd>{p.monitoring}{p.ventilated ? ' · ventilated' : ''}{p.vasoactive ? ' · vasoactive infusion' : ''}</dd>
          <dt>Care load</dt><dd className="num">{care.total} points <span className="muted xs">(prototype score)</span></dd>
          {last && <><dt>Last vitals</dt><dd className="num">{fmtTime(last.at)} · HR {last.hr} · BP {last.sbp} · SpO₂ {last.spo2}%</dd></>}
        </dl>
        {requests.length > 0 && <Tag tone="red">{requests.length} open help request(s)</Tag>}
        <div className="divider" />
        <h3 className="small">Open tasks ({tasks.length})</h3>
        {tasks.length === 0 ? <p className="small muted">No open tasks.</p> : (
          <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0, gap: 8 }}>
            {tasks.map((t) => (
              <li key={t.id} className="row spread small" style={{ alignItems: 'flex-start' }}>
                <span className="grow">{t.title}<br /><span className="xs muted">Due {fmtTime(t.dueAt)} · {staff(t.ownerId)?.name ?? 'unassigned'}</span></span>
                <TaskStatusTag task={t} now={data.now} />
              </li>
            ))}
          </ul>
        )}
        <div className="row wrap">
          <Link className="btn btn-secondary btn-sm" to={`${basePath}/handover?patient=${p.id}`}>Open handover</Link>
          {basePath === '/supervisor' && <Link className="btn btn-ghost btn-sm" to={`/supervisor/assign?patient=${p.id}`}>Change assignment</Link>}
        </div>
      </div>
    </Panel>
  );
}
