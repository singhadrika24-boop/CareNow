import { useEffect, useState } from 'react';
import { Html } from '@react-three/drei';
import type { CareData } from '../../../domain/types';
import { BEDS, spotFor } from '../../../data/layout';
import { Room } from './Room';
import { BedBay } from './BedBay';
import { Station } from './Station';
import { NurseFigure } from './NurseFigure';
import { COLORS } from './materials';
import { bedViews, NURSE_HEX, type WardMode } from '../wardModel';

export interface WardSceneProps {
  data: CareData;
  mode: WardMode;
  selectedPatientId: string | null;
  onSelectPatient?: (id: string) => void;
  /** Html labels can be turned off when only the 3D geometry is needed. */
  labels?: boolean;
  animate?: boolean;
  /** Presentation export style: stronger status rings and floor contrast. */
  emphasis?: boolean;
  hideRings?: boolean;
}

export function WardScene({ data, mode, selectedPatientId, onSelectPatient, labels = true, animate = true, emphasis = false, hideRings = false }: WardSceneProps) {
  const views = bedViews(data, mode);
  // drei <Html> overlays created before the canvas is attached can fail to mount,
  // so labels render one commit after the scene mounts.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const showLabels = labels && mounted;
  // Offset staff standing at the same spot so figures do not overlap.
  const occupancy = new Map<string, number>();
  return (
    <group>
      <Room floor={emphasis ? '#bfc4bd' : undefined} />
      <Station />
      {BEDS.map((spot, i) => {
        const v = views[i];
        const p = data.patients.find((x) => x.id === v.patientId);
        const last = p?.vitals[p.vitals.length - 1];
        return (
          <group key={spot.bed}>
            <BedBay
              position={[spot.x, 0, spot.z]}
              rotation={spot.rotation}
              occupied={!!p}
              skinIndex={i}
              ventilated={!!p?.ventilated}
              infusions={p ? Math.min(3, p.ivLines) : 0}
              monitor={last ? { hr: last.hr, spo2: last.spo2, sbp: last.sbp, rr: last.rr, alarm: p?.trend === 'worsening' } : null}
              ringColor={v.color}
              ringStrength={v.strength}
              selected={!!p && p.id === selectedPatientId}
              isolation={spot.bay === 'Isolation'}
              onSelect={p && onSelectPatient ? () => onSelectPatient(p.id) : undefined}
              animate={animate}
              emphasis={emphasis}
              hideRing={hideRings}
            />
            {showLabels && (
              <Html position={[spot.x, 2.3, spot.z]} center zIndexRange={[10, 0]}>
                <div className={`bed-label ${p && p.id === selectedPatientId ? 'sel' : ''}`} onClick={() => p && onSelectPatient?.(p.id)}>
                  {v.request && <span className={`pin ${v.request.type === 'emergency' ? '' : v.request.type === 'routine' ? 'routine' : 'urgent'}`} style={{ marginRight: 5 }}>! {v.request.text}</span>}
                  <span className="dot" style={{ background: v.color }} />
                  <strong>{v.label}</strong>
                  {p && p.id === selectedPatientId && <div style={{ fontSize: 11, color: '#4f6073' }}>{v.sub}</div>}
                </div>
              </Html>
            )}
          </group>
        );
      })}
      {data.nurses.map((n, i) => {
        const base = spotFor(n.location);
        const count = occupancy.get(n.location) ?? 0;
        occupancy.set(n.location, count + 1);
        const atStation = n.location === 'station';
        const bedSpot = BEDS.find((b) => b.bed === n.location);
        const side = bedSpot && bedSpot.z > 0 ? -1 : 1;
        const pos: [number, number, number] = atStation
          ? [-2.2 + count * 1.4, 0, 1.6 * (count % 2 === 0 ? 1 : -1)]
          : bedSpot?.bay === 'Isolation'
            ? [base.x - 1.6, 0, base.z + 0.8 + count * 0.6]
            : [base.x + 1.05 - count * 2.1, 0, base.z + side * 0.9];
        const color = mode === 'assignment' ? NURSE_HEX[i % NURSE_HEX.length] : n.role === 'charge' ? COLORS.scrubsCharge : COLORS.scrubs;
        return (
          <group key={n.id}>
            <NurseFigure position={pos} color={color} dimmed={n.status === 'unavailable'} skin={COLORS.skin[(i + 2) % COLORS.skin.length]} animate={animate} />
            {showLabels && (
              <Html position={[pos[0], 2.0, pos[2]]} center zIndexRange={[9, 0]}>
                <div className="bed-label" style={{ padding: '1px 6px', fontSize: 11 }} title={n.name}>
                  {n.initials}{n.status === 'unavailable' ? ' · away' : ''}
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}
