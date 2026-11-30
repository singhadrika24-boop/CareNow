import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCareNow } from '../../store/useCareNow';
import { BandTag, LoadMeter, PageHeader, Panel, Tag } from '../../components/ui';
import { NurseChip, STATUS_LABEL, useWorkloads } from '../../components/clinical';
import { buildWardBriefing } from '../../engine/handover';
import { fmtDuration, minutesBetween } from '../../engine/time';
import { needsCover } from '../../engine/assignment';
import WardView from '../ward/WardView';
import PatientPanel from './PatientPanel';
import { KeyRound } from 'lucide-react';
import { DEMO_DAILY_CODE } from '../../services/auth';

export default function CommandCenter() {
  const data = useCareNow((s) => s.data);
  const loads = useWorkloads();
  const brief = useMemo(() => buildWardBriefing(data), [data]);
  const uncovered = useMemo(() => needsCover(data), [data]);
  const [selected, setSelected] = useState<string | null>('P1');
  const overloaded = loads.filter((l) => l.band === 'high' || l.band === 'critical');
  const toHandover = minutesBetween(data.now, data.shiftEndsAt);

  const stats = [
    { label: 'Patients', value: brief.patients, note: `${brief.criticalPatients.length} critical or worsening`, to: '/supervisor/workload' },
    { label: 'Nurses over safe load', value: overloaded.length, note: overloaded.map((o) => data.nurses.find((n) => n.id === o.nurseId)?.initials).join(', ') || 'None', to: '/supervisor/workload', alert: overloaded.length > 0 },
    { label: 'Open help requests', value: brief.unresolvedRequests, note: 'Ranked by urgency + waiting time', to: '/supervisor/requests', alert: data.requests.some((r) => r.status === 'open' && r.type === 'emergency') },
    { label: 'Overdue tasks', value: brief.overdueTasks, note: `${brief.openTasks} open · ${brief.carriedTasks} from last shift`, to: '/supervisor/tasks', warn: brief.overdueTasks > 0 },
    { label: 'Awaiting reply', value: brief.awaitingEscalations, note: 'Escalations without response', to: '/supervisor/handover', warn: brief.awaitingEscalations > 0 },
    { label: 'Handover', value: data.transition.status === 'complete' ? 'Done' : toHandover > 0 ? fmtDuration(toHandover) : 'Now', note: `${brief.missingItems} missing item(s) flagged`, to: '/supervisor/transition' },
  ];

  return (
    <>
      <PageHeader title="ICU command center" subtitle="Live picture of patients, staff, help requests and handover readiness. Synthetic data." actions={<div className="access-code-card" title="Share with your nurses. Resets daily."><KeyRound size={16} /><div><div className="xs muted">Today’s Nurse Access Code</div><strong>{DEMO_DAILY_CODE}</strong></div></div>} />
      <div className="stat-row">
        {stats.map((s) => (
          <Link key={s.label} to={s.to} className={`stat ${s.alert ? 'alert' : ''} ${s.warn ? 'warn' : ''}`}>
            <div className="stat-label">{s.label}</div>
            <div className="stat-value">{s.value}</div>
            <div className="stat-note">{s.note}</div>
          </Link>
        ))}
      </div>
      {uncovered.length > 0 && (
        <div className="notice tone-red" role="alert">
          <strong>{uncovered.map((p) => p.bed).join(', ')} {uncovered.length === 1 ? 'has' : 'have'} no available nurse.</strong>
          <Link to="/supervisor/assign" className="btn btn-danger btn-sm" style={{ marginLeft: 'auto' }}>Review cover options</Link>
        </div>
      )}
      <div className="grid-main-side">
        <Panel title="Ward view">
          <WardView selectedPatientId={selected} onSelectPatient={setSelected} />
        </Panel>
        <div className="stack" style={{ gap: 20 }}>
          <PatientPanel patientId={selected} />
          <Panel title="Staff on shift" actions={<Link to="/supervisor/workload" className="btn btn-ghost btn-sm">Why these scores?</Link>}>
            <div className="stack">
              {loads.map((l) => {
                const n = data.nurses.find((x) => x.id === l.nurseId)!;
                return (
                  <div key={l.nurseId} className="stack" style={{ gap: 6 }}>
                    <div className="row spread">
                      <NurseChip nurse={n} small />
                      <BandTag band={l.band} percent={l.percent} />
                    </div>
                    <LoadMeter percent={l.percent} band={l.band} label={`${n.name} workload`} />
                    <div className="row spread xs muted">
                      <span>{l.patientIds.length} patients · {n.experienceYears < 1 ? '<1 y' : `${n.experienceYears} y`} exp.</span>
                      <Tag tone={STATUS_LABEL[n.status].tone}>{STATUS_LABEL[n.status].text}</Tag>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
