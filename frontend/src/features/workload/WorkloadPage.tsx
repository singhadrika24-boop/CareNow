import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Info, TrendingDown, TrendingUp } from 'lucide-react';
import { useCareNow } from '../../store/useCareNow';
import { BandTag, LoadMeter, Notice, PageHeader, Panel, Tag } from '../../components/ui';
import { NurseChip, STATUS_LABEL, useWorkloads } from '../../components/clinical';
import { CAPACITY_POINTS, explainChange, imbalance, nurseWorkload, WEIGHTS } from '../../engine/workload';

function SameCountCallout() {
  const data = useCareNow((s) => s.data);
  const loads = useWorkloads();
  const pair = useMemo(() => {
    let best: { a: string; b: string; ratio: number; count: number } | null = null;
    for (const a of loads) for (const b of loads) {
      if (a.nurseId >= b.nurseId || a.patientIds.length !== b.patientIds.length || !a.patientIds.length) continue;
      const [hi, lo] = a.percent >= b.percent ? [a, b] : [b, a];
      const ratio = hi.percent / Math.max(lo.percent, 1);
      if (!best || ratio > best.ratio) best = { a: hi.nurseId, b: lo.nurseId, ratio, count: a.patientIds.length };
    }
    return best;
  }, [loads]);
  if (!pair || pair.ratio < 1.5) return null;
  const name = (id: string) => data.nurses.find((n) => n.id === id)?.name;
  return (
    <Notice tone="teal">
      <strong>{name(pair.a)}</strong> and <strong>{name(pair.b)}</strong> both have {pair.count} patients — but {name(pair.a)}’s workload is <strong>{pair.ratio.toFixed(1)}×</strong> higher. Patient count alone would show them as equal.
    </Notice>
  );
}

export default function WorkloadPage() {
  const data = useCareNow((s) => s.data);
  const previous = useCareNow((s) => s.previous);
  const loads = useWorkloads();
  const [selectedId, setSelectedId] = useState(loads[0]?.nurseId ?? '');
  const selected = loads.find((l) => l.nurseId === selectedId) ?? loads[0];
  const nurse = data.nurses.find((n) => n.id === selected?.nurseId);

  const change = useMemo(() => {
    if (!previous || !nurse) return [];
    const prevNurse = previous.nurses.find((n) => n.id === nurse.id);
    if (!prevNurse) return [];
    return explainChange(nurseWorkload(prevNurse, previous), nurseWorkload(nurse, data));
  }, [previous, nurse, data]);

  const byPatient = useMemo(() => {
    if (!selected) return [];
    const groups = new Map<string, { label: string; points: number; items: { label: string; points: number }[] }>();
    for (const c of selected.contributions) {
      const key = c.patientId ?? 'nurse';
      const p = data.patients.find((x) => x.id === c.patientId);
      const g = groups.get(key) ?? { label: p ? `${p.bed} · ${p.label}` : 'Nurse-level factors', points: 0, items: [] };
      g.points += c.points;
      g.items.push({ label: c.label, points: c.points });
      groups.set(key, g);
    }
    return [...groups.values()].map((g) => ({ ...g, points: Math.round(g.points * 10) / 10 }));
  }, [selected, data.patients]);

  if (!selected || !nurse) return <PageHeader title="Nursing workload" subtitle="No staff on shift." />;
  const maxFactor = Math.max(...selected.topFactors.map((f) => f.points), 1);

  return (
    <>
      <PageHeader
        title="Nursing workload"
        subtitle="Estimated from patient needs, open tasks and interruptions — not from patient count."
        actions={<Tag tone="uncertain">Prototype model · not clinically validated</Tag>}
      />
      <SameCountCallout />
      <div className="nurse-cards" role="list">
        {loads.map((l) => {
          const n = data.nurses.find((x) => x.id === l.nurseId)!;
          return (
            <button key={l.nurseId} role="listitem" className={`nurse-card ${l.nurseId === selected.nurseId ? 'selected' : ''}`} onClick={() => setSelectedId(l.nurseId)} aria-pressed={l.nurseId === selected.nurseId}>
              <div className="row spread"><NurseChip nurse={n} /><Tag tone={STATUS_LABEL[n.status].tone}>{STATUS_LABEL[n.status].text}</Tag></div>
              <div className="row spread"><span className="small muted">{l.patientIds.length} patients</span><BandTag band={l.band} percent={l.percent} /></div>
              <LoadMeter percent={l.percent} band={l.band} label={`${n.name} workload`} />
              <span className="xs muted">Top factor: {l.topFactors[0]?.label ?? '—'} · confidence {l.confidence}</span>
            </button>
          );
        })}
      </div>
      <p className="xs muted">Spread between busiest and least busy available nurse: <strong className="num">{imbalance(loads, data.nurses)} points</strong>. 100% = prototype capacity of {CAPACITY_POINTS} points per shift.</p>

      <div className="grid-2">
        <Panel title={`Why ${nurse.name} is at ${selected.percent}%`}>
          <div className="stack">
            <ul className="factor-list">
              {selected.topFactors.map((f) => (
                <li key={f.label}>
                  <span>{f.label}</span>
                  <span className="num small"><strong>{f.points}</strong> pts</span>
                  <span className="factor-bar"><span style={{ width: `${(f.points / maxFactor) * 100}%` }} /></span>
                </li>
              ))}
            </ul>
            {selected.confidence !== 'high' && (
              <Notice tone="amber">
                <strong>Confidence: {selected.confidence}.</strong> {selected.uncertaintyReasons.join('; ')}.
              </Notice>
            )}
            {change.length > 0 && (
              <div>
                <h3 className="small" style={{ marginBottom: 6 }}>What changed since the last update</h3>
                <ul className="stack small" style={{ listStyle: 'none', padding: 0, margin: 0, gap: 4 }}>
                  {change.map((c) => (
                    <li key={c.label} className="row">
                      {c.delta > 0 ? <TrendingUp size={15} color="var(--red-700)" /> : <TrendingDown size={15} color="var(--green-700)" />}
                      <span className="grow">{c.label}</span>
                      <span className="num">{c.delta > 0 ? '+' : ''}{c.delta} pts</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(selected.band === 'high' || selected.band === 'critical') && (
              <Link to="/supervisor/assign" className="btn btn-primary">See safe rebalancing options</Link>
            )}
          </div>
        </Panel>
        <Panel title="Full breakdown" flush>
          <div className="table-scroll">
            <table className="table">
              <thead><tr><th>Source</th><th style={{ textAlign: 'right' }}>Points</th></tr></thead>
              <tbody>
                {byPatient.map((g) => (
                  <tr key={g.label}>
                    <td>
                      <strong className="small">{g.label}</strong>
                      <div className="xs muted">{g.items.map((i) => `${i.label} (${i.points})`).join(' · ')}</div>
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}><strong>{g.points}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <Panel title={<div className="row"><Info size={16} /><h2>How the score is calculated</h2></div>}>
        <div className="stack small">
          <p>
            Each patient adds points for <strong>acuity</strong>, <strong>monitoring frequency</strong>, <strong>IV lines and infusions</strong>, <strong>ventilation</strong>, <strong>medicines due</strong>, <strong>mobility</strong>, <strong>confusion or agitation</strong>, <strong>isolation</strong> and <strong>family communication</strong>.
            Each open task adds {WEIGHTS.perOpenTask} points (+{WEIGHTS.timeCriticalTask} if time-critical, +{WEIGHTS.overdueTask} if overdue). Interruptions add {WEIGHTS.perInterruption} each (max {WEIGHTS.maxInterruptionPoints}).
            Nurses with under 1 year of ICU experience get a ×{WEIGHTS.noviceMultiplier} adjustment, and charge nurses carry {WEIGHTS.chargeCoordination} points of coordination work.
          </p>
          <p className="muted">
            The factor categories follow published ICU workload instruments such as the Nursing Activities Score [Miranda 2003], and research showing workload per nurse is a better signal than patients per nurse [Margadant 2020].
            The point values are hackathon assumptions — they are shown so a hospital can review and change them. This is not a validated clinical score.
          </p>
          <div className="row wrap">
            <Tag tone="normal">0–60% Normal</Tag><Tag tone="moderate">61–85% Moderate</Tag><Tag tone="elevated">86–100% Elevated</Tag><Tag tone="high">101–115% High</Tag><Tag tone="critical">over 115% Unsafe</Tag>
          </div>
        </div>
      </Panel>
    </>
  );
}
