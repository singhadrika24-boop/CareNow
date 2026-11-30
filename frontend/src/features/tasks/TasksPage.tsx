import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, ListChecks, Pause, Play, Plus, Search } from 'lucide-react';
import { useCareNow } from '../../store/useCareNow';
import type { Task, TaskKind } from '../../domain/types';
import { EmptyState, Modal, Notice, PageHeader, Panel, Tag } from '../../components/ui';
import { TaskStatusTag, useStaffLookup } from '../../components/clinical';
import { addTask, completeTask, interruptTask, reassignTask, resumeTask, startTask } from '../../engine/actions';
import { isOverdue } from '../../engine/workload';
import { addMinutes, fmtTime } from '../../engine/time';

type Filter = 'open' | 'overdue' | 'interrupted' | 'carried' | 'done' | 'all';

const RESUME_CHECKS: Record<string, string[]> = {
  medication: ['Re-check patient identity (name band)', 'Re-check medicine, dose, route and time against the chart', 'Confirm what was already given or changed before the interruption', 'Confirm pump rate on screen matches the chart'],
  default: ['Re-read where you stopped (below)', 'Confirm you are at the right patient', 'Check nothing changed while you were away'],
};

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

function InterruptDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const act = useCareNow((s) => s.act);
  const session = useCareNow((s) => s.session);
  const [reason, setReason] = useState('Phone call');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    if (note.trim().length < 3) return setError('Write where you stopped, so you (or someone else) can resume safely.');
    act((d) => interruptTask(d, task.id, reason, note.trim(), session?.name ?? 'Nurse'), 'Task paused. Where you stopped is saved.');
    onClose();
  }
  return (
    <Modal title={`Pause: ${task.title}`} onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate style={{ paddingBottom: 12 }}>
        <div className="field">
          <label htmlFor="int-r">What interrupted you?</label>
          <select id="int-r" className="select" value={reason} onChange={(e) => setReason(e.target.value)}>
            {['Phone call', 'Call bell', 'Doctor request', 'Emergency elsewhere', 'Equipment problem', 'Missing supplies', 'Other'].map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="int-n">Where did you stop?</label>
          <input id="int-n" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Dose drawn up, not yet given" />
          {error && <p className="error-text" role="alert">{error}</p>}
        </div>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary"><Pause size={15} /> Pause task</button>
        </div>
      </form>
    </Modal>
  );
}

function ResumeDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const act = useCareNow((s) => s.act);
  const session = useCareNow((s) => s.session);
  const checks = RESUME_CHECKS[task.kind] ?? RESUME_CHECKS.default;
  const [done, setDone] = useState<boolean[]>(checks.map(() => false));
  const all = done.every(Boolean);
  return (
    <Modal
      title={`Resume: ${task.title}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!all} onClick={() => { act((d) => resumeTask(d, task.id, session?.name ?? 'Nurse'), 'Task resumed.'); onClose(); }}>
            <Play size={15} /> Resume task
          </button>
        </>
      }
    >
      <div className="stack small">
        {task.interruption && (
          <Notice tone="amber">
            Paused at {fmtTime(task.interruption.at)} — {task.interruption.reason}.<br /><strong>Stopped at: {task.interruption.note}</strong>
          </Notice>
        )}
        <p className="muted">Resumption checklist (general safety practice after an interruption):</p>
        {checks.map((c, i) => (
          <label key={c} className="row" style={{ alignItems: 'flex-start' }}>
            <input type="checkbox" checked={done[i]} onChange={(e) => setDone(done.map((v, j) => (j === i ? e.target.checked : v)))} style={{ marginTop: 4 }} />
            <span>{c}</span>
          </label>
        ))}
      </div>
    </Modal>
  );
}

function NewTaskDialog({ onClose, ownerDefault }: { onClose: () => void; ownerDefault: string | null }) {
  const data = useCareNow((s) => s.data);
  const act = useCareNow((s) => s.act);
  const session = useCareNow((s) => s.session);
  const [form, setForm] = useState({ patientId: data.patients[0]?.id ?? '', title: '', kind: 'other' as TaskKind, dueIn: 60, ownerId: ownerDefault ?? '', why: '', next: '', timeCritical: false });
  const [error, setError] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return setError('Enter what needs to be done.');
    if (form.why.trim().length < 5) return setError('Add why this task matters — the next nurse needs the reason, not just the task.');
    const p = data.patients.find((x) => x.id === form.patientId);
    act((d) => addTask(d, { patientId: form.patientId, title: form.title.trim(), kind: form.kind, dueAt: addMinutes(d.now, form.dueIn), ownerId: form.ownerId || p?.assignedNurseId || null, why: form.why.trim(), next: form.next.trim() || undefined, timeCritical: form.timeCritical }, session?.name ?? 'Nurse'), 'Task added.');
    onClose();
  }
  return (
    <Modal title="New task" onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate style={{ paddingBottom: 12 }}>
        <div className="grid-2" style={{ gap: 12 }}>
          <div className="field">
            <label htmlFor="nt-p">Patient</label>
            <select id="nt-p" className="select" value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })}>
              {data.patients.filter((p) => p.status === 'active').map((p) => <option key={p.id} value={p.id}>{p.bed} · {p.label}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="nt-k">Type</label>
            <select id="nt-k" className="select" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as TaskKind })}>
              {(['medication', 'monitoring', 'lab', 'procedure', 'documentation', 'family', 'transfer', 'other'] as TaskKind[]).map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="nt-t">Task</label>
          <input id="nt-t" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Recheck blood glucose" />
        </div>
        <div className="field">
          <label htmlFor="nt-w">Why it matters (required)</label>
          <input id="nt-w" className="input" value={form.why} onChange={(e) => setForm({ ...form, why: e.target.value })} placeholder="e.g. Glucose 3.9 at 15:00 after insulin; doctor asked for recheck" />
        </div>
        <div className="field">
          <label htmlFor="nt-n">Next step if needed</label>
          <input id="nt-n" className="input" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} placeholder="e.g. Inform duty doctor if below 4.0" />
        </div>
        <div className="grid-2" style={{ gap: 12 }}>
          <div className="field">
            <label htmlFor="nt-d">Due in</label>
            <select id="nt-d" className="select" value={form.dueIn} onChange={(e) => setForm({ ...form, dueIn: Number(e.target.value) })}>
              {[15, 30, 60, 120, 240].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="nt-o">Owner</label>
            <select id="nt-o" className="select" value={form.ownerId} onChange={(e) => setForm({ ...form, ownerId: e.target.value })}>
              <option value="">Patient’s nurse</option>
              {data.nurses.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
            </select>
          </div>
        </div>
        <label className="row small"><input type="checkbox" checked={form.timeCritical} onChange={(e) => setForm({ ...form, timeCritical: e.target.checked })} /> Time-critical</label>
        {error && <p className="error-text" role="alert">{error}</p>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Add task</button>
        </div>
      </form>
    </Modal>
  );
}

export default function TasksPage({ mine = false }: { mine?: boolean }) {
  const data = useCareNow((s) => s.data);
  const act = useCareNow((s) => s.act);
  const session = useCareNow((s) => s.session);
  const staff = useStaffLookup();
  const [filter, setFilter] = useState<Filter>('open');
  const [query, setQuery] = useState('');
  const q = useDebounced(query, 200);
  const [interrupting, setInterrupting] = useState<Task | null>(null);
  const [resuming, setResuming] = useState<Task | null>(null);
  const [creating, setCreating] = useState(false);
  const actor = session?.name ?? 'User';

  const tasks = useMemo(() => {
    const scoped = mine ? data.tasks.filter((t) => t.ownerId === session?.userId) : data.tasks;
    return scoped
      .filter((t) => {
        switch (filter) {
          case 'open': return t.status !== 'done';
          case 'overdue': return isOverdue(t, data.now);
          case 'interrupted': return t.status === 'interrupted';
          case 'carried': return t.status !== 'done' && !!t.carriedFromShift;
          case 'done': return t.status === 'done';
          default: return true;
        }
      })
      .filter((t) => {
        if (!q.trim()) return true;
        const p = data.patients.find((x) => x.id === t.patientId);
        return `${t.title} ${p?.bed} ${p?.label} ${staff(t.ownerId)?.name ?? ''}`.toLowerCase().includes(q.toLowerCase());
      })
      .sort((a, b) => Number(isOverdue(b, data.now)) - Number(isOverdue(a, data.now)) || a.dueAt.localeCompare(b.dueAt));
  }, [data, filter, q, mine, session?.userId, staff]);

  const counts = {
    open: data.tasks.filter((t) => t.status !== 'done').length,
    overdue: data.tasks.filter((t) => isOverdue(t, data.now)).length,
    interrupted: data.tasks.filter((t) => t.status === 'interrupted').length,
  };

  return (
    <>
      <PageHeader
        title={mine ? 'My tasks' : 'Task coordination'}
        subtitle="Every task has an owner, a due time and the reason it matters. Interrupted tasks keep where you stopped."
        actions={<button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> New task</button>}
      />
      {!mine && counts.interrupted > 0 && <Notice tone="amber">{counts.interrupted} task(s) were interrupted and are waiting to be resumed.</Notice>}
      <div className="row wrap spread">
        <div className="segmented" role="tablist" aria-label="Filter tasks">
          {([['open', `Open (${counts.open})`], ['overdue', `Overdue (${counts.overdue})`], ['interrupted', `Interrupted (${counts.interrupted})`], ['carried', 'From last shift'], ['done', 'Completed'], ['all', 'All']] as [Filter, string][]).map(([f, l]) => (
            <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}>{l}</button>
          ))}
        </div>
        <label className="row" style={{ minWidth: 260 }}>
          <Search size={16} aria-hidden className="muted" />
          <span className="sr-only">Search tasks</span>
          <input className="input" placeholder="Search task, bed or nurse" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      <Panel flush>
        {tasks.length === 0 ? (
          <EmptyState icon={<ListChecks size={28} />} title="No tasks match">Try another filter or clear the search.</EmptyState>
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead><tr><th>Task and why it matters</th><th>Patient</th><th>Due</th><th>Owner</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {tasks.map((t) => {
                  const p = data.patients.find((x) => x.id === t.patientId);
                  return (
                    <tr key={t.id}>
                      <td style={{ maxWidth: 380 }}>
                        <strong className="small">{t.title}</strong>
                        {t.carriedFromShift && <> <Tag tone="teal" icon={false}>From {t.carriedFromShift} shift</Tag></>}
                        <div className="xs muted">{t.why || <span style={{ color: 'var(--amber-700)' }}>No reason recorded</span>}</div>
                        {t.interruption && t.status === 'interrupted' && <div className="xs" style={{ color: 'var(--orange-700)' }}>Stopped at: {t.interruption.note} ({t.interruption.reason}, {fmtTime(t.interruption.at)})</div>}
                      </td>
                      <td className="small">{p?.bed}<div className="xs muted">{p?.label}</div></td>
                      <td className="num small">{fmtTime(t.dueAt)}</td>
                      <td>
                        {t.status === 'done' ? <span className="small">{staff(t.ownerId)?.name ?? '—'}</span> : (
                          <select className="select" style={{ minHeight: 32, padding: '4px 8px', fontSize: 13 }} aria-label={`Owner of ${t.title}`} value={t.ownerId ?? ''} onChange={(e) => act((d) => reassignTask(d, t.id, e.target.value, actor), 'Task reassigned.')} disabled={mine}>
                            {!t.ownerId && <option value="">Unassigned</option>}
                            {data.nurses.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
                          </select>
                        )}
                      </td>
                      <td><TaskStatusTag task={t} now={data.now} /></td>
                      <td>
                        <div className="row wrap">
                          {t.status === 'pending' && <button className="btn btn-secondary btn-sm" onClick={() => act((d) => startTask(d, t.id, actor))}><Play size={14} /> Start</button>}
                          {t.status === 'in-progress' && <button className="btn btn-secondary btn-sm" onClick={() => setInterrupting(t)}><Pause size={14} /> Interrupted</button>}
                          {t.status === 'interrupted' && <button className="btn btn-teal btn-sm" onClick={() => setResuming(t)}><Play size={14} /> Resume</button>}
                          {t.status !== 'done' && <button className="btn btn-ghost btn-sm" onClick={() => act((d) => completeTask(d, t.id, actor), 'Task completed. Workload updated.')}><CheckCircle2 size={14} /> Done</button>}
                          {t.status === 'done' && <span className="xs muted">at {t.completedAt ? fmtTime(t.completedAt) : '—'}</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {interrupting && <InterruptDialog task={interrupting} onClose={() => setInterrupting(null)} />}
      {resuming && <ResumeDialog task={resuming} onClose={() => setResuming(null)} />}
      {creating && <NewTaskDialog onClose={() => setCreating(false)} ownerDefault={mine ? (session?.userId ?? null) : null} />}
    </>
  );
}
