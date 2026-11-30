import type { CareData } from '../../domain/types';
import { BEDS } from '../../data/layout';
import { bedViews, type WardMode } from './wardModel';

/** Accessible 2D floor plan — same data and colour rules as the 3D view. */
export default function Ward2D({ data, mode, selectedPatientId, onSelectPatient }: { data: CareData; mode: WardMode; selectedPatientId: string | null; onSelectPatient: (id: string) => void }) {
  const views = bedViews(data, mode);
  const tile = (bed: string, extra = '') => {
    const i = BEDS.findIndex((b) => b.bed === bed);
    const v = views[i];
    const p = data.patients.find((x) => x.id === v.patientId);
    if (!p) {
      return (
        <div key={bed} className={`bed-tile empty ${extra}`} aria-label={`${bed} empty`}>
          <strong>{bed}</strong>
          <span className="xs">Empty bed</span>
        </div>
      );
    }
    return (
      <button key={bed} className={`bed-tile ${extra} ${p.id === selectedPatientId ? 'selected' : ''}`} style={{ borderTopColor: v.color }} onClick={() => onSelectPatient(p.id)} aria-pressed={p.id === selectedPatientId}>
        <span className="row spread"><strong>{v.label}</strong>{v.request && <span className="pin" style={{ fontSize: 10 }}>! {v.request.text}</span>}</span>
        <span className="small">{p.label}</span>
        <span className="xs muted">{v.sub}</span>
      </button>
    );
  };
  return (
    <div className="ward-2d" role="group" aria-label="Ward floor plan">
      {['B1', 'B2', 'B3', 'B4'].map((b) => tile(b))}
      {tile('B9', 'iso-tile')}
      <div className="station-tile">Nursing station</div>
      {['B5', 'B6', 'B7', 'B8'].map((b) => tile(b))}
    </div>
  );
}
