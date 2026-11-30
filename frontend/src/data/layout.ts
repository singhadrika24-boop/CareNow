// Physical layout of the synthetic 9-bed ICU (metres). Shared by the 3D scene,
// the 2D fallback map and the proximity factor in responder ranking.

export interface BedSpot {
  bed: string;
  x: number;
  z: number;
  /** Rotation (radians) so the head of the bed is against the wall. */
  rotation: number;
  bay: 'North' | 'South' | 'Isolation';
}

export const BEDS: BedSpot[] = [
  { bed: 'B1', x: -7.5, z: -5.6, rotation: 0, bay: 'North' },
  { bed: 'B2', x: -2.5, z: -5.6, rotation: 0, bay: 'North' },
  { bed: 'B3', x: 2.5, z: -5.6, rotation: 0, bay: 'North' },
  { bed: 'B4', x: 7.5, z: -5.6, rotation: 0, bay: 'North' },
  { bed: 'B5', x: -7.5, z: 5.6, rotation: Math.PI, bay: 'South' },
  { bed: 'B6', x: -2.5, z: 5.6, rotation: Math.PI, bay: 'South' },
  { bed: 'B7', x: 2.5, z: 5.6, rotation: Math.PI, bay: 'South' },
  { bed: 'B8', x: 7.5, z: 5.6, rotation: Math.PI, bay: 'South' },
  { bed: 'B9', x: 14.2, z: 0, rotation: -Math.PI / 2, bay: 'Isolation' },
];

export const STATION = { x: 0, z: 0 };

export function spotFor(location: string): { x: number; z: number } {
  if (location === 'station') return STATION;
  const spot = BEDS.find((b) => b.bed === location);
  return spot ?? STATION;
}

export function distanceMetres(a: string, b: string): number {
  const p = spotFor(a);
  const q = spotFor(b);
  return Math.round(Math.hypot(p.x - q.x, p.z - q.z) * 10) / 10;
}
