// Deterministic, template-based handover briefing.
// Rule: every line restates recorded data (chart, notes, tasks, escalations, labs)
// and carries its source + timestamp. Nothing clinical is invented or inferred;
// derived lines are labelled "CareNow summary" and only count or compare recorded values.
import type { CareData, Patient } from '../domain/types';
import { fmtDuration, fmtTime, minutesBetween } from './time';
import { isOverdue, staleVitals, wardWorkload, BAND_LABEL } from './workload';

export type HandoverSection =
  | 'situation'
  | 'background'
  | 'assessment'
  | 'recommendation'
  | 'concerns'
  | 'changes'
  | 'tasks'
  | 'escalations'
  | 'soft'
  | 'missing';

export type Source = 'Chart' | 'Nurse note' | 'Task list' | 'Escalation log' | 'Lab system' | 'CareNow summary';

export interface HandoverItem {
  id: string;
  section: HandoverSection;
  text: string;
  detail?: string;
  source: Source;
  at?: string;
  severity: 'critical' | 'warning' | 'info';
  requiresAck: boolean;
}

export interface PatientHandover {
  patientId: string;
  items: HandoverItem[];
  missingCount: number;
  ackRequired: string[];
}

export const SECTION_TITLE: Record<HandoverSection, string> = {
  situation: 'Situation',
  background: 'Background',
  assessment: 'Assessment',
  recommendation: 'Recommendation',
  concerns: 'Critical concerns',
  changes: 'Changes during this shift',
  tasks: 'Pending tasks — and why they matter',
  escalations: 'Escalation status',
  soft: 'Soft observations (nurse-entered)',
  missing: 'Missing or unclear information',
};

const VAGUE = /(keep an eye|watch (him|her|them|closely)|monitor closely|seems? off|not (him|her)self|bit off|observe closely)/i;

export function isVague(text: string): boolean {
  return VAGUE.test(text) && !/\d/.test(text);
}

function vitalsChanges(p: Patient): string[] {
  if (p.vitals.length < 2) return [];
  const a = p.vitals[0];
  const b = p.vitals[p.vitals.length - 1];
  const out: string[] = [];
  const cmp = (name: string, x: number, y: number, unit: string, min: number) => {
    if (Math.abs(y - x) >= min) out.push(`${name} ${x}${unit} → ${y}${unit} (${fmtTime(a.at)} → ${fmtTime(b.at)})`);
  };
  cmp('Heart rate', a.hr, b.hr, '', 10);
  cmp('Systolic BP', a.sbp, b.sbp, ' mmHg', 10);
  cmp('SpO₂', a.spo2, b.spo2, '%', 2);
  cmp('Resp. rate', a.rr, b.rr, '/min', 4);
  cmp('Temp', a.temp, b.temp, '°C', 0.8);
  return out;
}

export function buildPatientHandover(patientId: string, data: CareData): PatientHandover {
  const p = data.patients.find((x) => x.id === patientId);
  if (!p) return { patientId, items: [], missingCount: 0, ackRequired: [] };
  const items: HandoverItem[] = [];
  const push = (item: HandoverItem) => items.push(item);
  const last = p.vitals[p.vitals.length - 1];

  // S — Situation
  push({ id: `${p.id}:sit`, section: 'situation', source: 'Chart', severity: 'info', requiresAck: false,
    text: `${p.label} (${p.ageBand}, ${p.sex}), ${p.bed}: ${p.problem}. Acuity ${p.acuity}, trend recorded as ${p.trend}.` });

  // B — Background
  push({ id: `${p.id}:bg`, section: 'background', source: 'Chart', severity: 'info', requiresAck: false,
    text: p.background, detail: `Usual baseline: ${p.baseline}` });
  push({ id: `${p.id}:allergy`, section: 'background', source: 'Chart', severity: p.allergies === null ? 'warning' : 'info', requiresAck: false,
    text: p.allergies === null ? 'Allergies: not recorded' : `Allergies: ${p.allergies.length ? p.allergies.join(', ') : 'none known (recorded)'}` });

  // A — Assessment (recorded values only)
  if (last) {
    push({ id: `${p.id}:vitals`, section: 'assessment', source: 'Chart', at: last.at, severity: 'info', requiresAck: false,
      text: `Last recorded: HR ${last.hr}, BP ${last.sbp} systolic, SpO₂ ${last.spo2}%, RR ${last.rr}, Temp ${last.temp}°C.` });
  }
  const support = [
    `Monitoring ${p.monitoring}`,
    `${p.ivLines} IV line(s)`,
    p.vasoactive ? 'vasoactive infusion running' : null,
    p.ventilated ? 'mechanically ventilated' : null,
    p.isolation ? 'isolation precautions' : null,
    p.behaviour !== 'calm' ? `${p.behaviour}` : null,
  ].filter(Boolean);
  push({ id: `${p.id}:support`, section: 'assessment', source: 'Chart', severity: 'info', requiresAck: false, text: support.join(' · ') });

  // Changes during this shift
  for (const [i, c] of vitalsChanges(p).entries()) {
    push({ id: `${p.id}:chg:${i}`, section: 'changes', source: 'Chart', severity: 'info', requiresAck: false, text: c });
  }
  for (const ev of data.audit.filter((e) => e.patientId === p.id)) {
    push({ id: `${p.id}:ev:${ev.id}`, section: 'changes', source: 'CareNow summary', at: ev.at, severity: 'info', requiresAck: false, text: `${ev.action}: ${ev.detail}` });
  }

  // Pending tasks with context
  const openTasks = data.tasks.filter((t) => t.patientId === p.id && t.status !== 'done');
  for (const t of openTasks) {
    const overdue = isOverdue(t, data.now);
    const owner = [...data.nurses, ...data.incomingNurses].find((n) => n.id === t.ownerId);
    const status = t.status === 'interrupted' ? 'Interrupted' : overdue ? `Overdue by ${fmtDuration(minutesBetween(t.dueAt, data.now))}` : `Due ${fmtTime(t.dueAt)}`;
    const detailParts = [
      t.why ? `Why: ${t.why}` : 'Why: — not recorded —',
      t.alreadyTried ? `Already done: ${t.alreadyTried}` : null,
      t.interruption ? `Stopped at: ${t.interruption.note}` : null,
      t.next ? `Next: ${t.next}` : null,
      `Owner: ${owner?.name ?? 'unassigned'}`,
    ].filter(Boolean);
    push({ id: `${p.id}:task:${t.id}`, section: 'tasks', source: 'Task list', at: t.dueAt, severity: overdue || t.status === 'interrupted' ? 'critical' : t.timeCritical ? 'warning' : 'info',
      requiresAck: true, text: `${t.title} — ${status}${t.carriedFromShift ? ` (carried from ${t.carriedFromShift} shift)` : ''}`, detail: detailParts.join('\n') });
  }

  // Recommendation — only documented next steps
  const documented = openTasks.filter((t) => t.next).map((t) => t.next as string);
  const responses = data.escalations.filter((e) => e.patientId === p.id && e.status === 'responded' && e.response).map((e) => `${e.to}: “${e.response}”`);
  const recs = [...documented, ...responses];
  if (recs.length) {
    recs.forEach((r, i) => push({ id: `${p.id}:rec:${i}`, section: 'recommendation', source: i < documented.length ? 'Task list' : 'Escalation log', severity: 'info', requiresAck: false, text: r }));
  } else {
    push({ id: `${p.id}:rec:none`, section: 'recommendation', source: 'CareNow summary', severity: 'info', requiresAck: false, text: 'No documented next step. Ask the outgoing nurse to add one if needed.' });
  }

  // Escalations
  for (const e of data.escalations.filter((x) => x.patientId === p.id)) {
    const waited = minutesBetween(e.at, data.now);
    push({ id: `${p.id}:esc:${e.id}`, section: 'escalations', source: 'Escalation log', at: e.at,
      severity: e.status === 'awaiting' ? (waited > 60 ? 'critical' : 'warning') : 'info', requiresAck: e.status === 'awaiting',
      text: e.status === 'awaiting' ? `Escalated to ${e.to} at ${fmtTime(e.at)} — no response for ${fmtDuration(waited)}` : `${e.to} responded at ${fmtTime(e.respondedAt ?? e.at)}`,
      detail: `Reason: ${e.reason}${e.response ? `\nResponse: ${e.response}` : ''}` });
  }

  // Labs
  for (const l of data.labs.filter((x) => x.patientId === p.id)) {
    if (l.status === 'pending') {
      push({ id: `${p.id}:lab:${l.id}`, section: 'concerns', source: 'Lab system', at: l.orderedAt, severity: 'warning', requiresAck: true,
        text: `${l.test} result pending (sent ${fmtTime(l.orderedAt)})` });
    } else if (!l.acknowledged) {
      push({ id: `${p.id}:lab:${l.id}`, section: 'concerns', source: 'Lab system', at: l.resultedAt, severity: l.labFlag === 'abnormal' ? 'critical' : 'warning', requiresAck: true,
        text: `${l.test}: ${l.value}${l.labFlag === 'abnormal' ? ' — flagged abnormal by lab' : ''}; not yet acknowledged` });
    }
  }

  // Critical concerns (recorded facts only)
  if (p.trend === 'worsening') push({ id: `${p.id}:con:trend`, section: 'concerns', source: 'Chart', severity: 'critical', requiresAck: true, text: 'Trend recorded as worsening this shift.' });
  if (p.vasoactive || p.highAlertMeds) push({ id: `${p.id}:con:meds`, section: 'concerns', source: 'Chart', severity: 'warning', requiresAck: true,
    text: `High-alert medicine${p.vasoactive ? ' / vasoactive infusion' : ''} running — confirm rates at bedside.` });

  // Soft observations
  for (const n of data.notes.filter((x) => x.patientId === p.id)) {
    const author = [...data.nurses, ...data.incomingNurses].find((x) => x.id === n.authorId);
    push({ id: `${p.id}:note:${n.id}`, section: 'soft', source: 'Nurse note', at: n.at, severity: n.kind === 'soft' ? 'warning' : 'info', requiresAck: n.kind !== 'clinical',
      text: `“${n.text}”`, detail: `${author?.name ?? 'Unknown'} · ${n.kind === 'family' ? 'Family' : n.kind === 'soft' ? 'Soft observation' : 'Clinical note'}` });
  }

  // Missing / unclear information checks
  const missing: { key: string; text: string }[] = [];
  if (p.allergies === null) missing.push({ key: 'allergy', text: 'Allergy status is not recorded.' });
  for (const t of openTasks.filter((x) => !x.why.trim())) missing.push({ key: `why:${t.id}`, text: `“${t.title}” has no reason recorded. The next nurse will not know why it matters.` });
  for (const t of openTasks.filter((x) => x.kind === 'lab' && isOverdue(x, data.now))) missing.push({ key: `lab:${t.id}`, text: `“${t.title}” is overdue. Confirm whether the result is back.` });
  for (const n of data.notes.filter((x) => x.patientId === p.id && isVague(x.text))) missing.push({ key: `vague:${n.id}`, text: `Vague instruction: “${n.text}”. Add what to watch, how often, and when to escalate.` });
  for (const e of data.escalations.filter((x) => x.patientId === p.id && x.status === 'awaiting' && minutesBetween(x.at, data.now) > 60)) {
    missing.push({ key: `esc:${e.id}`, text: `No response from ${e.to} after ${fmtDuration(minutesBetween(e.at, data.now))}. Record who will chase it.` });
  }
  if (staleVitals(p, data.now)) missing.push({ key: 'vitals', text: `Last vitals at ${last ? fmtTime(last.at) : '—'} are older than the ${p.monitoring} schedule.` });
  if (p.trend === 'worsening' && !data.escalations.some((e) => e.patientId === p.id)) missing.push({ key: 'noesc', text: 'Worsening trend with no escalation recorded. Confirm whether the doctor is aware.' });
  if (p.familyNeeds && !data.notes.some((n) => n.patientId === p.id && n.kind === 'family')) missing.push({ key: 'family', text: 'Family communication needs flagged, but no family note recorded.' });
  if (!p.assignedNurseId) missing.push({ key: 'owner', text: 'No nurse assigned to this patient.' });

  for (const m of missing) {
    push({ id: `${p.id}:missing:${m.key}`, section: 'missing', source: 'CareNow summary', severity: 'warning', requiresAck: true, text: m.text });
  }

  return { patientId: p.id, items, missingCount: missing.length, ackRequired: items.filter((i) => i.requiresAck).map((i) => i.id) };
}

export interface WardBriefing {
  generatedAt: string;
  patients: number;
  criticalPatients: string[];
  openTasks: number;
  overdueTasks: number;
  carriedTasks: number;
  unresolvedRequests: number;
  awaitingEscalations: number;
  pendingLabs: number;
  missingItems: number;
  workload: { nurseId: string; percent: number; band: string }[];
}

export function buildWardBriefing(data: CareData): WardBriefing {
  const active = data.patients.filter((p) => p.status === 'active');
  const open = data.tasks.filter((t) => t.status !== 'done');
  return {
    generatedAt: data.now,
    patients: active.length,
    criticalPatients: active.filter((p) => p.acuity === 4 || p.trend === 'worsening').map((p) => p.bed),
    openTasks: open.length,
    overdueTasks: open.filter((t) => isOverdue(t, data.now)).length,
    carriedTasks: open.filter((t) => t.carriedFromShift).length,
    unresolvedRequests: data.requests.filter((r) => r.status !== 'resolved').length,
    awaitingEscalations: data.escalations.filter((e) => e.status === 'awaiting').length,
    pendingLabs: data.labs.filter((l) => l.status === 'pending' || !l.acknowledged).length,
    missingItems: active.reduce((s, p) => s + buildPatientHandover(p.id, data).missingCount, 0),
    workload: wardWorkload(data).map((w) => ({ nurseId: w.nurseId, percent: w.percent, band: BAND_LABEL[w.band] })),
  };
}

/** Applies incoming-nurse corrections on top of the generated text (edits are audited). */
export function withEdits(items: HandoverItem[], edits: { itemId: string; text: string }[]): HandoverItem[] {
  return items.map((i) => {
    const e = [...edits].reverse().find((x) => x.itemId === i.id);
    return e ? { ...i, text: e.text } : i;
  });
}
