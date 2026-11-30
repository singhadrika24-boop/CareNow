// Event-driven shift simulation on SYNTHETIC data. Deterministic and repeatable.
import type { CareData } from '../domain/types';
import { incomingAdmission, seedData, SHIFT_DATE } from '../data/seed';
import { audit, createRequest, interruptTask, setNurseStatus, snapshot, startTransition } from './actions';

export interface SimEvent {
  id: string;
  at: string;
  title: string;
  narrative: string;
  /** Where the presenter should look to see the effect. */
  watch: { label: string; path: string };
  apply: (data: CareData) => CareData;
}

export interface Scenario {
  id: string;
  name: string;
  summary: string;
  initial: () => CareData;
  events: SimEvent[];
}

const t = (hhmm: string) => `${SHIFT_DATE}T${hhmm}:00`;

const patchPatient = (data: CareData, id: string, patch: Partial<CareData['patients'][number]>): CareData => ({
  ...data,
  patients: data.patients.map((p) => (p.id === id ? { ...p, ...patch } : p)),
});

const nurseFor = (data: CareData, patientId: string) => {
  const id = data.patients.find((p) => p.id === patientId)?.assignedNurseId;
  return data.nurses.find((n) => n.id === id) ?? data.nurses[0];
};

const standardEvents: SimEvent[] = [
  {
    id: 'ev1', at: t('16:40'), title: 'Bed 4 needs closer monitoring',
    narrative: 'Patient D’s oxygen saturation keeps dropping on NIV. The doctor asks for continuous monitoring. Ravi’s workload rises.',
    watch: { label: 'Workload', path: '/supervisor/workload' },
    apply: (d) => {
      let n = patchPatient(d, 'P4', { monitoring: 'continuous', trend: 'worsening', acuity: 3,
        vitals: [...(d.patients.find((p) => p.id === 'P4')?.vitals ?? []), { at: t('16:40'), hr: 108, sbp: 142, spo2: 86, rr: 28, temp: 37.5 }] });
      n = { ...n, escalations: [...n.escalations, { id: 'E4', patientId: 'P4', to: 'Duty doctor', reason: 'SpO₂ 86% on NIV', at: t('16:40'), status: 'awaiting' }] };
      return audit(n, 'Simulation', 'Monitoring increased', 'Bed 4 moved to continuous monitoring; acuity 2 → 3', 'P4');
    },
  },
  {
    id: 'ev2', at: t('16:48'), title: 'Bed 6 needs urgent help',
    narrative: 'Patient F slips while being repositioned. Meena asks for urgent help. Her routine turn request is still waiting.',
    watch: { label: 'Help requests', path: '/supervisor/requests' },
    apply: (d) => {
      const requester = nurseFor(d, 'P6');
      return createRequest(d, { patientId: 'P6', requestedBy: requester.id, type: 'urgent', description: 'Patient slipped down the bed — need second nurse now' }, requester.name);
    },
  },
  {
    id: 'ev3', at: t('16:52'), title: 'Two nurses interrupted at once',
    narrative: 'Asha is interrupted mid-way through noradrenaline titration by a phone call from the lab. At the same moment Bed 1’s ventilator alarms and Sunita is pulled from the heparin check.',
    watch: { label: 'Tasks', path: '/supervisor/tasks' },
    apply: (d) => {
      let n = interruptTask(d, 'T1', 'Lab phone call', 'Dose drawn up, not yet changed on pump', 'Asha Verma');
      n = interruptTask(n, 'T12', 'Ventilator alarm at Bed 1', 'Rate read, not yet documented', 'Sunita Rao');
      n = createRequest(n, { patientId: 'P1', requestedBy: 'N1', type: 'emergency', description: 'Ventilator high-pressure alarm — need help at bedside', requiredSkill: 'ventilator' }, 'Asha Verma');
      return n;
    },
  },
  {
    id: 'ev4', at: t('17:10'), title: 'New admission arrives',
    narrative: 'Patient I arrives from the emergency department to isolation Bed 9 with no nurse assigned. CareNow shows who can take him safely.',
    watch: { label: 'Assignments', path: '/supervisor/assign' },
    apply: (d) => audit({ ...d, patients: [...d.patients.filter((p) => p.id !== 'P9'), incomingAdmission()],
      tasks: [...d.tasks, { id: 'T13', patientId: 'P9', title: 'Admission assessment and allergy check', kind: 'documentation', dueAt: t('17:40'), ownerId: null, status: 'pending', why: 'New admission — family not yet present to confirm allergies.', timeCritical: true, createdAt: t('17:10') }] },
      'Simulation', 'New admission', 'Patient I admitted to isolation Bed 9 — unassigned', 'P9'),
  },
  {
    id: 'ev5', at: t('17:25'), title: 'Nurse becomes unavailable',
    narrative: 'Ravi has to escort a patient to CT for 45 minutes. His patients — including the now-unstable Bed 4 — need cover.',
    watch: { label: 'Assignments', path: '/supervisor/assign' },
    apply: (d) => {
      const n = setNurseStatus(d, 'N2', 'unavailable', 'Escorting patient to CT (about 45 min)', 'Simulation');
      return { ...n, nurses: n.nurses.map((nu) => (nu.id === 'N2' ? { ...nu, location: 'station' } : nu)) };
    },
  },
  {
    id: 'ev6', at: t('17:40'), title: 'Lab result needs follow-up',
    narrative: 'The potassium result for Bed 2 comes back flagged abnormal by the lab. The follow-up task from the night shift is now overdue.',
    watch: { label: 'Handover', path: '/supervisor/handover' },
    apply: (d) => {
      const n: CareData = { ...d, labs: d.labs.map((l) => (l.id === 'L1' ? { ...l, status: 'resulted', value: '6.1 mmol/L', labFlag: 'abnormal', resultedAt: t('17:40'), acknowledged: false } : l)) };
      return audit(n, 'Lab system', 'Result received', 'Potassium 6.1 mmol/L (flagged abnormal by lab) for Bed 2', 'P2');
    },
  },
  {
    id: 'ev7', at: t('18:30'), title: 'Shift handover begins',
    narrative: 'The night shift arrives. Every open task, pending result and unanswered escalation is listed for acknowledgement before ownership transfers.',
    watch: { label: 'Shift transition', path: '/supervisor/transition' },
    apply: (d) => startTransition(d, 'Simulation'),
  },
];

const shortStaffed = (): CareData => {
  const d = seedData();
  const sick = 'N3';
  const n: CareData = {
    ...d,
    nurses: d.nurses.filter((x) => x.id !== sick),
    patients: d.patients.map((p) => (p.assignedNurseId === sick ? { ...p, assignedNurseId: p.id === 'P5' ? 'N2' : 'N4' } : p)),
    tasks: d.tasks.map((task) => (task.ownerId === sick ? { ...task, ownerId: task.patientId === 'P5' ? 'N2' : 'N4' } : task)),
    requests: d.requests.map((r) => (r.requestedBy === sick ? { ...r, requestedBy: 'N4' } : r)),
    transition: { ...d.transition, mapping: { N1: 'N5', N2: 'N6', N4: 'N8' } },
  };
  return audit(n, 'System', 'Short staffing', 'Meena Das called in sick; her patients were split between Ravi and Sunita.');
};

const surgeEvents: SimEvent[] = [
  standardEvents[0],
  {
    id: 'sv2', at: t('16:45'), title: 'A second patient deteriorates at the same time',
    narrative: 'While Bed 4 worsens, Bed 8 reports new chest pain. Two unstable patients in one window — the situation staffing models assume is rare.',
    watch: { label: 'Help requests', path: '/supervisor/requests' },
    apply: (d) => {
      let n = patchPatient(d, 'P8', { trend: 'worsening', acuity: 4 });
      n = { ...n, notes: [...n.notes, { id: 'NT9', patientId: 'P8', authorId: 'N4', at: t('16:45'), kind: 'clinical', text: 'New chest pain 6/10 at 16:45. ECG done, shown to duty doctor.' }] };
      n = createRequest(n, { patientId: 'P8', requestedBy: 'N4', type: 'emergency', description: 'New chest pain — need second nurse for ECG and IV access' }, 'Sunita Rao');
      return audit(n, 'Simulation', 'Deterioration', 'Bed 8 acuity 3 → 4', 'P8');
    },
  },
  ...standardEvents.slice(1),
];

export const SCENARIOS: Scenario[] = [
  { id: 'standard', name: 'Standard day shift', summary: '8 patients, 4 nurses with equal patient counts but uneven workload.', initial: seedData, events: standardEvents },
  { id: 'short', name: 'Short-staffed shift', summary: 'One nurse calls in sick: 3 nurses cover 8 patients.', initial: shortStaffed, events: standardEvents.filter((e) => e.id !== 'ev5') },
  { id: 'surge', name: 'Correlated surge', summary: 'Two patients deteriorate in the same 10 minutes.', initial: seedData, events: surgeEvents },
];

export function scenarioById(id: string): Scenario {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}

export function initialiseScenario(s: Scenario): CareData {
  return snapshot(s.initial(), 'Start');
}

export function runEvent(data: CareData, ev: SimEvent): CareData {
  const moved = { ...data, now: ev.at > data.now ? ev.at : data.now };
  return snapshot(ev.apply(moved), ev.title);
}
