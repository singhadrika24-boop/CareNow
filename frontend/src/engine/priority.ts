// Help-request prioritisation using configurable, transparent rules.
// Urgency category is chosen by the requesting nurse; CareNow does not judge clinical urgency.
import type { HelpRequest, CareData, RequestType } from '../domain/types';
import { distanceMetres } from '../data/layout';
import { minutesBetween } from './time';
import { nurseWorkload } from './workload';
import { SKILL_LABEL } from './assignment';

export const REQUEST_RULES: Record<RequestType, { label: string; base: number; description: string }> = {
  emergency: { label: 'Emergency', base: 100, description: 'Immediate threat (e.g. cardiac arrest call, airway problem)' },
  urgent: { label: 'Urgent', base: 70, description: 'Needs a second nurse within minutes (e.g. deterioration, fall)' },
  'time-critical': { label: 'Time-critical task', base: 40, description: 'A task that must happen at a set time (e.g. double-check of high-alert medicine)' },
  routine: { label: 'Routine', base: 10, description: 'Planned help (e.g. 2-person turn, transfer to chair)' },
};

/** Waiting time raises priority so routine requests are not forgotten indefinitely. */
export const AGING_POINTS_PER_MIN = 1;
export const MAX_AGING_POINTS = 30;
export const ACUITY_POINTS = 4;

export interface RankedRequest {
  request: HelpRequest;
  score: number;
  waitingMinutes: number;
  reasons: string[];
}

export function rankRequests(data: CareData): RankedRequest[] {
  return data.requests
    .filter((r) => r.status !== 'resolved')
    .map((request) => {
      const rule = REQUEST_RULES[request.type];
      const waitingMinutes = Math.max(0, minutesBetween(request.createdAt, data.now));
      const aging = Math.min(waitingMinutes * AGING_POINTS_PER_MIN, MAX_AGING_POINTS);
      const patient = data.patients.find((p) => p.id === request.patientId);
      const acuityPts = (patient?.acuity ?? 1) * ACUITY_POINTS;
      const reasons = [
        `${rule.label} category (+${rule.base})`,
        `Waiting ${waitingMinutes} min (+${aging})`,
        `Patient acuity ${patient?.acuity ?? '?'} (+${acuityPts})`,
      ];
      return { request, score: rule.base + aging + acuityPts, waitingMinutes, reasons };
    })
    .sort((a, b) => {
      if (a.request.status !== b.request.status) return a.request.status === 'open' ? -1 : 1;
      return b.score - a.score;
    });
}

export interface ResponderOption {
  nurseId: string;
  eligible: boolean;
  blockers: string[];
  loadPercent: number;
  distance: number;
  /** What happens to this nurse's own patients if they leave. */
  impact: string[];
  score: number;
}

export function rankResponders(request: HelpRequest, data: CareData): ResponderOption[] {
  const patient = data.patients.find((p) => p.id === request.patientId);
  return data.nurses
    .filter((n) => n.id !== request.requestedBy)
    .map((nurse) => {
      const blockers: string[] = [];
      if (nurse.status === 'unavailable') blockers.push('Unavailable');
      if (request.requiredSkill && !nurse.skills.includes(request.requiredSkill)) blockers.push(`No ${SKILL_LABEL[request.requiredSkill]} competency`);
      const alreadyResponding = data.requests.some((r) => r.responderId === nurse.id && r.status === 'assigned' && r.id !== request.id);
      if (alreadyResponding) blockers.push('Already responding to another request');

      const load = nurseWorkload(nurse, data);
      const distance = patient ? distanceMetres(nurse.location, patient.bed) : 0;
      const own = data.patients.filter((p) => p.assignedNurseId === nurse.id);
      const impact: string[] = [];
      const critical = own.filter((p) => p.acuity >= 3);
      if (critical.length) impact.push(`Leaves ${critical.map((p) => `${p.bed} (acuity ${p.acuity})`).join(', ')} without their nurse`);
      const dueSoon = data.tasks.filter((t) => t.ownerId === nurse.id && t.status !== 'done' && t.timeCritical && minutesBetween(data.now, t.dueAt) <= 30);
      if (dueSoon.length) impact.push(`${dueSoon.length} time-critical task(s) due within 30 min will be delayed`);
      if (!impact.length) impact.push('Own patients are lower acuity; short absence is lower risk');

      const score = 100 - load.percent * 0.5 - distance * 1.5 - critical.length * 12 - dueSoon.length * 8 + (nurse.status === 'available' ? 10 : 0);
      return { nurseId: nurse.id, eligible: blockers.length === 0, blockers, loadPercent: load.percent, distance, impact, score: Math.round(score) };
    })
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score);
}
