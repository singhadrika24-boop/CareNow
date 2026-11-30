import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useCareNow } from '../../store/useCareNow';
import type { CareData } from '../../domain/types';
import { Notice, PageHeader, Panel, Tag } from '../../components/ui';
import { SCENARIOS, scenarioById } from '../../engine/simulation';
import { buildWardBriefing } from '../../engine/handover';
import { wardWorkload, imbalance } from '../../engine/workload';
import { fmtTime } from '../../engine/time';
import { NURSE_HEX } from '../ward/wardModel';
import WardView from '../ward/WardView';

function metrics(d: CareData) {
  const b = buildWardBriefing(d);
  const loads = wardWorkload(d);
  return {
    'Highest nurse workload': `${Math.max(...loads.map((l) => l.percent))}%`,
    'Workload spread (points)': imbalance(loads, d.nurses),
    'Nurses over 100%': loads.filter((l) => l.percent > 100).length,
    'Open help requests': b.unresolvedRequests,
    'Open tasks': b.openTasks,
    'Overdue tasks': b.overdueTasks,
    'Interrupted tasks': d.tasks.filter((t) => t.status === 'interrupted').length,
    'Patients without available nurse': d.patients.filter((p) => p.status === 'active' && (!p.assignedNurseId || d.nurses.find((n) => n.id === p.assignedNurseId)?.status === 'unavailable')).length,
    'Missing handover items': b.missingItems,
  } as Record<string, string | number>;
}

export default function SimulatorPage() {
  const data = useCareNow((s) => s.data);
  const sim = useCareNow((s) => s.sim);
  const loadScenario = useCareNow((s) => s.loadScenario);
  const nextEvent = useCareNow((s) => s.nextEvent);
  const setPlaying = useCareNow((s) => s.setPlaying);
  const scenario = scenarioById(sim.scenarioId);
  const [selected, setSelected] = useState<string | null>(null);
  const started = sim.baseline !== null;
  const finished = sim.applied >= scenario.events.length;
  const lastEvent = scenario.events[sim.applied - 1];

  // Auto-play: one event every 6 seconds; the interval is cleared on pause/unmount.
  useEffect(() => {
    if (!sim.playing) return;
    const id = setInterval(() => nextEvent(), 6000);
    return () => clearInterval(id);
  }, [sim.playing, nextEvent]);

  const chartData = useMemo(() => data.history.map((h, i) => ({ step: i === 0 ? 'Start' : `${i}. ${fmtTime(h.at)}`, ...h.loads })), [data.history]);
  const nurseIds = useMemo(() => [...new Set(data.history.flatMap((h) => Object.keys(h.loads)))], [data.history]);
  const before = useMemo(() => (sim.baseline ? metrics(sim.baseline) : null), [sim.baseline]);
  const after = useMemo(() => metrics(data), [data]);
  const name = (id: string) => [...data.nurses, ...data.incomingNurses].find((n) => n.id === id)?.name ?? id;

  return (
    <>
      <PageHeader
        title="Shift simulator"
        subtitle="Replay a busy shift on synthetic data and watch every screen react. Events change the same live data the rest of CareNow uses."
        actions={<Tag tone="uncertain">Synthetic simulation · not real outcomes</Tag>}
      />
      <Panel>
        <div className="row wrap spread">
          <div className="row wrap">
            <label htmlFor="scn" className="small" style={{ fontWeight: 600 }}>Scenario</label>
            <select id="scn" className="select" style={{ width: 'auto' }} value={sim.scenarioId} onChange={(e) => loadScenario(e.target.value)}>
              {SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <span className="small muted">{scenario.summary}</span>
          </div>
          <div className="row wrap">
            <button className="btn btn-secondary" onClick={() => loadScenario(sim.scenarioId)}><RotateCcw size={16} /> {started ? 'Reset' : 'Load scenario'}</button>
            {sim.playing ? (
              <button className="btn btn-secondary" onClick={() => setPlaying(false)}><Pause size={16} /> Pause</button>
            ) : (
              <button className="btn btn-teal" disabled={finished} onClick={() => { if (!started) loadScenario(sim.scenarioId); setPlaying(true); }}><Play size={16} /> {started && sim.applied > 0 ? 'Resume' : 'Start'}</button>
            )}
            <button className="btn btn-primary" disabled={finished} onClick={() => { if (!started) loadScenario(sim.scenarioId); nextEvent(); }}><SkipForward size={16} /> Next event</button>
          </div>
        </div>
      </Panel>

      {lastEvent ? (
        <Notice tone="teal">
          <strong>Event {sim.applied} · {fmtTime(lastEvent.at)} — {lastEvent.title}.</strong> {lastEvent.narrative}{' '}
          <Link to={lastEvent.watch.path}>See it in {lastEvent.watch.label} →</Link>
        </Notice>
      ) : (
        <Notice tone="grey">{started ? 'Scenario loaded at 16:30. Press Start or Next event.' : 'Press Start to load the scenario and begin. All data is synthetic.'}</Notice>
      )}

      <div className="grid-main-side">
        <div className="stack" style={{ gap: 20 }}>
          <Panel title="Workload over the shift (% of prototype capacity)">
            {chartData.length < 2 ? (
              <p className="small muted">The chart fills in as events happen.</p>
            ) : (
              <div style={{ height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#e3e9ef" vertical={false} />
                    <XAxis dataKey="step" tick={{ fontSize: 12, fill: '#4f6073' }} interval={0} angle={-15} textAnchor="end" height={48} />
                    <YAxis tick={{ fontSize: 12, fill: '#4f6073' }} domain={[0, 'dataMax + 10']} unit="%" width={48} />
                    <Tooltip formatter={(v, n) => [`${v}%`, name(String(n))]} />
                    <Legend formatter={(v) => name(String(v))} wrapperStyle={{ fontSize: 13 }} />
                    <ReferenceLine y={100} stroke="#56626f" strokeDasharray="4 4" label={{ value: '100% capacity', fontSize: 11, fill: '#56626f', position: 'insideTopLeft' }} />
                    {nurseIds.map((id, i) => <Line key={id} type="monotone" dataKey={id} stroke={NURSE_HEX[i % NURSE_HEX.length]} strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} connectNulls />)}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Panel>
          <Panel title="Live ward">
            <WardView selectedPatientId={selected} onSelectPatient={setSelected} initialMode="workload" />
          </Panel>
        </div>
        <div className="stack" style={{ gap: 20 }}>
          <Panel title="Events" flush>
            <ol className="event-list">
              {scenario.events.map((ev, i) => (
                <li key={ev.id} className={i < sim.applied ? 'done' : i === sim.applied && started ? 'current' : ''}>
                  <span className="event-num">{i + 1}</span>
                  <div><strong className="small">{ev.title}</strong><div className="xs muted">{fmtTime(ev.at)}</div></div>
                </li>
              ))}
            </ol>
          </Panel>
          <Panel title="Before → now" flush>
            <table className="table compare-table">
              <thead><tr><th>Measure</th><th>Start</th><th>Now</th></tr></thead>
              <tbody>
                {Object.keys(after).map((k) => {
                  const b = before?.[k];
                  const a = after[k];
                  const num = (v: string | number | undefined) => (typeof v === 'number' ? v : Number.parseFloat(String(v)));
                  const cls = b === undefined ? '' : num(a) > num(b) ? 'up' : num(a) < num(b) ? 'down' : '';
                  return <tr key={k}><td className="small">{k}</td><td className="num small">{b ?? '—'}</td><td className={`num small ${cls}`}>{a}</td></tr>;
                })}
              </tbody>
            </table>
          </Panel>
          {finished && (
            <Notice tone="blue">Simulation finished. Continue in <Link to="/supervisor/transition">Shift transition</Link> to acknowledge items and transfer ownership — or approve a suggestion in <Link to="/supervisor/assign">Assignments</Link> and watch the chart change.</Notice>
          )}
        </div>
      </div>
    </>
  );
}
