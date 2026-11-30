import { seedData } from '../../data/seed';
import { nurseWorkload, wardWorkload, bandFor, explainChange, patientCareLoad } from '../workload';
import { checkAssignment, suggestRebalance } from '../assignment';
import { rankRequests, rankResponders } from '../priority';
import { buildPatientHandover, buildWardBriefing, isVague } from '../handover';
import {
  acknowledgeAll, completeTask, completeTransition, createRequest, interruptTask, resumeTask,
  startTransition, submitPatientHandover, transitionReadiness, approveAssignment, assignResponder, resolveRequest,
} from '../actions';
import { SCENARIOS, initialiseScenario, runEvent } from '../simulation';
import type { CareData } from '../../domain/types';

const nurse = (d: CareData, id: string) => d.nurses.find((n) => n.id === id)!;

describe('workload engine', () => {
  it('gives every nurse 2 patients but very different workload', () => {
    const d = seedData();
    const loads = wardWorkload(d);
    expect(loads.every((l) => l.patientIds.length === 2)).toBe(true);
    const asha = loads.find((l) => l.nurseId === 'N1')!;
    const ravi = loads.find((l) => l.nurseId === 'N2')!;
    expect(asha.percent).toBeGreaterThan(ravi.percent * 2);
    expect(asha.band).toBe('critical');
  });

  it('explains the score with traceable contributions that sum to the total', () => {
    const w = nurseWorkload(nurse(seedData(), 'N1'), seedData());
    const sum = w.contributions.reduce((s, c) => s + c.points, 0);
    expect(Math.abs(sum - w.points)).toBeLessThan(0.2);
    expect(w.topFactors[0].label).toBe('Patient acuity');
  });

  it('applies the novice adjustment only to nurses under 1 year', () => {
    const d = seedData();
    expect(nurseWorkload(nurse(d, 'N3'), d).contributions.some((c) => c.key === 'novice')).toBe(true);
    expect(nurseWorkload(nurse(d, 'N2'), d).contributions.some((c) => c.key === 'novice')).toBe(false);
  });

  it('maps percentages to bands', () => {
    expect(bandFor(50)).toBe('normal');
    expect(bandFor(80)).toBe('moderate');
    expect(bandFor(95)).toBe('elevated');
    expect(bandFor(110)).toBe('high');
    expect(bandFor(130)).toBe('critical');
  });

  it('completing a task lowers workload and explains why', () => {
    const d = seedData();
    const before = nurseWorkload(nurse(d, 'N1'), d);
    const after = completeTask(d, 'T3', 'test');
    const w2 = nurseWorkload(nurse(after, 'N1'), after);
    expect(w2.points).toBeLessThan(before.points);
    expect(explainChange(before, w2)[0].label).toBe('Open and overdue tasks');
  });

  it('scores a critical ventilated patient far above a stable post-op patient', () => {
    const d = seedData();
    const crit = patientCareLoad(d.patients.find((p) => p.id === 'P1')!).total;
    const stable = patientCareLoad(d.patients.find((p) => p.id === 'P3')!).total;
    expect(crit).toBeGreaterThan(stable * 5);
  });
});

describe('assignment safety rules', () => {
  it('blocks a ventilated acuity-4 patient going to a novice without competency', () => {
    const d = seedData();
    const v = checkAssignment(d.patients.find((p) => p.id === 'P1')!, nurse(d, 'N3'), d);
    expect(v.filter((x) => x.hard).length).toBeGreaterThanOrEqual(2);
  });

  it('only suggests moves that pass all hard rules and reduce the peak', () => {
    const d = seedData();
    const s = suggestRebalance(d);
    expect(s.length).toBeGreaterThan(0);
    for (const sug of s) {
      const p = d.patients.find((x) => x.id === sug.patientId)!;
      expect(checkAssignment(p, nurse(d, sug.toNurseId), d).some((x) => x.hard)).toBe(false);
      expect(Math.max(...Object.values(sug.after))).toBeLessThanOrEqual(Math.max(...Object.values(sug.before)));
    }
  });

  it('never moves the acuity-4 patient to someone who already has one', () => {
    const d = seedData();
    const s = suggestRebalance(d, 10);
    expect(s.find((x) => x.patientId === 'P1' && x.toNurseId === 'N3')).toBeUndefined();
  });

  it('approved assignment moves the patient and their open tasks', () => {
    const d = approveAssignment(seedData(), 'P2', 'N4', 'Supervisor');
    expect(d.patients.find((p) => p.id === 'P2')!.assignedNurseId).toBe('N4');
    expect(d.tasks.filter((t) => t.patientId === 'P2' && t.status !== 'done').every((t) => t.ownerId === 'N4')).toBe(true);
    expect(d.audit.at(-1)!.action).toBe('Assignment approved');
  });
});

describe('help requests', () => {
  it('ranks emergency above routine and ages waiting requests', () => {
    let d = seedData();
    d = createRequest(d, { patientId: 'P1', requestedBy: 'N1', type: 'emergency', description: 'test' }, 't');
    const ranked = rankRequests(d);
    expect(ranked[0].request.type).toBe('emergency');
    expect(ranked[1].waitingMinutes).toBe(12);
  });

  it('excludes responders without the required skill and shows impact', () => {
    let d = seedData();
    d = createRequest(d, { patientId: 'P1', requestedBy: 'N1', type: 'emergency', description: 'vent', requiredSkill: 'ventilator' }, 't');
    const req = d.requests.at(-1)!;
    const opts = rankResponders(req, d);
    expect(opts.find((o) => o.nurseId === 'N3')!.eligible).toBe(false);
    expect(opts[0].eligible).toBe(true);
    expect(opts.every((o) => o.impact.length > 0)).toBe(true);
  });

  it('assign then resolve frees the responder', () => {
    let d = assignResponder(seedData(), 'R1', 'N2', 'Supervisor');
    expect(d.nurses.find((n) => n.id === 'N2')!.status).toBe('busy');
    d = resolveRequest(d, 'R1', 'Supervisor');
    expect(d.requests[0].status).toBe('resolved');
    expect(d.nurses.find((n) => n.id === 'N2')!.status).toBe('available');
  });
});

describe('tasks and interruptions', () => {
  it('keeps where the nurse stopped and resumes', () => {
    let d = interruptTask(seedData(), 'T1', 'Phone', 'Dose drawn up', 'Asha');
    const t1 = d.tasks.find((t) => t.id === 'T1')!;
    expect(t1.status).toBe('interrupted');
    expect(t1.interruption?.note).toBe('Dose drawn up');
    d = resumeTask(d, 'T1', 'Asha');
    expect(d.tasks.find((t) => t.id === 'T1')!.status).toBe('in-progress');
  });
});

describe('handover engine', () => {
  it('flags missing allergies, vague notes, missing reasons and overdue labs', () => {
    const d = seedData();
    const text = (id: string) => buildPatientHandover(id, d).items.filter((i) => i.section === 'missing').map((i) => i.text).join(' ');
    expect(text('P4')).toMatch(/Allergy status is not recorded/);
    expect(text('P1')).toMatch(/Vague instruction/);
    expect(text('P8')).toMatch(/no reason recorded/);
    expect(text('P2')).toMatch(/overdue/);
    expect(text('P5')).toMatch(/No response from Neurosurgery/);
  });

  it('every item has a source and only restates recorded values', () => {
    const d = seedData();
    const h = buildPatientHandover('P1', d);
    expect(h.items.every((i) => i.source)).toBe(true);
    const vitals = h.items.find((i) => i.id === 'P1:vitals')!;
    expect(vitals.text).toContain('HR 121');
    expect(h.items.filter((i) => i.section === 'tasks')).toHaveLength(2);
  });

  it('detects vague phrases without numbers', () => {
    expect(isVague('Keep an eye on him')).toBe(true);
    expect(isVague('Keep an eye on MAP, escalate if below 65')).toBe(false);
  });

  it('builds a ward briefing', () => {
    const b = buildWardBriefing(seedData());
    expect(b.patients).toBe(8);
    expect(b.carriedTasks).toBe(1);
    expect(b.awaitingEscalations).toBe(2);
  });
});

describe('shift transition', () => {
  it('blocks completion until every critical item is acknowledged', () => {
    const d = startTransition(seedData(), 'sup');
    const r = completeTransition(d, 'sup');
    expect(r.error).toBeDefined();
  });

  it('transfers every open task and patient — nothing silently disappears', () => {
    let d = startTransition(seedData(), 'sup');
    for (const p of d.patients) {
      d = submitPatientHandover(d, p.id, 'out');
      d = acknowledgeAll(d, buildPatientHandover(p.id, d).ackRequired, 'N5', p.id);
    }
    expect(transitionReadiness(d).ready).toBe(true);
    const openBefore = d.tasks.filter((t) => t.status !== 'done').map((t) => t.id).sort();
    const { data, error } = completeTransition(d, 'sup');
    expect(error).toBeUndefined();
    const openAfter = data.tasks.filter((t) => t.status !== 'done');
    expect(openAfter.map((t) => t.id).sort()).toEqual(openBefore);
    expect(openAfter.every((t) => ['N5', 'N6', 'N7', 'N8'].includes(t.ownerId!))).toBe(true);
    expect(data.patients.every((p) => ['N5', 'N6', 'N7', 'N8'].includes(p.assignedNurseId!))).toBe(true);
    expect(data.shift).toBe('night');
  });
});

describe('simulation', () => {
  it('runs every scenario end to end deterministically', () => {
    for (const s of SCENARIOS) {
      const run = () => s.events.reduce((d, ev) => runEvent(d, ev), initialiseScenario(s));
      const a = run();
      const b = run();
      expect(a.history.length).toBe(s.events.length + 1);
      expect(a.history.map((h) => h.loads)).toEqual(b.history.map((h) => h.loads));
      expect(a.transition.status).toBe('in-progress');
    }
  });

  it('new admission creates an unassigned patient that gets a safe suggestion', () => {
    const s = SCENARIOS[0];
    let d = initialiseScenario(s);
    for (const ev of s.events.slice(0, 4)) d = runEvent(d, ev);
    const p9 = d.patients.find((p) => p.id === 'P9')!;
    expect(p9.assignedNurseId).toBeNull();
    const sug = suggestRebalance(d);
    expect(sug[0].patientId).toBe('P9');
    expect(nurse(d, sug[0].toNurseId).skills).toContain('ventilator');
    // Every step of the chosen option must pass the hard rules in sequence.
    let applied = d;
    for (const step of sug[0].steps) {
      const p = applied.patients.find((x) => x.id === step.patientId)!;
      expect(checkAssignment(p, nurse(applied, step.toNurseId), applied).some((v) => v.hard)).toBe(false);
      applied = approveAssignment(applied, step.patientId, step.toNurseId, 'test');
    }
    expect(applied.patients.find((p) => p.id === 'P9')!.assignedNurseId).toBe(sug[0].toNurseId);
  });

  it('suggests moving Bed 2 away from the overloaded nurse at shift start', () => {
    const d = seedData();
    const sug = suggestRebalance(d);
    const fromAsha = sug.find((s) => s.fromNurseId === 'N1');
    expect(fromAsha).toBeDefined();
    expect(fromAsha!.after.N1).toBeLessThan(fromAsha!.before.N1);
  });
});
