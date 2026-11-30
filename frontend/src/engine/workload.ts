// PROTOTYPE workload model — NOT clinically validated.
// Factor categories are inspired by published ICU workload instruments (e.g. the
// Nursing Activities Score, Miranda et al. 2003), but the point values below are
// our own hackathon assumptions, documented so they can be reviewed and changed.
import type { CareData, Nurse, Patient, Task } from '../domain/types';
import { minutesBetween } from './time';

export const CAPACITY_POINTS = 100;

export const WEIGHTS = {
  acuity: { 1: 6, 2: 12, 3: 20, 4: 30 } as Record<1 | 2 | 3 | 4, number>,
  monitoring: { q4h: 2, q2h: 4, q1h: 7, continuous: 10 },
  perIvLine: 1.5,
  vasoactive: 5,
  ventilated: 6,
  perMedDue: 0.6,
  highAlertMeds: 3,
  mobility: { independent: 0, assist: 2, full: 5 },
  behaviour: { calm: 0, confused: 3, agitated: 6 },
  isolation: 3,
  familyNeeds: 2,
  worsening: 5,
  perOpenTask: 1.5,
  timeCriticalTask: 1,
  overdueTask: 2,
  perInterruption: 1.5,
  maxInterruptionPoints: 6,
  respondingToRequest: 6,
  chargeCoordination: 10,
  noviceMultiplier: 1.15, // < 1 year experience
} as const;

export type LoadBand = 'normal' | 'moderate' | 'elevated' | 'high' | 'critical';

export const BAND_LABEL: Record<LoadBand, string> = {
  normal: 'Normal',
  moderate: 'Moderate',
  elevated: 'Elevated',
  high: 'High',
  critical: 'Unsafe',
};

export function bandFor(percent: number): LoadBand {
  if (percent <= 60) return 'normal';
  if (percent <= 85) return 'moderate';
  if (percent <= 100) return 'elevated';
  if (percent <= 115) return 'high';
  return 'critical';
}

export interface Contribution {
  key: string;
  label: string;
  points: number;
  patientId?: string;
}

export interface PatientWorkload {
  patientId: string;
  total: number;
  items: Contribution[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function isOpenTask(task: Task): boolean {
  return task.status !== 'done';
}

export function isOverdue(task: Task, now: string): boolean {
  return isOpenTask(task) && minutesBetween(task.dueAt, now) > 0;
}

/** Workload points that come from the patient's care needs (independent of who is assigned). */
export function patientCareLoad(p: Patient): PatientWorkload {
  const items: Contribution[] = [];
  const add = (key: string, label: string, points: number) => {
    if (points > 0) items.push({ key, label, points: round1(points), patientId: p.id });
  };
  add('acuity', `Acuity level ${p.acuity}`, WEIGHTS.acuity[p.acuity]);
  add('monitoring', `Monitoring ${p.monitoring}`, WEIGHTS.monitoring[p.monitoring]);
  add('iv', `${p.ivLines} IV line(s)`, p.ivLines * WEIGHTS.perIvLine);
  if (p.vasoactive) add('vasoactive', 'Vasoactive infusion', WEIGHTS.vasoactive);
  if (p.ventilated) add('ventilated', 'Mechanical ventilation', WEIGHTS.ventilated);
  add('meds', `${p.medsDueThisShift} medicines due`, p.medsDueThisShift * WEIGHTS.perMedDue);
  if (p.highAlertMeds) add('highAlert', 'High-alert medicines', WEIGHTS.highAlertMeds);
  add('mobility', `Mobility: ${p.mobility}`, WEIGHTS.mobility[p.mobility]);
  add('behaviour', `Behaviour: ${p.behaviour}`, WEIGHTS.behaviour[p.behaviour]);
  if (p.isolation) add('isolation', 'Isolation precautions', WEIGHTS.isolation);
  if (p.familyNeeds) add('family', 'Family communication needs', WEIGHTS.familyNeeds);
  if (p.trend === 'worsening') add('worsening', 'Condition worsening', WEIGHTS.worsening);
  return { patientId: p.id, total: round1(items.reduce((s, i) => s + i.points, 0)), items };
}

function taskLoad(tasks: Task[], now: string): Contribution[] {
  return tasks.filter(isOpenTask).map((task) => {
    let points = WEIGHTS.perOpenTask;
    if (task.timeCritical) points += WEIGHTS.timeCriticalTask;
    if (isOverdue(task, now)) points += WEIGHTS.overdueTask;
    return {
      key: 'task',
      label: `${isOverdue(task, now) ? 'Overdue task' : 'Open task'}: ${task.title}`,
      points: round1(points),
      patientId: task.patientId,
    };
  });
}

export type Confidence = 'high' | 'medium' | 'low';

export interface NurseWorkload {
  nurseId: string;
  patientIds: string[];
  points: number;
  percent: number;
  band: LoadBand;
  contributions: Contribution[];
  /** Top contributors grouped by factor for the "why" explanation. */
  topFactors: { label: string; points: number }[];
  confidence: Confidence;
  uncertaintyReasons: string[];
}

const MONITORING_MINUTES = { q4h: 240, q2h: 120, q1h: 60, continuous: 60 } as const;

/** Vitals older than 1.5x the monitoring interval make the estimate less certain. */
export function staleVitals(p: Patient, now: string): boolean {
  const last = p.vitals[p.vitals.length - 1];
  if (!last) return true;
  return minutesBetween(last.at, now) > MONITORING_MINUTES[p.monitoring] * 1.5;
}

export function nurseWorkload(nurse: Nurse, data: Pick<CareData, 'patients' | 'tasks' | 'requests' | 'now'>): NurseWorkload {
  const patients = data.patients.filter((p) => p.assignedNurseId === nurse.id && p.status === 'active');
  const contributions: Contribution[] = [];

  for (const p of patients) contributions.push(...patientCareLoad(p).items);
  contributions.push(...taskLoad(data.tasks.filter((t) => t.ownerId === nurse.id), data.now));

  const careSubtotal = contributions.reduce((s, c) => s + c.points, 0);
  if (nurse.experienceYears < 1) {
    contributions.push({
      key: 'novice',
      label: 'Less than 1 year ICU experience (x1.15)',
      points: round1(careSubtotal * (WEIGHTS.noviceMultiplier - 1)),
    });
  }
  const interruptionPts = Math.min(nurse.interruptionsLastHour * WEIGHTS.perInterruption, WEIGHTS.maxInterruptionPoints);
  if (interruptionPts > 0) {
    contributions.push({ key: 'interruptions', label: `${nurse.interruptionsLastHour} interruption(s) in last hour`, points: round1(interruptionPts) });
  }
  const responding = data.requests.filter((r) => r.responderId === nurse.id && r.status === 'assigned');
  if (responding.length) {
    contributions.push({ key: 'responding', label: `Responding to ${responding.length} help request(s)`, points: responding.length * WEIGHTS.respondingToRequest });
  }
  if (nurse.role === 'charge') {
    contributions.push({ key: 'charge', label: 'Charge-nurse coordination duties', points: WEIGHTS.chargeCoordination });
  }

  const points = round1(contributions.reduce((s, c) => s + c.points, 0));
  // An unavailable nurse cannot absorb work: show their assigned load against zero capacity.
  const percent = Math.round((points / CAPACITY_POINTS) * 100);

  const grouped = new Map<string, number>();
  for (const c of contributions) {
    const label = FACTOR_GROUP[c.key] ?? c.label;
    grouped.set(label, (grouped.get(label) ?? 0) + c.points);
  }
  const topFactors = [...grouped.entries()]
    .map(([label, pts]) => ({ label, points: round1(pts) }))
    .sort((a, b) => b.points - a.points)
    .slice(0, 4);

  const uncertaintyReasons: string[] = [];
  for (const p of patients) {
    if (staleVitals(p, data.now)) uncertaintyReasons.push(`${p.bed}: vitals not updated on schedule`);
  }
  if (nurse.status === 'unavailable') uncertaintyReasons.push('Nurse marked unavailable — patients need cover');
  const confidence: Confidence = uncertaintyReasons.length === 0 ? 'high' : uncertaintyReasons.length === 1 ? 'medium' : 'low';

  return { nurseId: nurse.id, patientIds: patients.map((p) => p.id), points, percent, band: bandFor(percent), contributions, topFactors, confidence, uncertaintyReasons };
}

const FACTOR_GROUP: Record<string, string> = {
  acuity: 'Patient acuity',
  monitoring: 'Monitoring frequency',
  iv: 'IV lines and infusions',
  vasoactive: 'IV lines and infusions',
  ventilated: 'Ventilation',
  meds: 'Medicines',
  highAlert: 'Medicines',
  mobility: 'Mobility and turning',
  behaviour: 'Confusion or agitation',
  isolation: 'Isolation',
  family: 'Family communication',
  worsening: 'Worsening condition',
  task: 'Open and overdue tasks',
  novice: 'Experience adjustment',
  interruptions: 'Interruptions',
  responding: 'Helping elsewhere',
  charge: 'Charge duties',
};

export function wardWorkload(data: Pick<CareData, 'patients' | 'tasks' | 'requests' | 'now' | 'nurses'>): NurseWorkload[] {
  return data.nurses.map((n) => nurseWorkload(n, data));
}

export interface FactorDelta {
  label: string;
  delta: number;
}

/** Explains why a nurse's score changed between two calculations. */
export function explainChange(before: NurseWorkload, after: NurseWorkload): FactorDelta[] {
  const sum = (w: NurseWorkload) => {
    const m = new Map<string, number>();
    for (const c of w.contributions) {
      const label = FACTOR_GROUP[c.key] ?? c.label;
      m.set(label, (m.get(label) ?? 0) + c.points);
    }
    return m;
  };
  const a = sum(before);
  const b = sum(after);
  const labels = new Set([...a.keys(), ...b.keys()]);
  return [...labels]
    .map((label) => ({ label, delta: round1((b.get(label) ?? 0) - (a.get(label) ?? 0)) }))
    .filter((d) => Math.abs(d.delta) >= 0.5)
    .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
}

export function imbalance(loads: NurseWorkload[], nurses: Nurse[]): number {
  const active = loads.filter((l) => nurses.find((n) => n.id === l.nurseId)?.status !== 'unavailable');
  if (active.length < 2) return 0;
  const values = active.map((l) => l.percent);
  return Math.max(...values) - Math.min(...values);
}
