// Pure state transitions. Every user-visible change appends an audit event.
import type { HelpRequest, CareData, NurseNote, NurseStatus, RequestType, Skill, Task } from '../domain/types';
import { applyAssignment } from './assignment';
import { buildPatientHandover } from './handover';
import { fmtTime, makeId } from './time';
import { wardWorkload } from './workload';

export function audit(data: CareData, actor: string, action: string, detail: string, patientId?: string): CareData {
  return { ...data, audit: [...data.audit, { id: makeId('A'), at: data.now, actor, action, detail, patientId }] };
}

const nurseName = (data: CareData, id: string | null | undefined) =>
  [...data.nurses, ...data.incomingNurses].find((n) => n.id === id)?.name ?? 'Unknown';
const bedOf = (data: CareData, patientId: string) => data.patients.find((p) => p.id === patientId)?.bed ?? patientId;

export function snapshot(data: CareData, label: string): CareData {
  const loads = Object.fromEntries(wardWorkload(data).map((w) => [w.nurseId, w.percent]));
  return { ...data, history: [...data.history, { at: data.now, label, loads }] };
}

const updateTask = (data: CareData, id: string, patch: Partial<Task>): CareData => ({
  ...data,
  tasks: data.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
});

export function completeTask(data: CareData, taskId: string, actor: string): CareData {
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task || task.status === 'done') return data;
  const next = updateTask(data, taskId, { status: 'done', completedAt: data.now, interruption: undefined });
  return audit(next, actor, 'Task completed', `${task.title} (${bedOf(data, task.patientId)})`, task.patientId);
}

export function startTask(data: CareData, taskId: string, actor: string): CareData {
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task || task.status === 'done') return data;
  return audit(updateTask(data, taskId, { status: 'in-progress' }), actor, 'Task started', task.title, task.patientId);
}

export function interruptTask(data: CareData, taskId: string, reason: string, note: string, actor: string): CareData {
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task || task.status === 'done') return data;
  let next = updateTask(data, taskId, { status: 'interrupted', interruption: { at: data.now, reason, note } });
  next = { ...next, nurses: next.nurses.map((n) => (n.id === task.ownerId ? { ...n, interruptionsLastHour: n.interruptionsLastHour + 1 } : n)) };
  return audit(next, actor, 'Task interrupted', `${task.title} — ${reason}. Stopped at: ${note}`, task.patientId);
}

export function resumeTask(data: CareData, taskId: string, actor: string): CareData {
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task || task.status !== 'interrupted') return data;
  return audit(updateTask(data, taskId, { status: 'in-progress' }), actor, 'Task resumed', `${task.title} after resumption checklist`, task.patientId);
}

export function reassignTask(data: CareData, taskId: string, ownerId: string, actor: string): CareData {
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task) return data;
  return audit(updateTask(data, taskId, { ownerId }), actor, 'Task reassigned', `${task.title} → ${nurseName(data, ownerId)}`, task.patientId);
}

export interface NewTaskInput {
  patientId: string;
  title: string;
  kind: Task['kind'];
  dueAt: string;
  ownerId: string | null;
  why: string;
  next?: string;
  timeCritical: boolean;
}

export function addTask(data: CareData, input: NewTaskInput, actor: string): CareData {
  const task: Task = { ...input, id: makeId('T'), status: 'pending', createdAt: data.now };
  return audit({ ...data, tasks: [...data.tasks, task] }, actor, 'Task created', `${task.title} for ${bedOf(data, task.patientId)}, due ${fmtTime(task.dueAt)}`, task.patientId);
}

export function createRequest(
  data: CareData,
  input: { patientId: string; requestedBy: string; type: RequestType; description: string; requiredSkill?: Skill },
  actor: string,
): CareData {
  const req: HelpRequest = { ...input, id: makeId('R'), createdAt: data.now, status: 'open' };
  return audit({ ...data, requests: [...data.requests, req] }, actor, 'Help requested', `${input.type}: ${input.description} (${bedOf(data, input.patientId)})`, input.patientId);
}

export function assignResponder(data: CareData, requestId: string, responderId: string, actor: string): CareData {
  const req = data.requests.find((r) => r.id === requestId);
  if (!req || req.status === 'resolved') return data;
  const next: CareData = {
    ...data,
    requests: data.requests.map((r) => (r.id === requestId ? { ...r, status: 'assigned', responderId, assignedAt: data.now } : r)),
    nurses: data.nurses.map((n) => (n.id === responderId ? { ...n, status: 'busy', location: bedOf(data, req.patientId) } : n)),
  };
  return audit(next, actor, 'Responder assigned', `${nurseName(data, responderId)} → ${req.description} (${bedOf(data, req.patientId)})`, req.patientId);
}

export function resolveRequest(data: CareData, requestId: string, actor: string): CareData {
  const req = data.requests.find((r) => r.id === requestId);
  if (!req || req.status === 'resolved') return data;
  const next: CareData = {
    ...data,
    requests: data.requests.map((r) => (r.id === requestId ? { ...r, status: 'resolved', resolvedAt: data.now } : r)),
    nurses: data.nurses.map((n) => (n.id === req.responderId ? { ...n, status: 'available' } : n)),
  };
  return audit(next, actor, 'Help request resolved', `${req.description} (${bedOf(data, req.patientId)})`, req.patientId);
}

export function addNote(data: CareData, input: Omit<NurseNote, 'id' | 'at'>, actor: string): CareData {
  const note: NurseNote = { ...input, id: makeId('NT'), at: data.now };
  return audit({ ...data, notes: [...data.notes, note] }, actor, 'Note added', `${input.kind} note for ${bedOf(data, input.patientId)}`, input.patientId);
}

export function setNurseStatus(data: CareData, nurseId: string, status: NurseStatus, note: string, actor: string): CareData {
  const next = { ...data, nurses: data.nurses.map((n) => (n.id === nurseId ? { ...n, status, statusNote: note || undefined } : n)) };
  return audit(next, actor, 'Staff status changed', `${nurseName(data, nurseId)} → ${status}${note ? ` (${note})` : ''}`);
}

export function approveAssignment(data: CareData, patientId: string, nurseId: string, actor: string): CareData {
  const prev = data.patients.find((p) => p.id === patientId)?.assignedNurseId;
  const next = applyAssignment(data, patientId, nurseId);
  return audit(next, actor, 'Assignment approved', `${bedOf(data, patientId)}: ${prev ? nurseName(data, prev) : 'unassigned'} → ${nurseName(data, nurseId)}`, patientId);
}

export function approveSteps(data: CareData, steps: { patientId: string; toNurseId: string }[], actor: string): CareData {
  return steps.reduce((d, s) => approveAssignment(d, s.patientId, s.toNurseId, actor), data);
}

export function acknowledgeLab(data: CareData, labId: string, actor: string): CareData {
  const lab = data.labs.find((l) => l.id === labId);
  if (!lab) return data;
  const next = { ...data, labs: data.labs.map((l) => (l.id === labId ? { ...l, acknowledged: true } : l)) };
  return audit(next, actor, 'Lab result acknowledged', `${lab.test} ${lab.value ?? ''}`.trim(), lab.patientId);
}

export function recordEscalationResponse(data: CareData, escalationId: string, response: string, actor: string): CareData {
  const esc = data.escalations.find((e) => e.id === escalationId);
  if (!esc) return data;
  const next: CareData = {
    ...data,
    escalations: data.escalations.map((e) => (e.id === escalationId ? { ...e, status: 'responded', response, respondedAt: data.now } : e)),
  };
  return audit(next, actor, 'Escalation response recorded', `${esc.to}: ${response}`, esc.patientId);
}

// ---------- Shift transition ----------

export function startTransition(data: CareData, actor: string): CareData {
  if (data.transition.status !== 'not-started') return data;
  const next = { ...data, transition: { ...data.transition, status: 'in-progress' as const, startedAt: data.now } };
  return audit(next, actor, 'Handover started', 'Outgoing shift began structured handover.');
}

export function setTransitionMapping(data: CareData, outgoingId: string, incomingId: string, actor: string): CareData {
  const next = { ...data, transition: { ...data.transition, mapping: { ...data.transition.mapping, [outgoingId]: incomingId } } };
  return audit(next, actor, 'Handover pairing changed', `${nurseName(data, outgoingId)} → ${nurseName(data, incomingId)}`);
}

export function acknowledgeItem(data: CareData, itemId: string, by: string): CareData {
  if (data.transition.acks.some((a) => a.itemId === itemId)) return data;
  return { ...data, transition: { ...data.transition, acks: [...data.transition.acks, { itemId, by, at: data.now }] } };
}

export function acknowledgeAll(data: CareData, itemIds: string[], by: string, patientId: string): CareData {
  let next = data;
  for (const id of itemIds) next = acknowledgeItem(next, id, by);
  return audit(next, nurseName(data, by), 'Handover acknowledged', `${itemIds.length} item(s) for ${bedOf(data, patientId)}`, patientId);
}

export function editItem(data: CareData, itemId: string, text: string, by: string): CareData {
  const next = { ...data, transition: { ...data.transition, edits: [...data.transition.edits, { itemId, text, by, at: data.now }] } };
  return audit(next, nurseName(data, by), 'Handover corrected', `${itemId}: ${text}`);
}

export function submitPatientHandover(data: CareData, patientId: string, actor: string): CareData {
  if (data.transition.submittedPatients.includes(patientId)) return data;
  const next = { ...data, transition: { ...data.transition, submittedPatients: [...data.transition.submittedPatients, patientId] } };
  return audit(next, actor, 'Handover submitted', `Outgoing nurse submitted handover for ${bedOf(data, patientId)}`, patientId);
}

export interface TransitionReadiness {
  ready: boolean;
  unacknowledged: { patientId: string; itemId: string }[];
  unsubmitted: string[];
  unmappedNurses: string[];
}

export function transitionReadiness(data: CareData): TransitionReadiness {
  const acked = new Set(data.transition.acks.map((a) => a.itemId));
  const active = data.patients.filter((p) => p.status === 'active');
  const unacknowledged = active.flatMap((p) =>
    buildPatientHandover(p.id, data).ackRequired.filter((id) => !acked.has(id)).map((itemId) => ({ patientId: p.id, itemId })),
  );
  const unsubmitted = active.filter((p) => !data.transition.submittedPatients.includes(p.id)).map((p) => p.id);
  const unmappedNurses = data.nurses.filter((n) => !data.transition.mapping[n.id]).map((n) => n.id);
  return { ready: unacknowledged.length === 0 && unsubmitted.length === 0 && unmappedNurses.length === 0, unacknowledged, unsubmitted, unmappedNurses };
}

/** Transfers ownership of patients, open tasks and open requests. Nothing is dropped. */
export function completeTransition(data: CareData, actor: string): { data: CareData; error?: string } {
  const readiness = transitionReadiness(data);
  if (!readiness.ready) {
    return { data, error: `${readiness.unacknowledged.length} item(s) unacknowledged, ${readiness.unsubmitted.length} patient(s) not submitted.` };
  }
  const map = data.transition.mapping;
  const fallback = data.incomingNurses.find((n) => n.role === 'charge')?.id ?? data.incomingNurses[0]?.id ?? null;
  const owner = (id: string | null) => (id && map[id]) || fallback;
  const carried = data.tasks.filter((t) => t.status !== 'done');
  let next: CareData = {
    ...data,
    shift: data.shift === 'day' ? 'night' : 'day',
    patients: data.patients.map((p) => ({ ...p, assignedNurseId: owner(p.assignedNurseId), assignedSince: data.now })),
    tasks: data.tasks.map((t) => (t.status === 'done' ? t : { ...t, ownerId: owner(t.ownerId), carriedFromShift: data.shift })),
    requests: data.requests.map((r) => (r.status === 'resolved' ? r : { ...r, requestedBy: owner(r.requestedBy) ?? r.requestedBy, responderId: undefined, status: 'open' })),
    nurses: data.incomingNurses.map((n) => ({ ...n, status: 'available' as const })),
    incomingNurses: data.nurses,
    transition: { ...data.transition, status: 'complete', completedAt: data.now },
  };
  next = audit(next, actor, 'Ownership transferred', `${carried.length} open task(s) and ${data.patients.length} patient(s) transferred to incoming shift.`);
  return { data: snapshot(next, 'After handover') };
}
