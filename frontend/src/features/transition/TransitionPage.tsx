import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Circle, Lock, PlayCircle } from 'lucide-react';
import { useCareNow } from '../../store/useCareNow';
import { ConfirmDialog, Notice, PageHeader, Panel, Tag } from '../../components/ui';
import { NurseChip, TaskStatusTag, useStaffLookup } from '../../components/clinical';
import { acknowledgeAll, completeTransition, setTransitionMapping, startTransition, submitPatientHandover, transitionReadiness } from '../../engine/actions';
import { buildPatientHandover } from '../../engine/handover';
import { fmtTime } from '../../engine/time';

function Step({ done, active, label, detail }: { done: boolean; active: boolean; label: string; detail: string }) {
  return (
    <li className="row" style={{ alignItems: 'flex-start', opacity: done || active ? 1 : 0.6 }}>
      {done ? <CheckCircle2 size={20} color="var(--green-700)" /> : <Circle size={20} color={active ? 'var(--blue-600)' : 'var(--text-3)'} />}
      <div><strong className="small">{label}</strong><div className="xs muted">{detail}</div></div>
    </li>
  );
}

export default function TransitionPage() {
  const data = useCareNow((s) => s.data);
  const act = useCareNow((s) => s.act);
  const toast = useCareNow((s) => s.toast);
  const session = useCareNow((s) => s.session);
  const staff = useStaffLookup();
  const [confirm, setConfirm] = useState(false);
  const actor = session?.name ?? 'Supervisor';
  const t = data.transition;
  const readiness = useMemo(() => transitionReadiness(data), [data]);
  const open = data.tasks.filter((x) => x.status !== 'done');
  const active = data.patients.filter((p) => p.status === 'active');
  const pendingLabs = data.labs.filter((l) => l.status === 'pending' || !l.acknowledged);
  const unresolved = data.requests.filter((r) => r.status !== 'resolved');
  const awaiting = data.escalations.filter((e) => e.status === 'awaiting');
  const incomingFor = (id: string | null) => (id ? staff(t.mapping[id]) : undefined);

  if (t.status === 'complete') {
    return (
      <>
        <PageHeader title="Shift transition" subtitle={`Completed at ${fmtTime(t.completedAt ?? data.now)}.`} />
        <Notice tone="green">
          <strong>Ownership transferred.</strong> The {data.shift} shift now owns {active.length} patients and {open.length} open task(s). Every carried task is marked “from previous shift”.
        </Notice>
        <Panel title="Now on shift">
          <div className="row wrap" style={{ gap: 16 }}>
            {data.nurses.map((n) => <NurseChip key={n.id} nurse={n} />)}
          </div>
        </Panel>
        <div className="row"><Link to="/supervisor/tasks" className="btn btn-primary">See carried-forward tasks</Link></div>
      </>
    );
  }

  const steps = [
    { label: '1. Start handover', detail: t.startedAt ? `Started ${fmtTime(t.startedAt)}` : 'Locks in the outgoing → incoming pairing', done: t.status !== 'not-started' },
    { label: '2. Outgoing nurses submit', detail: `${active.length - readiness.unsubmitted.length} of ${active.length} patients submitted`, done: readiness.unsubmitted.length === 0 },
    { label: '3. Incoming nurses acknowledge', detail: `${readiness.unacknowledged.length} critical item(s) still to acknowledge`, done: readiness.unacknowledged.length === 0 },
    { label: '4. Transfer ownership', detail: 'Patients, open tasks and open requests move to the incoming shift', done: false },
  ];
  const current = steps.findIndex((s) => !s.done);

  return (
    <>
      <PageHeader
        title="Shift transition"
        subtitle={`Day shift ends ${fmtTime(data.shiftEndsAt)}. Nothing transfers until it has been reviewed.`}
        actions={t.status === 'not-started' ? <button className="btn btn-primary" onClick={() => act((d) => startTransition(d, actor), 'Handover started.')}><PlayCircle size={16} /> Start handover</button> : <Tag tone="blue">Handover in progress</Tag>}
      />
      <div className="grid-main-side">
        <div className="stack" style={{ gap: 20 }}>
          <Panel title="Pairing: outgoing → incoming" flush>
            <div className="table-scroll">
              <table className="table">
                <thead><tr><th>Outgoing</th><th /><th>Incoming</th><th>Patients</th><th>Open tasks carried</th></tr></thead>
                <tbody>
                  {data.nurses.map((n) => (
                    <tr key={n.id}>
                      <td><NurseChip nurse={n} small /></td>
                      <td><ArrowRight size={16} aria-label="hands over to" /></td>
                      <td>
                        <select className="select" style={{ minHeight: 34, fontSize: 13 }} value={t.mapping[n.id] ?? ''} aria-label={`Incoming nurse for ${n.name}`} onChange={(e) => act((d) => setTransitionMapping(d, n.id, e.target.value, actor))}>
                          <option value="">Choose…</option>
                          {data.incomingNurses.map((i) => <option key={i.id} value={i.id}>{i.name}{i.role === 'charge' ? ' (charge)' : ''}</option>)}
                        </select>
                      </td>
                      <td className="small">{active.filter((p) => p.assignedNurseId === n.id).map((p) => p.bed).join(', ') || '—'}</td>
                      <td className="num small">{open.filter((x) => x.ownerId === n.id).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel title={`Carried forward (${open.length} tasks)`} flush>
            <div className="table-scroll">
              <table className="table">
                <thead><tr><th>Task</th><th>Patient</th><th>Status</th><th>New owner</th></tr></thead>
                <tbody>
                  {open.map((x) => {
                    const p = data.patients.find((pp) => pp.id === x.patientId);
                    const owner = x.ownerId ? incomingFor(x.ownerId) : data.incomingNurses.find((n) => n.role === 'charge');
                    return (
                      <tr key={x.id}>
                        <td className="small" style={{ maxWidth: 320 }}><strong>{x.title}</strong><div className="xs muted">{x.why || 'No reason recorded'}</div></td>
                        <td className="small">{p?.bed}</td>
                        <td><TaskStatusTag task={x} now={data.now} /></td>
                        <td className="small">{owner?.name ?? <Tag tone="red">No owner</Tag>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>

          <div className="grid-3">
            <Panel title={`Pending results (${pendingLabs.length})`}>
              {pendingLabs.length ? pendingLabs.map((l) => <p key={l.id} className="small">{data.patients.find((p) => p.id === l.patientId)?.bed}: {l.test} {l.status === 'resulted' ? `— ${l.value}, not acknowledged` : `— sent ${fmtTime(l.orderedAt)}`}</p>) : <p className="small muted">None</p>}
            </Panel>
            <Panel title={`Unresolved requests (${unresolved.length})`}>
              {unresolved.length ? unresolved.map((r) => <p key={r.id} className="small">{data.patients.find((p) => p.id === r.patientId)?.bed}: {r.description}</p>) : <p className="small muted">None</p>}
            </Panel>
            <Panel title={`Escalations awaiting (${awaiting.length})`}>
              {awaiting.length ? awaiting.map((e) => <p key={e.id} className="small">{data.patients.find((p) => p.id === e.patientId)?.bed}: {e.to} since {fmtTime(e.at)}</p>) : <p className="small muted">None</p>}
            </Panel>
          </div>
        </div>

        <div className="stack" style={{ gap: 20 }}>
          <Panel title="Progress">
            <ol className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {steps.map((s, i) => <Step key={s.label} done={s.done} active={i === current} label={s.label} detail={s.detail} />)}
            </ol>
          </Panel>
          <Panel title="Readiness by patient" flush>
            <table className="table">
              <tbody>
                {active.map((p) => {
                  const left = readiness.unacknowledged.filter((u) => u.patientId === p.id).length;
                  const sub = data.transition.submittedPatients.includes(p.id);
                  return (
                    <tr key={p.id}>
                      <td className="small"><Link to={`/supervisor/handover?patient=${p.id}`}>{p.bed} · {p.label}</Link></td>
                      <td>{sub ? <Tag tone="teal" icon={false}>Submitted</Tag> : <Tag tone="grey">Not submitted</Tag>}</td>
                      <td>{left ? <Tag tone="amber">{left} to ack</Tag> : <Tag tone="green">Ready</Tag>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Panel>
          {!readiness.ready && t.status === 'in-progress' && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                act((d) => {
                  let n = d;
                  for (const p of n.patients.filter((x) => x.status === 'active')) {
                    n = submitPatientHandover(n, p.id, actor);
                    const inc = n.transition.mapping[p.assignedNurseId ?? ''] ?? n.incomingNurses[0]?.id ?? 'incoming';
                    n = acknowledgeAll(n, buildPatientHandover(p.id, n).ackRequired, inc, p.id);
                  }
                  return n;
                }, 'Demo shortcut: all handovers submitted and acknowledged.');
              }}
            >
              Demo shortcut: submit and acknowledge all
            </button>
          )}
          <button className="btn btn-primary btn-lg" disabled={!readiness.ready || t.status !== 'in-progress'} onClick={() => setConfirm(true)}>
            {readiness.ready ? <CheckCircle2 size={18} /> : <Lock size={18} />} Transfer ownership to incoming shift
          </button>
          {!readiness.ready && t.status === 'in-progress' && (
            <p className="xs muted">Locked: {readiness.unsubmitted.length} patient(s) not submitted, {readiness.unacknowledged.length} item(s) unacknowledged{readiness.unmappedNurses.length ? `, ${readiness.unmappedNurses.length} nurse(s) without a pairing` : ''}.</p>
          )}
        </div>
      </div>
      {confirm && (
        <ConfirmDialog
          title="Transfer ownership?"
          body={<><p>{active.length} patients and {open.length} open task(s) will move to the incoming nurses as paired above. Open help requests stay open with the new nurse.</p><p className="xs muted">This is recorded in the audit log.</p></>}
          confirmLabel="Transfer ownership"
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            const result = completeTransition(useCareNow.getState().data, actor);
            if (result.error) toast(result.error, 'error');
            else act(() => result.data, 'Shift handover complete. Nothing was dropped.');
            setConfirm(false);
          }}
        />
      )}
    </>
  );
}
