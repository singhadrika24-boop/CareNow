import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { Box, Map as MapIcon } from 'lucide-react';
import { useCareNow } from '../../store/useCareNow';
import Ward2D from './Ward2D';
import { legendFor, MODE_LABEL, type WardMode } from './wardModel';
import type { CameraPreset } from './Ward3D';

const Ward3D = lazy(() => import('./Ward3D'));

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const MODES: WardMode[] = ['acuity', 'workload', 'assignment', 'requests', 'handover'];
const PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'station', label: 'Station' },
  { id: 'north', label: 'Beds 1–4' },
  { id: 'south', label: 'Beds 5–8' },
  { id: 'isolation', label: 'Bed 9' },
];

export default function WardView({ selectedPatientId, onSelectPatient, initialMode = 'acuity' }: { selectedPatientId: string | null; onSelectPatient: (id: string) => void; initialMode?: WardMode }) {
  const data = useCareNow((s) => s.data);
  const [mode, setMode] = useState<WardMode>(initialMode);
  const [view, setView] = useState<'3d' | '2d'>(() => (hasWebGL() ? '3d' : '2d'));
  const [preset, setPreset] = useState<CameraPreset>('overview');

  const select = (id: string) => {
    onSelectPatient(id);
    if (view === '3d') setPreset('patient');
  };
  const fallback2d = <Ward2D data={data} mode={mode} selectedPatientId={selectedPatientId} onSelectPatient={onSelectPatient} />;

  return (
    <div className="stack">
      <div className="row wrap spread">
        <div className="segmented" role="group" aria-label="Colour beds by">
          {MODES.map((m) => (
            <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{MODE_LABEL[m]}</button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="View type">
          <button aria-pressed={view === '3d'} onClick={() => setView('3d')} disabled={!hasWebGL()}><Box size={13} style={{ verticalAlign: -2 }} /> 3D ward</button>
          <button aria-pressed={view === '2d'} onClick={() => setView('2d')}><MapIcon size={13} style={{ verticalAlign: -2 }} /> 2D plan</button>
        </div>
      </div>
      {view === '3d' ? (
        <div className="ward-3d" data-testid="ward-3d">
          <SceneBoundary fallback={<div style={{ padding: 16 }}>{fallback2d}</div>}>
            <Suspense fallback={<div className="skeleton" style={{ position: 'absolute', inset: 0 }} aria-label="Loading 3D ward" />}>
              <Ward3D data={data} mode={mode} selectedPatientId={selectedPatientId} onSelectPatient={select} preset={preset} />
            </Suspense>
          </SceneBoundary>
          <div className="ward-toolbar">
            <div className="segmented" role="group" aria-label="Camera">
              {PRESETS.map((p) => (
                <button key={p.id} aria-pressed={preset === p.id} onClick={() => setPreset(p.id)}>{p.label}</button>
              ))}
            </div>
            <span className="xs" style={{ background: 'rgba(255,255,255,.9)', padding: '4px 8px', borderRadius: 4, alignSelf: 'center' }}>Drag to rotate · right-drag to pan · scroll to zoom · click a bed</span>
          </div>
          <div className="ward-legend" aria-label="Legend">
            {legendFor(mode, data).map((l) => (
              <span key={l.label}><span className="legend-swatch" style={{ background: l.color }} />{l.label}</span>
            ))}
          </div>
        </div>
      ) : (
        <>
          {fallback2d}
          <div className="row wrap xs muted" style={{ gap: 12 }}>
            {legendFor(mode, data).map((l) => (
              <span key={l.label}><span className="legend-swatch" style={{ background: l.color }} />{l.label}</span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
