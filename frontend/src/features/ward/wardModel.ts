import type { CareData } from '../../domain/types';
import { BEDS } from '../../data/layout';
import { BAND_LABEL, bandFor, wardWorkload } from '../../engine/workload';
import { buildPatientHandover } from '../../engine/handover';
import { REQUEST_RULES } from '../../engine/priority';

export type WardMode = 'acuity' | 'workload' | 'assignment' | 'requests' | 'handover';

export const MODE_LABEL: Record<WardMode, string> = {
  acuity: 'Patient acuity',
  workload: 'Nurse workload',
  assignment: 'Nurse assignment',
  requests: 'Help requests',
  handover: 'Handover status',
};

export const STATUS_HEX = {
  green: '#3f9a63',
  blue: '#4a83c7',
  amber: '#e0a127',
  orange: '#d9732e',
  red: '#c8372d',
  grey: '#a5b0bb',
};

/** Categorical colours for identifying nurses (not status colours). */
export const NURSE_HEX = ['#0f7f7c', '#5b5fc7', '#a3458f', '#8a6a2f', '#2f7bbf', '#6b8e23', '#b55d3a', '#4f6b7a'];

const BAND_HEX = { normal: STATUS_HEX.green, moderate: STATUS_HEX.blue, elevated: STATUS_HEX.amber, high: STATUS_HEX.orange, critical: STATUS_HEX.red };
const ACUITY_HEX = { 1: STATUS_HEX.green, 2: STATUS_HEX.blue, 3: STATUS_HEX.amber, 4: STATUS_HEX.red } as const;

export interface BedView {
  bed: string;
  patientId: string | null;
  color: string;
  strength: number;
  label: string;
  sub: string;
  request?: { type: keyof typeof REQUEST_RULES; text: string };
}

export function legendFor(mode: WardMode, data: CareData): { color: string; label: string }[] {
  switch (mode) {
    case 'acuity':
      return [
        { color: ACUITY_HEX[1], label: 'A1 Stable' },
        { color: ACUITY_HEX[2], label: 'A2 Moderate' },
        { color: ACUITY_HEX[3], label: 'A3 High' },
        { color: ACUITY_HEX[4], label: 'A4 Critical' },
      ];
    case 'workload':
      return (['normal', 'moderate', 'elevated', 'high', 'critical'] as const).map((b) => ({ color: BAND_HEX[b], label: `${BAND_LABEL[b]} (assigned nurse)` }));
    case 'assignment':
      return data.nurses.map((n, i) => ({ color: NURSE_HEX[i % NURSE_HEX.length], label: n.name }));
    case 'requests':
      return [
        { color: STATUS_HEX.red, label: 'Emergency' },
        { color: STATUS_HEX.orange, label: 'Urgent' },
        { color: STATUS_HEX.amber, label: 'Time-critical' },
        { color: STATUS_HEX.blue, label: 'Routine' },
        { color: STATUS_HEX.grey, label: 'No request' },
      ];
    case 'handover':
      return [
        { color: STATUS_HEX.green, label: 'All acknowledged' },
        { color: STATUS_HEX.amber, label: 'Items to acknowledge' },
        { color: STATUS_HEX.red, label: 'Missing information to resolve' },
      ];
  }
}

export function bedViews(data: CareData, mode: WardMode): BedView[] {
  const loads = wardWorkload(data);
  const acked = new Set(data.transition.acks.map((a) => a.itemId));
  return BEDS.map(({ bed }) => {
    const p = data.patients.find((x) => x.bed === bed && x.status === 'active');
    if (!p) return { bed, patientId: null, color: '#c9d1d8', strength: 0.05, label: bed, sub: 'Empty bed' };
    const nurseIdx = data.nurses.findIndex((n) => n.id === p.assignedNurseId);
    const nurse = data.nurses[nurseIdx];
    const req = data.requests.filter((r) => r.patientId === p.id && r.status !== 'resolved').sort((a, b) => REQUEST_RULES[b.type].base - REQUEST_RULES[a.type].base)[0];
    const reqView = req ? { type: req.type, text: REQUEST_RULES[req.type].label } : undefined;
    const base = { bed, patientId: p.id, request: reqView };
    switch (mode) {
      case 'acuity':
        return { ...base, color: ACUITY_HEX[p.acuity], strength: p.acuity >= 3 ? 0.7 : 0.35, label: `${bed} · A${p.acuity}`, sub: p.trend === 'worsening' ? 'Worsening' : p.problem };
      case 'workload': {
        const w = loads.find((l) => l.nurseId === p.assignedNurseId);
        if (!w || !nurse) return { ...base, color: STATUS_HEX.grey, strength: 0.6, label: `${bed} · no nurse`, sub: 'Unassigned' };
        const band = bandFor(w.percent);
        return { ...base, color: BAND_HEX[band], strength: band === 'critical' || band === 'high' ? 0.8 : 0.4, label: `${bed} · ${nurse.initials} ${w.percent}%`, sub: BAND_LABEL[band] };
      }
      case 'assignment':
        return nurse
          ? { ...base, color: NURSE_HEX[nurseIdx % NURSE_HEX.length], strength: 0.5, label: `${bed} · ${nurse.initials}`, sub: nurse.status === 'unavailable' ? `${nurse.name} (unavailable)` : nurse.name }
          : { ...base, color: STATUS_HEX.grey, strength: 0.6, label: `${bed} · —`, sub: 'Unassigned' };
      case 'requests': {
        const colorByType = { emergency: STATUS_HEX.red, urgent: STATUS_HEX.orange, 'time-critical': STATUS_HEX.amber, routine: STATUS_HEX.blue } as const;
        return req
          ? { ...base, color: colorByType[req.type], strength: 0.9, label: `${bed} · ${REQUEST_RULES[req.type].label}`, sub: req.status === 'assigned' ? 'Responder on the way' : 'Waiting for responder' }
          : { ...base, color: STATUS_HEX.grey, strength: 0.15, label: bed, sub: 'No open request' };
      }
      case 'handover': {
        const h = buildPatientHandover(p.id, data);
        const pending = h.ackRequired.filter((id) => !acked.has(id)).length;
        // Once every item (including flagged gaps) is acknowledged, the bed is ready (green).
        const color = pending === 0 ? STATUS_HEX.green : h.missingCount > 0 ? STATUS_HEX.red : STATUS_HEX.amber;
        return { ...base, color, strength: 0.55, label: `${bed} · ${pending} to ack`, sub: pending === 0 ? 'Acknowledged' : h.missingCount ? `${h.missingCount} missing item(s)` : 'Waiting for acknowledgement' };
      }
    }
  });
}
