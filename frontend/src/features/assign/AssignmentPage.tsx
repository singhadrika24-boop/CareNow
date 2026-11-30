import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, ShieldAlert, ShieldCheck, Sparkles, UserPlus, X } from 'lucide-react';
import { useCareNow } from '../../store/useCareNow';
import { SuggestionMark, BandTag, ConfirmDialog, EmptyState, LoadMeter, Notice, PageHeader, Panel, Tag } from '../../components/ui';
import { AcuityTag, NurseChip, useStaffLookup, useWorkloads } from '../../components/clinical';
import { checkAssignment, needsCover, projectedPercent, suggestRebalance, MAX_SAFE_PERCENT, type AssignmentStep, type Suggestion } from '../../engine/assignment';
import { approveSteps, audit } from '../../engine/actions';
import { bandFor } from '../../engine/workload';

function BeforeAfter({ s }: { s: Suggestion }) {
  const staff = useStaffLookup();
  const ids = Object.keys(s.before).filter((id) => s.before[id] !== s.after[id]);
  return (
    <div className="stack" style={{ gap: 6 }}>
      {ids.map((id) => (
        <div key={id} className="row small">
          <span style={{ width: 110 }} className="muted">{staff(id)?.name}</span>
          <span className="num" style={{ width: 44, textAlign: 'right' }}>{s.before[id]}%</span>
          <ArrowRight size={14} aria-label="becomes" />
          <span className="num" style={{ width: 44 }}><strong>{s.after[id]}%</strong></span>
          <div className="grow"><LoadMeter percent={s.after[id]} band={bandFor(s.after[id])} label={`${staff(id)?.name} after change`} /></div>
        </div>
      ))}
    </div>
  );
}

export default function AssignmentPage() {
  const data = useCareNow((s) => s.data);
  const act = useCareNow((s) => s.act);
  const session = useCareNow((s) => s.session);
  const loads = useWorkloads();
  const staff = useStaffLookup();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('patient');
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [pending, setPending] = useState<{ steps: AssignmentStep[]; summary: string } | null>(null);
  const actor = session?.name ?? 'Supervisor';

  const suggestions = useMemo(() => suggestRebalance(data).filter((s) => !dismissed.includes(s.id)), [data, dismissed]);
  const uncovered = useMemo(() => needsCover(data), [data]);
  const unresolvable = uncovered.filter((p) => !suggestions.some((s) => s.patientId === p.id));
  const selected = data.patients.find((p) => p.id === selectedId);

  const describe = (steps: AssignmentStep[]) =>
    steps.map((st) => `${data.patients.find((p) => p.id === st.patientId)?.bed}: ${staff(st.fromNurseId)?.name ?? 'unassigned'} → ${staff(st.toNurseId)?.name}`).join('; ');

  return (
    <>
      <PageHeader title="Patient assignments" subtitle="Safety rules are checked first. Nothing changes until a supervisor approves it." />

      {unresolvable.length > 0 && (
        <Notice tone="red">
          <strong>No safe option within current staff for {unresolvable.map((p) => p.bed).join(', ')}.</strong> Every nurse would exceed {MAX_SAFE_PERCENT}% or lacks a required competency.
          <div className="row wrap" style={{ marginTop: 8 }}>
            <button className="btn btn-danger btn-sm" onClick={() => act((d) => audit(d, actor, 'Extra staff requested', `No safe assignment for ${unresolvable.map((p) => p.bed).join(', ')} — on-call nurse requested`), 'Extra-staff request recorded in the audit log.')}>
              <UserPlus size={15} /> Record request for extra staff
            </button>
          </div>
        </Notice>
      )}

      <Panel title={<div className="row"><Sparkles size={16} color="var(--teal-700)" /><h2>Suggested changes</h2></div>} actions={<SuggestionMark label="CareNow suggestion · needs approval" />}>
        {suggestions.length === 0 ? (
          <EmptyState icon={<ShieldCheck size={28} />} title="No safe improvement found">Current assignments are the best option that passes every safety rule.</EmptyState>
        ) : (
          <div className="grid-3">
            {suggestions.map((s) => (
              <article key={s.id} className="panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="row wrap">
                  <Tag tone={s.kind === 'move' ? 'teal' : 'amber'}>{s.kind === 'move' ? 'Rebalance' : s.kind === 'make-room' ? 'Make room (2 steps)' : 'Needs a nurse'}</Tag>
                </div>
                <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>
                  {s.steps.map((st) => {
                    const p = data.patients.find((x) => x.id === st.patientId);
                    return <li key={st.patientId}><strong>{p?.bed}</strong> ({p?.label}): {staff(st.fromNurseId)?.name ?? 'unassigned'} → <strong>{staff(st.toNurseId)?.name}</strong></li>;
                  })}
                </ol>
                <BeforeAfter s={s} />
                <ul className="xs" style={{ margin: 0, paddingLeft: 18 }}>
                  {s.reasons.map((r) => <li key={r}>{r}</li>)}
                </ul>
                {s.tradeOffs.length > 0 && <div className="xs" style={{ color: 'var(--amber-700)' }}>Trade-offs: {s.tradeOffs.join(' · ')}</div>}
                <div className="row" style={{ marginTop: 'auto' }}>
                  <button className="btn btn-primary btn-sm" onClick={() => setPending({ steps: s.steps, summary: describe(s.steps) })}><Check size={15} /> Review &amp; approve</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setDismissed((d) => [...d, s.id])}><X size={15} /> Dismiss</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </Panel>

      <div className="grid-main-side">
        <Panel title="Current assignments" flush>
          <div className="table-scroll">
            <table className="table">
              <thead><tr><th>Nurse</th><th>Workload</th><th>Patients</th></tr></thead>
              <tbody>
                {loads.map((l) => {
                  const n = data.nurses.find((x) => x.id === l.nurseId)!;
                  return (
                    <tr key={l.nurseId}>
                      <td><NurseChip nurse={n} /><div className="xs muted" style={{ marginTop: 4 }}>{n.skills.length ? n.skills.join(', ') : 'No extra competencies'}{n.status === 'unavailable' ? ` · ${n.statusNote ?? 'unavailable'}` : ''}</div></td>
                      <td style={{ minWidth: 160 }}><BandTag band={l.band} percent={l.percent} /><div style={{ marginTop: 6 }}><LoadMeter percent={l.percent} band={l.band} label={`${n.name} workload`} /></div></td>
                      <td>
                        <div className="row wrap">
                          {data.patients.filter((p) => p.assignedNurseId === n.id).map((p) => (
                            <button key={p.id} className={`btn btn-sm ${p.id === selectedId ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setParams({ patient: p.id })}>{p.bed} · A{p.acuity}</button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {data.patients.filter((p) => !p.assignedNurseId).map((p) => (
                  <tr key={p.id}>
                    <td><Tag tone="red">Unassigned</Tag></td>
                    <td>—</td>
                    <td><button className={`btn btn-sm ${p.id === selectedId ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setParams({ patient: p.id })}>{p.bed} · A{p.acuity}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title={selected ? `Who can take ${selected.bed}?` : 'Explore an alternative'}>
          {!selected ? (
            <EmptyState icon={<Sparkles size={26} />} title="Choose a patient">Pick a bed on the left to check every nurse against the safety rules and see their projected workload.</EmptyState>
          ) : (
            <div className="stack">
              <div className="row wrap"><AcuityTag acuity={selected.acuity} /><span className="small">{selected.label} · {selected.problem}</span></div>
              {selected.requiredSkills.length > 0 && <p className="xs muted">Requires: {selected.requiredSkills.join(', ')}</p>}
              {data.nurses.map((n) => {
                const current = selected.assignedNurseId === n.id;
                const v = checkAssignment(selected, n, data);
                const hard = v.filter((x) => x.hard);
                const pct = projectedPercent(selected, n, data);
                return (
                  <div key={n.id} className="responder">
                    <div>
                      <NurseChip nurse={n} small />
                      <div className="xs" style={{ marginTop: 4 }}>
                        {current ? <span className="muted">Current nurse</span> : hard.length ? (
                          <span style={{ color: 'var(--red-700)' }}><ShieldAlert size={13} style={{ verticalAlign: -2 }} /> {hard.map((h) => h.rule).join(' · ')}</span>
                        ) : (
                          <span style={{ color: 'var(--green-700)' }}><ShieldCheck size={13} style={{ verticalAlign: -2 }} /> Passes all safety rules</span>
                        )}
                      </div>
                    </div>
                    <div className="stack" style={{ gap: 6, alignItems: 'flex-end' }}>
                      <BandTag band={bandFor(pct)} percent={pct} />
                      {!current && (
                        <button className="btn btn-secondary btn-sm" disabled={hard.length > 0} onClick={() => setPending({ steps: [{ patientId: selected.id, fromNurseId: selected.assignedNurseId, toNurseId: n.id }], summary: describe([{ patientId: selected.id, fromNurseId: selected.assignedNurseId, toNurseId: n.id }]) })}>
                          Propose
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>

      {pending && (
        <ConfirmDialog
          title="Approve assignment change?"
          body={
            <>
              <p><strong>{pending.summary}</strong></p>
              <p>Open tasks for the patient move with them to the new nurse. Arrange a short bedside handover between the two nurses.</p>
              <p className="muted xs">You are confirming this as {actor}. The change is recorded in the audit log.</p>
            </>
          }
          confirmLabel="Approve change"
          onCancel={() => setPending(null)}
          onConfirm={() => {
            act((d) => approveSteps(d, pending.steps, actor), 'Assignment updated and logged.');
            setPending(null);
          }}
        />
      )}
    </>
  );
}
