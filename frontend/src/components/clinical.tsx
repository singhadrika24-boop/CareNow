import { useMemo } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import type { Acuity, CareData, Nurse, RequestType, Task, Trend } from '../domain/types';
import { Tag, type Tone } from './ui';
import { isOverdue, wardWorkload, type NurseWorkload } from '../engine/workload';
import { REQUEST_RULES } from '../engine/priority';
import { useCareNow, allStaff } from '../store/useCareNow';
import { fmtDuration, minutesBetween } from '../engine/time';

const ACUITY_TONE: Record<Acuity, Tone> = { 1: 'green', 2: 'blue', 3: 'amber', 4: 'red' };
const ACUITY_TEXT: Record<Acuity, string> = { 1: 'Stable', 2: 'Moderate', 3: 'High', 4: 'Critical' };

export function AcuityTag({ acuity }: { acuity: Acuity }) {
  return <Tag tone={ACUITY_TONE[acuity]}>A{acuity} · {ACUITY_TEXT[acuity]}</Tag>;
}

export function TrendTag({ trend }: { trend: Trend }) {
  const icon = trend === 'worsening' ? <ArrowUpRight size={14} /> : trend === 'improving' ? <ArrowDownRight size={14} /> : <ArrowRight size={14} />;
  const tone: Tone = trend === 'worsening' ? 'orange' : trend === 'improving' ? 'green' : 'grey';
  return (
    <span className={`tag tone-${tone}`}>
      {icon}
      {trend === 'worsening' ? 'Worsening' : trend === 'improving' ? 'Improving' : 'Stable trend'}
    </span>
  );
}

const REQ_TONE: Record<RequestType, Tone> = { emergency: 'red', urgent: 'orange', 'time-critical': 'amber', routine: 'blue' };
export function RequestTypeTag({ type }: { type: RequestType }) {
  return <Tag tone={REQ_TONE[type]}>{REQUEST_RULES[type].label}</Tag>;
}

export function TaskStatusTag({ task, now }: { task: Task; now: string }) {
  if (task.status === 'done') return <Tag tone="green">Done</Tag>;
  if (task.status === 'interrupted') return <Tag tone="orange">Interrupted</Tag>;
  if (isOverdue(task, now)) return <Tag tone="red">Overdue {fmtDuration(minutesBetween(task.dueAt, now))}</Tag>;
  if (task.status === 'in-progress') return <Tag tone="blue">In progress</Tag>;
  return <Tag tone="amber">Pending</Tag>;
}

export function NurseChip({ nurse, small }: { nurse: Nurse | undefined; small?: boolean }) {
  if (!nurse) return <span className="muted small">Unassigned</span>;
  return (
    <span className="nurse-chip" title={`${nurse.name} · ${nurse.experienceYears} y experience`}>
      <span className={`avatar ${small ? 'avatar-sm' : ''} ${nurse.status === 'unavailable' ? 'avatar-off' : ''}`} aria-hidden>
        {nurse.initials}
      </span>
      <span>{nurse.name}</span>
    </span>
  );
}

export function useWorkloads(): NurseWorkload[] {
  const data = useCareNow((s) => s.data);
  return useMemo(() => wardWorkload(data), [data]);
}

export function useStaffLookup() {
  const data = useCareNow((s) => s.data);
  return useMemo(() => {
    const m = new Map(allStaff(data).map((n) => [n.id, n]));
    return (id: string | null | undefined) => (id ? m.get(id) : undefined);
  }, [data]);
}

export function patientById(data: CareData, id: string) {
  return data.patients.find((p) => p.id === id);
}

export const STATUS_LABEL: Record<Nurse['status'], { text: string; tone: Tone }> = {
  available: { text: 'Available', tone: 'green' },
  busy: { text: 'Busy', tone: 'amber' },
  unavailable: { text: 'Unavailable', tone: 'grey' },
};
