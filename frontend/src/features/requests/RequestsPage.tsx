import { useMemo, useState, type FormEvent } from 'react';
import { BellRing, CheckCircle2, MapPin, Plus } from 'lucide-react';
import { useCareNow } from '../../store/useCareNow';
import type { RequestType, Skill } from '../../domain/types';
import { BandTag, ConfirmDialog, EmptyState, Modal, Notice, PageHeader, Panel, Tag } from '../../components/ui';
import { NurseChip, RequestTypeTag, useStaffLookup } from '../../components/clinical';
import { rankRequests, rankResponders, REQUEST_RULES } from '../../engine/priority';
import { assignResponder, createRequest, resolveRequest } from '../../engine/actions';
import { SKILL_LABEL } from '../../engine/assignment';
import { bandFor } from '../../engine/workload';
import { fmtTime } from '../../engine/time';

type Filter = 'active' | 'open' | 'assigned' | 'resolved';

function NewRequestForm({ onClose, defaultNurseId, myOnly }: { onClose: () => void; defaultNurseId: string; myOnly: boolean }) {
  const data = useCareNow((s) => s.data);
  const act = useCareNow((s) => s.act);
  const session = useCareNow((s) => s.session);
  const patients = data.patients.filter((p) => p.status === 'active' && (!myOnly || p.assignedNurseId === defaultNurseId));
  const [form, setForm] = useState<{ patientId: string; type: RequestType; description: string; skill: '' | Skill }>({ patientId: patients[0]?.id ?? '', type: 'urgent', description: '', skill: '' });
  const [error, setError] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.patientId) return setError('Choose a patient.');
    if (form.description.trim().length < 4) return setError('Describe what help you need (at least a few words).');
    const p = data.patients.find((x) => x.id === form.patientId);
    act(
      (d) => createRequest(d, { patientId: form.patientId, requestedBy: myOnly ? defaultNurseId : (p?.assignedNurseId ?? defaultNurseId), type: form.type, description: form.description.trim(), requiredSkill: form.skill || undefined }, session?.name ?? 'Nurse'),
      'Help request sent. The supervisor sees it in the queue now.',
    );
    onClose();
  }
  return (
    <Modal title="Ask for help" onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate style={{ paddingBottom: 12 }}>
        {patients.length === 0 ? <Notice tone="amber">You have no assigned patients.</Notice> : (
          <div className="field">
            <label htmlFor="rq-p">Patient</label>
            <select id="rq-p" className="select" value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })}>
              {patients.map((p) => <option key={p.id} value={p.id}>{p.bed} · {p.label}</option>)}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor="rq-t">How urgent?</label>
          <select id="rq-t" className="select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as RequestType })}>
            {(Object.keys(REQUEST_RULES) as RequestType[]).map((t) => <option key={t} value={t}>{REQUEST_RULES[t].label} — {REQUEST_RULES[t].description}</option>)}
          </select>
          <span className="hint">You choose the urgency. CareNow uses it to order the queue; it does not judge clinical urgency.</span>
        </div>
        <div className="field">
          <label htmlFor="rq-d">What do you need?</label>
          <input id="rq-d" className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g. Second nurse for 2-person turn" />
        </div>
        <div className="field">
          <label htmlFor="rq-s">Required competency (optional)</label>
          <select id="rq-s" className="select" value={form.skill} onChange={(e) => setForm({ ...form, skill: e.target.value as Skill | '' })}>
            <option value="">Any nurse</option>
            {(Object.keys(SKILL_LABEL) as Skill[]).map((s) => <option key={s} value={s}>{SKILL_LABEL[s]}</option>)}
          </select>
        </div>
        {error && <p className="error-text" role="alert">{error}</p>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={patients.length === 0}>Send request</button>
        </div>
      </form>
    </Modal>
  );
}

export default function RequestsPage({ nurseView = false }: { nurseView?: boolean }) {
  const data = useCareNow((s) => s.data);
  const act = useCareNow((s) => s.act);
  const session = useCareNow((s) => s.session);
  const staff = useStaffLookup();
  const [filter, setFilter] = useState<Filter>('active');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState<{ requestId: string; nurseId: string } | null>(null);
  const actor = session?.name ?? 'Supervisor';
  const me = session?.userId ?? '';

  const ranked = useMemo(() => rankRequests(data), [data]);
  const resolved = data.requests.filter((r) => r.status === 'resolved');
  let list = filter === 'resolved' ? resolved.map((request) => ({ request, score: 0, waitingMinutes: 0, reasons: [] as string[] })) : ranked.filter((r) => filter === 'active' || r.request.status === filter);
  if (nurseView) list = list.filter((r) => r.request.requestedBy === me || r.request.responderId === me);
  const selected = list.find((r) => r.request.id === selectedId) ?? list[0];
  const responders = useMemo(() => (selected && !nurseView ? rankResponders(selected.request, data) : []), [selected, data, nurseView]);
  const patientOf = (id: string) => data.patients.find((p) => p.id === id);

  return (
    <>
      <PageHeader
        title={nurseView ? 'Ask for help' : 'Help requests'}
        subtitle={nurseView ? 'Send a request. The supervisor sees every request in one queue and assigns a qualified nurse.' : 'Every request in one queue, ordered by urgency, waiting time and patient acuity. You decide who responds.'}
        actions={<button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> {nurseView ? 'Ask for help' : 'New request'}</button>}
      />
      <div className="segmented" role="tablist" aria-label="Filter requests">
        {(['active', 'open', 'assigned', 'resolved'] as Filter[]).map((f) => (
          <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}>
            {f === 'active' ? 'All active' : f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>
      <div className="grid-main-side" style={{ gridTemplateColumns: nurseView ? '1fr' : undefined }}>
        <Panel title={`Queue (${list.length})`}>
          {list.length === 0 ? (
            <EmptyState icon={<BellRing size={28} />} title="No requests here">{filter === 'resolved' ? 'Resolved requests will appear here.' : 'When a nurse asks for help it appears here instantly.'}</EmptyState>
          ) : (
            <div className="stack">
              {list.map((r, i) => {
                const p = patientOf(r.request.patientId);
                return (
                  <button key={r.request.id} className={`req-card req-${r.request.type} ${r.request.status === 'resolved' ? 'req-resolved' : ''} ${selected?.request.id === r.request.id ? 'selected' : ''}`} onClick={() => setSelectedId(r.request.id)}>
                    <div className="row spread wrap">
                      <div className="row wrap">
                        {filter !== 'resolved' && <span className="num xs muted">#{i + 1}</span>}
                        <RequestTypeTag type={r.request.type} />
                        <strong className="small">{p?.bed} · {p?.label}</strong>
                      </div>
                      <Tag tone={r.request.status === 'open' ? 'amber' : r.request.status === 'assigned' ? 'blue' : 'green'}>
                        {r.request.status === 'open' ? `Waiting ${r.waitingMinutes} min` : r.request.status === 'assigned' ? `${staff(r.request.responderId)?.name} responding` : 'Resolved'}
                      </Tag>
                    </div>
                    <span className="small">{r.request.description}</span>
                    <span className="xs muted">
                      <MapPin size={12} style={{ verticalAlign: -2 }} /> {p?.bed} · asked by {staff(r.request.requestedBy)?.name} at {fmtTime(r.request.createdAt)}
                      {r.request.requiredSkill && ` · needs ${SKILL_LABEL[r.request.requiredSkill]}`}
                    </span>
                    {nurseView && r.request.status === 'assigned' && r.request.responderId === me && (
                      <span className="row" onClick={(e) => e.stopPropagation()}>
                        <button className="btn btn-secondary btn-sm" onClick={() => act((d) => resolveRequest(d, r.request.id, actor), 'Request marked resolved.')}><CheckCircle2 size={15} /> Mark resolved</button>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </Panel>

        {!nurseView && (
          <Panel title="Who can respond?">
            {!selected ? (
              <EmptyState icon={<BellRing size={26} />} title="Select a request" />
            ) : selected.request.status === 'resolved' ? (
              <Notice tone="green">Resolved at {fmtTime(selected.request.resolvedAt ?? data.now)} by {staff(selected.request.responderId)?.name ?? '—'}.</Notice>
            ) : (
              <div className="stack">
                <div>
                  <h3 className="small">Why it is #{list.findIndex((x) => x.request.id === selected.request.id) + 1}</h3>
                  <p className="xs muted">{selected.reasons.join(' · ')} = <strong className="num">{selected.score}</strong></p>
                </div>
                {selected.request.status === 'assigned' && (
                  <Notice tone="blue">
                    {staff(selected.request.responderId)?.name} is responding.
                    <div style={{ marginTop: 8 }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => act((d) => resolveRequest(d, selected.request.id, actor), 'Request resolved. Responder is available again.')}>
                        <CheckCircle2 size={15} /> Mark resolved
                      </button>
                    </div>
                  </Notice>
                )}
                {responders.map((o) => {
                  const n = staff(o.nurseId);
                  return (
                    <div key={o.nurseId} className="responder">
                      <div>
                        <NurseChip nurse={n} small />
                        <div className="xs muted" style={{ marginTop: 4 }}>{o.distance} m away · {o.eligible ? 'eligible' : o.blockers.join(', ')}</div>
                        <div className="xs" style={{ marginTop: 2, color: o.impact[0].startsWith('Leaves') ? 'var(--amber-700)' : 'var(--text-2)' }}>If pulled away: {o.impact.join('; ')}</div>
                      </div>
                      <div className="stack" style={{ gap: 6, alignItems: 'flex-end' }}>
                        <BandTag band={bandFor(o.loadPercent)} percent={o.loadPercent} />
                        <button className="btn btn-primary btn-sm" disabled={!o.eligible || selected.request.status !== 'open'} onClick={() => setConfirm({ requestId: selected.request.id, nurseId: o.nurseId })}>Assign</button>
                      </div>
                    </div>
                  );
                })}
                <p className="xs muted">Ranking: lower workload, closer to the bed, and fewer high-acuity patients of their own rank higher. The supervisor makes the final choice.</p>
              </div>
            )}
          </Panel>
        )}
      </div>
      {creating && <NewRequestForm onClose={() => setCreating(false)} defaultNurseId={me} myOnly={nurseView} />}
      {confirm && (
        <ConfirmDialog
          title="Send this nurse?"
          body={<p>{staff(confirm.nurseId)?.name} will be marked busy and shown as responding. Their own patients remain assigned to them — arrange cover if needed.</p>}
          confirmLabel="Assign responder"
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            act((d) => assignResponder(d, confirm.requestId, confirm.nurseId, actor), `${staff(confirm.nurseId)?.name} assigned.`);
            // Keep the request selected even though the queue re-sorts.
            setSelectedId(confirm.requestId);
            setConfirm(null);
          }}
        />
      )}
    </>
  );
}
