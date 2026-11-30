// Assignment suggestions: safety constraints are checked FIRST, balance second.
// Suggestions are never applied automatically — a supervisor must approve.
import type { CareData, Nurse, Patient, Skill } from '../domain/types';
import { nurseWorkload, patientCareLoad, wardWorkload, type NurseWorkload } from './workload';
import { minutesBetween } from './time';

export const SKILL_LABEL: Record<Skill, string> = {
  ventilator: 'Ventilator care',
  vasoactive: 'Vasoactive infusions',
  paediatric: 'Paediatric',
  dialysis: 'Renal / dialysis',
  senior: 'Senior ICU nurse',
};

export const MAX_SAFE_PERCENT = 110;

export interface Violation {
  rule: string;
  hard: boolean;
}

/** Returns every rule a proposed patient → nurse assignment would break. */
export function checkAssignment(patient: Patient, nurse: Nurse, data: CareData): Violation[] {
  const v: Violation[] = [];
  if (nurse.status === 'unavailable') v.push({ rule: `${nurse.name} is unavailable`, hard: true });
  const missing = patient.requiredSkills.filter((s) => !nurse.skills.includes(s));
  if (missing.length) v.push({ rule: `Missing competency: ${missing.map((s) => SKILL_LABEL[s]).join(', ')}`, hard: true });
  if (patient.acuity === 4 && nurse.experienceYears < 1) v.push({ rule: 'Acuity 4 patient cannot go to a nurse with under 1 year ICU experience', hard: true });
  const criticalCount = data.patients.filter((p) => p.assignedNurseId === nurse.id && p.acuity === 4 && p.id !== patient.id).length;
  if (patient.acuity === 4 && criticalCount >= 1) v.push({ rule: 'Nurse already has an acuity 4 patient', hard: true });

  const projected = projectedPercent(patient, nurse, data);
  if (projected > MAX_SAFE_PERCENT) v.push({ rule: `Would raise ${nurse.name} to ${projected}% (limit ${MAX_SAFE_PERCENT}%)`, hard: true });
  return v;
}

function withAssignment(data: CareData, patientId: string, nurseId: string): CareData {
  return {
    ...data,
    patients: data.patients.map((p) => (p.id === patientId ? { ...p, assignedNurseId: nurseId } : p)),
    tasks: data.tasks.map((t) => (t.patientId === patientId && t.status !== 'done' ? { ...t, ownerId: nurseId } : t)),
  };
}

export function projectedPercent(patient: Patient, nurse: Nurse, data: CareData): number {
  if (patient.assignedNurseId === nurse.id) return nurseWorkload(nurse, data).percent;
  return nurseWorkload(nurse, withAssignment(data, patient.id, nurse.id)).percent;
}

export interface AssignmentStep {
  patientId: string;
  fromNurseId: string | null;
  toNurseId: string;
}

export interface Suggestion {
  id: string;
  kind: 'move' | 'assign-new' | 'make-room';
  /** Steps are applied in order; for single moves there is one step. */
  steps: AssignmentStep[];
  patientId: string;
  fromNurseId: string | null;
  toNurseId: string;
  before: Record<string, number>;
  after: Record<string, number>;
  reasons: string[];
  tradeOffs: string[];
  score: number;
}

const spread = (loads: NurseWorkload[], nurses: Nurse[]) => {
  const act = loads.filter((l) => nurses.find((n) => n.id === l.nurseId)?.status !== 'unavailable').map((l) => l.percent);
  return act.length ? Math.max(...act) - Math.min(...act) : 0;
};
const peak = (loads: NurseWorkload[]) => Math.max(0, ...loads.map((l) => l.percent));
const asMap = (loads: NurseWorkload[]) => Object.fromEntries(loads.map((l) => [l.nurseId, l.percent]));

/**
 * Proposes single-patient moves (and placement of unassigned patients) that
 * pass every hard safety rule and reduce the peak load. Moving a patient costs
 * continuity, so long-standing assignments carry a penalty.
 */
export function suggestRebalance(data: CareData, limit = 3): Suggestion[] {
  const loads = wardWorkload(data);
  const baseSpread = spread(loads, data.nurses);
  const basePeak = peak(loads);
  const out: Suggestion[] = [];

  for (const patient of data.patients.filter((p) => p.status === 'active')) {
    for (const nurse of data.nurses) {
      if (patient.assignedNurseId === nurse.id) continue;
      const fromUnavailable = data.nurses.find((n) => n.id === patient.assignedNurseId)?.status === 'unavailable';
      if (checkAssignment(patient, nurse, data).some((v) => v.hard)) continue;

      const next = withAssignment(data, patient.id, nurse.id);
      const after = wardWorkload(next);
      const newPeak = peak(after);
      const newSpread = spread(after, next.nurses);
      const unassigned = patient.assignedNurseId === null;

      const gain = (basePeak - newPeak) * 1.0 + (baseSpread - newSpread) * 0.5;
      const continuityHours = patient.assignedSince ? minutesBetween(patient.assignedSince, data.now) / 60 : 0;
      const continuityPenalty = unassigned || fromUnavailable ? 0 : Math.min(continuityHours, 8) * 1.2 + (patient.acuity >= 3 ? 4 : 0);
      const score = (unassigned ? 100 : 0) + (fromUnavailable ? 60 : 0) + gain - continuityPenalty;
      if (!unassigned && !fromUnavailable && gain <= 2) continue;

      const reasons: string[] = [];
      const tradeOffs: string[] = [];
      const careLoad = patientCareLoad(patient).total;
      if (unassigned) reasons.push(`${patient.bed} has no assigned nurse`);
      if (fromUnavailable) reasons.push(`Current nurse is unavailable — ${patient.bed} needs cover`);
      if (newPeak < basePeak) reasons.push(`Highest workload drops from ${basePeak}% to ${newPeak}%`);
      if (newSpread < baseSpread) reasons.push(`Gap between busiest and least busy nurse narrows from ${baseSpread} to ${newSpread} points`);
      reasons.push(`${nurse.name} passes all safety rules (${patient.requiredSkills.length ? 'has required competency' : 'no special competency needed'})`);
      if (!unassigned && !fromUnavailable) tradeOffs.push(`Breaks ${Math.round(continuityHours)} h of continuity with current nurse — a bedside handover is needed`);
      if (patient.acuity >= 3) tradeOffs.push(`Acuity ${patient.acuity} patient (${careLoad} care points) — confirm the receiving nurse agrees`);

      out.push({
        id: `${patient.id}->${nurse.id}`,
        kind: unassigned ? 'assign-new' : 'move',
        steps: [{ patientId: patient.id, fromNurseId: patient.assignedNurseId, toNurseId: nurse.id }],
        patientId: patient.id,
        fromNurseId: patient.assignedNurseId,
        toNurseId: nurse.id,
        before: asMap(loads),
        after: asMap(after),
        reasons,
        tradeOffs,
        score,
      });
    }
  }

  // Patients who need a nurse but have no direct safe option: try to make room first.
  for (const patient of needsCover(data)) {
    if (out.some((s) => s.patientId === patient.id)) continue;
    const chain = makeRoom(patient, data, loads);
    if (chain) out.push(chain);
  }

  // Keep the best option per patient, then the best overall.
  const bestPerPatient = new Map<string, Suggestion>();
  for (const s of out.sort((a, b) => b.score - a.score)) {
    if (!bestPerPatient.has(s.patientId)) bestPerPatient.set(s.patientId, s);
  }
  return [...bestPerPatient.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Active patients with no nurse, or whose nurse is unavailable. */
export function needsCover(data: CareData): Patient[] {
  return data.patients.filter((p) => {
    if (p.status !== 'active') return false;
    if (!p.assignedNurseId) return true;
    return data.nurses.find((n) => n.id === p.assignedNurseId)?.status === 'unavailable';
  });
}

/**
 * Two-step option: move a lower-acuity patient from nurse X to nurse Y, then give
 * the uncovered patient to X. Both steps must pass every hard rule.
 */
function makeRoom(patient: Patient, data: CareData, loads: NurseWorkload[]): Suggestion | null {
  let best: Suggestion | null = null;
  for (const x of data.nurses) {
    if (x.id === patient.assignedNurseId || x.status === 'unavailable') continue;
    if (patient.requiredSkills.some((s) => !x.skills.includes(s))) continue;
    const movable = data.patients.filter((q) => q.assignedNurseId === x.id && q.acuity < patient.acuity && q.id !== patient.id);
    for (const q of movable) {
      for (const y of data.nurses) {
        if (y.id === x.id || checkAssignment(q, y, data).some((v) => v.hard)) continue;
        const step1 = withAssignment(data, q.id, y.id);
        if (checkAssignment(patient, x, step1).some((v) => v.hard)) continue;
        const step2 = withAssignment(step1, patient.id, x.id);
        const after = wardWorkload(step2);
        const score = 100 + 80 - peak(after) * 0.5 - (q.acuity >= 3 ? 10 : 0); // uncovered patients rank first
        if (best && best.score >= score) continue;
        best = {
          id: `${patient.id}->${x.id}via${q.id}->${y.id}`,
          kind: 'make-room',
          steps: [
            { patientId: q.id, fromNurseId: x.id, toNurseId: y.id },
            { patientId: patient.id, fromNurseId: patient.assignedNurseId, toNurseId: x.id },
          ],
          patientId: patient.id,
          fromNurseId: patient.assignedNurseId,
          toNurseId: x.id,
          before: asMap(loads),
          after: asMap(after),
          reasons: [
            `No nurse can take ${patient.bed} directly without passing ${MAX_SAFE_PERCENT}%`,
            `Moving ${q.bed} (acuity ${q.acuity}) to ${y.name} frees room for ${x.name}`,
            `Both steps pass all safety rules; highest workload after: ${peak(after)}%`,
          ],
          tradeOffs: [`${q.bed} changes nurse mid-shift — bedside handover needed`, 'Two changes to approve instead of one'],
          score,
        };
      }
    }
  }
  return best;
}

export function applyAssignment(data: CareData, patientId: string, nurseId: string): CareData {
  const next = withAssignment(data, patientId, nurseId);
  return {
    ...next,
    patients: next.patients.map((p) => (p.id === patientId ? { ...p, assignedSince: data.now } : p)),
  };
}
