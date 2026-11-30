import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCheck, CheckCircle2, ClipboardList, Pencil, Send } from 'lucide-react';
import { useCareNow } from '../../store/useCareNow';
import { SuggestionMark, EmptyState, Notice, PageHeader, Panel, Tag } from '../../components/ui';
import { AcuityTag, useStaffLookup } from '../../components/clinical';
import { buildPatientHandover, buildWardBriefing, SECTION_TITLE, withEdits, type HandoverItem, type HandoverSection } from '../../engine/handover';
import { acknowledgeAll, acknowledgeItem, acknowledgeLab, editItem, recordEscalationResponse, submitPatientHandover, audit } from '../../engine/actions';
import { fmtTime } from '../../engine/time';
import SpeechNote from './SpeechNote';

const STRUCTURED: HandoverSection[] = ['missing', 'concerns', 'tasks', 'escalations', 'changes', 'soft', 'situation', 'background', 'assessment', 'recommendation'];
const SBAR: HandoverSection[] = ['situation', 'background', 'assessment', 'recommendation'];

function ItemRow({ item, acked, onAck, onEdit, extra }: { item: HandoverItem; acked?: { by: string; at: string }; onAck?: () => void; onEdit: (text: string) => void; extra?: React.ReactNode }) {
  const staff = useStaffLookup();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.text);
  return (
    <div className={`ho-item sev-bar sev-${item.severity}`}>
      <div>
        {editing ? (
          <div className="row">
            <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Correct this line" />
            <button className="btn btn-primary btn-sm" onClick={() => { onEdit(draft); setEditing(false); }}>Save</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        ) : (
          <div className="ho-text">{item.text}</div>
        )}
        {item.detail && <div className="ho-detail">{item.detail}</div>}
        <div className="ho-meta">
          {item.source === 'CareNow summary' ? <SuggestionMark label="CareNow summary" /> : <span>Source: {item.source}</span>}
          {item.at && <> · {fmtTime(item.at)}</>}
          {acked && <> · <span style={{ color: 'var(--green-700)' }}>Acknowledged by {staff(acked.by)?.name ?? acked.by} at {fmtTime(acked.at)}</span></>}
        </div>
        {extra}
      </div>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        {!editing && <button className="btn btn-ghost btn-sm" onClick={() => { setDraft(item.text); setEditing(true); }} aria-label="Correct this line"><Pencil size={14} /></button>}
        {item.requiresAck && (acked ? <Tag tone="green">Ack</Tag> : onAck && <button className="btn btn-secondary btn-sm" onClick={onAck}>Acknowledge</button>)}
      </div>
    </div>
  );
}

function EscalationResponse({ to, onSave }: { to: string; onSave: (response: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  if (!open) return <button className="btn btn-ghost btn-sm" style={{ marginTop: 4 }} onClick={() => setOpen(true)}>Record response</button>;
  return (
    <form className="row" style={{ marginTop: 6 }} onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onSave(text.trim()); setOpen(false); } }}>
      <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Response from ${to}`} aria-label={`Response from ${to}`} />
      <button className="btn btn-primary btn-sm" type="submit" disabled={!text.trim()}>Save</button>
      <button className="btn btn-ghost btn-sm" type="button" onClick={() => setOpen(false)}>Cancel</button>
    </form>
  );
}

function WardBriefingPanel() {
  const data = useCareNow((s) => s.data);
  const staff = useStaffLookup();
  const b = useMemo(() => buildWardBriefing(data), [data]);
  return (
    <Panel title="Ward-level briefing" actions={<SuggestionMark label="CareNow summary of recorded data" />}>
      <div className="stack small">
        <div className="stat-row">
          {[
            ['Patients', b.patients],
            ['Critical / worsening', b.criticalPatients.length],
            ['Open tasks', b.openTasks],
            ['Overdue', b.overdueTasks],
            ['From last shift', b.carriedTasks],
            ['Pending results', b.pendingLabs],
            ['Escalations awaiting', b.awaitingEscalations],
            ['Missing items', b.missingItems],
          ].map(([l, v]) => (
            <div key={String(l)} className="stat"><div className="stat-label">{l}</div><div className="stat-value">{v}</div></div>
          ))}
        </div>
        <p><strong>Critical or worsening:</strong> {b.criticalPatients.join(', ') || 'none'}.</p>
        <p><strong>Workload at {fmtTime(b.generatedAt)}:</strong> {b.workload.map((w) => `${staff(w.nurseId)?.name} ${w.percent}% (${w.band})`).join(' · ')}.</p>
      </div>
    </Panel>
  );
}

export default function HandoverPage({ mine = false }: { mine?: boolean }) {
  const data = useCareNow((s) => s.data);
  const act = useCareNow((s) => s.act);
  const session = useCareNow((s) => s.session);
  const staff = useStaffLookup();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<'structured' | 'sbar' | 'ward'>('structured');
  const actor = session?.name ?? 'User';

  const patients = data.patients.filter((p) => p.status === 'active' && (!mine || p.assignedNurseId === session?.userId));
  const selectedId = params.get('patient') && patients.some((p) => p.id === params.get('patient')) ? params.get('patient')! : patients[0]?.id;
  const patient = patients.find((p) => p.id === selectedId);
  const acks = useMemo(() => new Map(data.transition.acks.map((a) => [a.itemId, a])), [data.transition.acks]);
  const handover = useMemo(() => (patient ? buildPatientHandover(patient.id, data) : null), [patient, data]);
  const items = handover ? withEdits(handover.items, data.transition.edits) : [];
  const incoming = patient ? data.transition.mapping[patient.assignedNurseId ?? ''] ?? data.incomingNurses[0]?.id : undefined;
  const pendingAcks = handover ? handover.ackRequired.filter((id) => !acks.has(id)) : [];
  const submitted = patient ? data.transition.submittedPatients.includes(patient.id) : false;

  const summaries = useMemo(() => new Map(patients.map((p) => [p.id, buildPatientHandover(p.id, data)])), [patients, data]);

  if (!patients.length) {
    return (
      <>
        <PageHeader title={mine ? 'My handover' : 'Handover review'} />
        <Panel><EmptyState icon={<ClipboardList size={28} />} title="No patients to hand over">You have no assigned patients on this shift.</EmptyState></Panel>
      </>
    );
  }

  const sections = view === 'sbar' ? SBAR : STRUCTURED;
  const extraFor = (item: HandoverItem) => {
    const lab = item.id.match(/:lab:(.+)$/)?.[1];
    const esc = item.id.match(/:esc:(.+)$/)?.[1];
    const l = lab && data.labs.find((x) => x.id === lab && x.status === 'resulted' && !x.acknowledged);
    const e = esc && data.escalations.find((x) => x.id === esc && x.status === 'awaiting');
    if (l) return <button className="btn btn-ghost btn-sm" style={{ marginTop: 4 }} onClick={() => act((d) => acknowledgeLab(d, l.id, actor), 'Result acknowledged.')}>Mark result seen</button>;
    if (e) return <EscalationResponse to={e.to} onSave={(response) => act((d) => recordEscalationResponse(d, e.id, response, actor), 'Escalation response recorded.')} />;
    return null;
  };

  return (
    <>
      <PageHeader
        title={mine ? 'My handover' : 'Handover review'}
        subtitle="Built only from recorded data. Each line shows its source. Missing or unclear information is flagged before the next nurse takes over."
        actions={
          <div className="segmented" role="tablist" aria-label="Briefing view">
            <button role="tab" aria-selected={view === 'structured'} onClick={() => setView('structured')}>Structured</button>
            <button role="tab" aria-selected={view === 'sbar'} onClick={() => setView('sbar')}>SBAR</button>
            {!mine && <button role="tab" aria-selected={view === 'ward'} onClick={() => setView('ward')}>Ward briefing</button>}
          </div>
        }
      />
      {view === 'ward' ? <WardBriefingPanel /> : (
        <div className="grid-main-side" style={{ gridTemplateColumns: '300px minmax(0,1fr)' }}>
          <Panel title="Patients" flush>
            <div className="patient-list">
              {patients.map((p) => {
                const h = summaries.get(p.id)!;
                const left = h.ackRequired.filter((id) => !acks.has(id)).length;
                return (
                  <button key={p.id} aria-current={p.id === selectedId} onClick={() => setParams({ patient: p.id })}>
                    <span className="row spread"><strong className="small">{p.bed} · {p.label}</strong><AcuityTag acuity={p.acuity} /></span>
                    <span className="row wrap">
                      {h.missingCount > 0 ? <Tag tone="red">{h.missingCount} missing</Tag> : <Tag tone="green">Complete</Tag>}
                      {left > 0 ? <Tag tone="amber">{left} to acknowledge</Tag> : <Tag tone="green">Acknowledged</Tag>}
                      {data.transition.submittedPatients.includes(p.id) && <Tag tone="teal" icon={false}>Submitted</Tag>}
                    </span>
                  </button>
                );
              })}
            </div>
          </Panel>
          {patient && handover && (
            <section className="panel">
              <header className="panel-head">
                <div>
                  <h2>{patient.bed} · {patient.label}</h2>
                  <p className="xs muted">Outgoing: {staff(patient.assignedNurseId)?.name ?? '—'} → Incoming: {staff(incoming)?.name ?? '—'} · generated {fmtTime(data.now)}</p>
                </div>
                <div className="row wrap">
                  <button className="btn btn-secondary btn-sm" disabled={submitted} onClick={() => act((d) => submitPatientHandover(d, patient.id, actor), 'Handover submitted for review by the incoming nurse.')}>
                    <Send size={14} /> {submitted ? 'Submitted' : 'Submit (outgoing)'}
                  </button>
                  {!mine && incoming && (
                    <button className="btn btn-primary btn-sm" disabled={pendingAcks.length === 0} onClick={() => act((d) => acknowledgeAll(d, pendingAcks, incoming, patient.id), `${pendingAcks.length} item(s) acknowledged by ${staff(incoming)?.name}.`)}>
                      <CheckCheck size={14} /> Acknowledge all ({pendingAcks.length})
                    </button>
                  )}
                </div>
              </header>
              {handover.missingCount > 0 && (
                <div style={{ padding: '12px 20px 0' }}>
                  <Notice tone="amber"><strong>{handover.missingCount} item(s) are missing or unclear.</strong> Fix them now while the outgoing nurse is still here.</Notice>
                </div>
              )}
              {sections.map((sec) => {
                const secItems = items.filter((i) => i.section === sec);
                if (!secItems.length) return null;
                return (
                  <div key={sec} className="ho-section">
                    <h3>{SECTION_TITLE[sec]}</h3>
                    {secItems.map((item) => (
                      <ItemRow
                        key={item.id}
                        item={item}
                        acked={acks.get(item.id)}
                        onAck={!mine && incoming ? () => act((d) => audit(acknowledgeItem(d, item.id, incoming), staff(incoming)?.name ?? 'Incoming nurse', 'Handover item acknowledged', item.text, patient.id)) : undefined}
                        onEdit={(text) => act((d) => editItem(d, item.id, text, session?.userId ?? 'user'), 'Correction saved and logged.')}
                        extra={extraFor(item)}
                      />
                    ))}
                  </div>
                );
              })}
              <div className="ho-section">
                <SpeechNote patientId={patient.id} authorId={patient.assignedNurseId ?? session?.userId ?? 'N1'} />
              </div>
              <div className="ho-section xs muted row">
                <CheckCircle2 size={14} /> CareNow restates recorded information and flags gaps. It does not add clinical judgments or recommendations of its own.
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}
