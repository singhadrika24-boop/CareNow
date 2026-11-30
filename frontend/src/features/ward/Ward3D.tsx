import { useEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { CameraControls, ContactShadows, Environment, Lightformer } from '@react-three/drei';
import type CameraControlsImpl from 'camera-controls';
import { Vector3 } from 'three';
import type { CareData } from '../../domain/types';
import { WardScene } from './scene/WardScene';
import type { WardMode } from './wardModel';
import { BEDS } from '../../data/layout';

/** Renders on demand; a slow ticker keeps monitor traces and status pulses alive (~4 fps). */
function Ticker({ fps = 4 }: { fps?: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const id = setInterval(() => invalidate(), 1000 / fps);
    return () => clearInterval(id);
  }, [invalidate, fps]);
  return null;
}

declare global {
  interface Window {
    /** Optional camera bridge for debugging. */
    __cam?: { set: (pose: { pos: number[]; target: number[] }, smooth?: boolean) => void; get: () => { pos: number[]; target: number[] } };
  }
}

/** Exposes scripted camera control for deterministic recordings. */
function CameraBridge({ controls }: { controls: React.RefObject<CameraControlsImpl | null> }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    window.__cam = {
      set: ({ pos, target }, smooth = false) => {
        void controls.current?.setLookAt(pos[0], pos[1], pos[2], target[0], target[1], target[2], smooth);
        invalidate();
      },
      get: () => {
        const c = controls.current;
        const p = c ? c.getPosition(new Vector3()) : new Vector3();
        const t = c ? c.getTarget(new Vector3()) : new Vector3();
        return { pos: [p.x, p.y, p.z], target: [t.x, t.y, t.z] };
      },
    };
    return () => {
      delete window.__cam;
    };
  }, [controls, invalidate]);
  return null;
}

export type CameraPreset = 'overview' | 'station' | 'north' | 'south' | 'isolation' | 'patient';

const PRESETS: Record<Exclude<CameraPreset, 'patient'>, [number, number, number, number, number, number]> = {
  overview: [1.5, 21, 23, 1.5, 0, 0.6],
  station: [0, 7, 7.5, 0, 0.8, 0],
  north: [0, 8, 3, 0, 0.6, -5.4],
  south: [0, 8, -2.5, 0, 0.6, 5.2],
  isolation: [9, 6.5, 3, 14.2, 0.6, 0],
};

export function Lights() {
  return (
    <>
      <hemisphereLight args={['#ffffff', '#cfd6d2', 0.9]} />
      <directionalLight
        position={[-8, 16, 9]}
        intensity={1.6}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0004}
      />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 8, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[24, 10, 1]} />
        <Lightformer form="rect" intensity={0.9} position={[-12, 3, 0]} rotation={[0, Math.PI / 2, 0]} scale={[14, 3, 1]} color="#e8f3ff" />
        <Lightformer form="rect" intensity={0.6} position={[0, 3, -10]} scale={[24, 3, 1]} color="#fff6e8" />
      </Environment>
    </>
  );
}

export default function Ward3D({ data, mode, selectedPatientId, onSelectPatient, preset, background = '#e9eef3', exposeCamera = false }: { data: CareData; mode: WardMode; selectedPatientId: string | null; onSelectPatient: (id: string) => void; preset: CameraPreset; background?: string; exposeCamera?: boolean }) {
  const controls = useRef<CameraControlsImpl>(null);
  const selectedBed = data.patients.find((p) => p.id === selectedPatientId)?.bed;

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    if (preset === 'patient' && selectedBed) {
      const spot = BEDS.find((b) => b.bed === selectedBed);
      if (spot) {
        const dz = spot.bay === 'Isolation' ? 0 : spot.z > 0 ? -4.5 : 4.5;
        const dx = spot.bay === 'Isolation' ? -4.5 : 0;
        void c.setLookAt(spot.x + dx + 1.5, 4.2, spot.z + dz, spot.x, 0.8, spot.z, true);
      }
      return;
    }
    const p = PRESETS[preset === 'patient' ? 'overview' : preset];
    void c.setLookAt(...p, true);
  }, [preset, selectedBed]);

  return (
    <Canvas frameloop="demand" shadows dpr={[1, 1.5]} camera={{ position: [1.5, 21, 23], fov: 40, near: 0.1, far: 120 }} gl={{ antialias: true, preserveDrawingBuffer: true }}>
      <color attach="background" args={[background]} />
      <fog attach="fog" args={[background, 38, 70]} />
      <Ticker />
      <Lights />
      <WardScene data={data} mode={mode} selectedPatientId={selectedPatientId} onSelectPatient={onSelectPatient} />
      <ContactShadows position={[1.5, 0.005, 0]} scale={[34, 18]} opacity={0.25} blur={2.5} far={4} resolution={1024} frames={1} />
      {exposeCamera && <CameraBridge controls={controls} />}
      <CameraControls ref={controls} minDistance={3} maxDistance={40} maxPolarAngle={Math.PI / 2.15} smoothTime={0.6} />
    </Canvas>
  );
}
