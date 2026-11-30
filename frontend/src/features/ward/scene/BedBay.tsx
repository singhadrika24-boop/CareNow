import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { COLORS, drawMonitor, type MonitorValues } from './materials';

export interface BayProps {
  position: [number, number, number];
  rotation: number;
  occupied: boolean;
  skinIndex: number;
  ventilated: boolean;
  infusions: number;
  monitor: MonitorValues | null;
  ringColor: string;
  ringStrength: number;
  selected: boolean;
  isolation?: boolean;
  onSelect?: () => void;
  animate?: boolean;
  /** Wider, opaque status rings for exported presentation models. */
  emphasis?: boolean;
  /** Omit the floor status ring (for presentation models that draw status separately). */
  hideRing?: boolean;
}

function Monitor({ values, animate }: { values: MonitorValues; animate: boolean }) {
  const canvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 200;
    return c;
  }, []);
  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [canvas]);
  const last = useRef(0);
  useEffect(() => {
    drawMonitor(canvas.getContext('2d')!, values, 0);
    texture.needsUpdate = true;
  }, [canvas, texture, values]);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(({ clock }) => {
    if (!animate) return;
    const t = clock.getElapsedTime();
    if (t - last.current < 0.25) return; // ~4 fps is enough for a screen texture
    last.current = t;
    drawMonitor(canvas.getContext('2d')!, values, t);
    texture.needsUpdate = true;
  });
  return (
    <group>
      <RoundedBox args={[0.62, 0.44, 0.08]} radius={0.02}>
        <meshStandardMaterial color={COLORS.monitorBody} roughness={0.5} />
      </RoundedBox>
      <mesh position={[0, 0.01, 0.042]}>
        <planeGeometry args={[0.54, 0.34]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

function IvPole({ bags }: { bags: number }) {
  return (
    <group>
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.26, 0.28, 0.06, 5]} />
        <meshStandardMaterial color={COLORS.bedDark} metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.05, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 2.0, 8]} />
        <meshStandardMaterial color={COLORS.chrome} metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[0, 2.02, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.01, 0.01, 0.5, 6]} />
        <meshStandardMaterial color={COLORS.chrome} metalness={0.85} roughness={0.25} />
      </mesh>
      {Array.from({ length: Math.min(bags, 3) }, (_, i) => (
        <mesh key={i} position={[-0.2 + i * 0.2, 1.82, 0]}>
          <boxGeometry args={[0.12, 0.26, 0.04]} />
          <meshStandardMaterial color="#e8f4f8" transparent opacity={0.75} roughness={0.2} />
        </mesh>
      ))}
      {/* infusion pumps */}
      {Array.from({ length: Math.min(bags, 3) }, (_, i) => (
        <group key={i} position={[0.07, 1.1 - i * 0.2, 0]}>
          <RoundedBox args={[0.2, 0.16, 0.14]} radius={0.015}>
            <meshStandardMaterial color="#f0f2f3" roughness={0.5} />
          </RoundedBox>
          <mesh position={[0, 0.02, 0.071]}>
            <planeGeometry args={[0.12, 0.06]} />
            <meshBasicMaterial color="#2c6e8f" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Ventilator() {
  return (
    <group>
      <RoundedBox args={[0.5, 0.9, 0.45]} radius={0.04} position={[0, 0.55, 0]} castShadow>
        <meshStandardMaterial color="#eef0f1" roughness={0.5} />
      </RoundedBox>
      <mesh position={[0, 1.22, 0.05]} rotation={[-0.3, 0, 0]}>
        <boxGeometry args={[0.48, 0.34, 0.05]} />
        <meshStandardMaterial color={COLORS.monitorBody} />
      </mesh>
      <mesh position={[0, 1.22, 0.08]} rotation={[-0.3, 0, 0]}>
        <planeGeometry args={[0.42, 0.28]} />
        <meshBasicMaterial color="#14384a" />
      </mesh>
      {[-0.15, 0.15].map((x) => (
        <mesh key={x} position={[x, 0.06, 0]}>
          <sphereGeometry args={[0.05, 10, 10]} />
          <meshStandardMaterial color="#333" />
        </mesh>
      ))}
    </group>
  );
}

function Curtain({ width = 2.2 }: { width?: number }) {
  const geom = useMemo(() => {
    const g = new THREE.PlaneGeometry(width, 2.1, 48, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      pos.setZ(i, Math.sin(x * 14) * 0.05);
    }
    g.computeVertexNormals();
    return g;
  }, [width]);
  return (
    <group>
      <mesh geometry={geom} castShadow receiveShadow>
        <meshStandardMaterial color={COLORS.curtain} roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 1.08, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.015, 0.015, width + 0.4, 6]} />
        <meshStandardMaterial color={COLORS.chrome} metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  );
}

function Bed({ occupied, skin, ventilated }: { occupied: boolean; skin: string; ventilated: boolean }) {
  return (
    <group>
      {/* base + castors */}
      <mesh position={[0, 0.32, 0]}>
        <boxGeometry args={[0.8, 0.12, 1.9]} />
        <meshStandardMaterial color={COLORS.bedDark} roughness={0.6} metalness={0.3} />
      </mesh>
      {[-0.38, 0.38].flatMap((x) => [-0.85, 0.85].map((z) => (
        <mesh key={`${x}${z}`} position={[x, 0.08, z]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.07, 0.07, 0.05, 12]} />
          <meshStandardMaterial color="#2b2f33" roughness={0.7} />
        </mesh>
      )))}
      {[-0.3, 0.3].map((z) => (
        <mesh key={z} position={[0, 0.2, z]}>
          <boxGeometry args={[0.12, 0.25, 0.12]} />
          <meshStandardMaterial color={COLORS.bedDark} metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      {/* frame + mattress (head section raised ~30°) */}
      <RoundedBox args={[0.94, 0.12, 1.3]} radius={0.04} position={[0, 0.5, 0.35]} castShadow>
        <meshStandardMaterial color={COLORS.bedFrame} roughness={0.5} />
      </RoundedBox>
      <RoundedBox args={[0.86, 0.16, 1.25]} radius={0.06} position={[0, 0.62, 0.36]} castShadow receiveShadow>
        <meshStandardMaterial color={COLORS.mattress} roughness={0.8} />
      </RoundedBox>
      <group position={[0, 0.56, -0.3]} rotation={[0.52, 0, 0]}>
        <RoundedBox args={[0.86, 0.16, 0.85]} radius={0.06} position={[0, 0.06, -0.42]} castShadow receiveShadow>
          <meshStandardMaterial color={COLORS.mattress} roughness={0.8} />
        </RoundedBox>
        <RoundedBox args={[0.55, 0.12, 0.3]} radius={0.06} position={[0, 0.2, -0.62]}>
          <meshStandardMaterial color={COLORS.pillow} roughness={0.9} />
        </RoundedBox>
        {occupied && (
          <>
            <mesh position={[0, 0.34, -0.55]}>
              <sphereGeometry args={[0.13, 20, 16]} />
              <meshStandardMaterial color={skin} roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.4, -0.6]} scale={[1, 0.6, 1]}>
              <sphereGeometry args={[0.135, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial color={COLORS.hair} roughness={0.9} />
            </mesh>
            {ventilated && (
              <mesh position={[0.06, 0.32, -0.42]} rotation={[0.2, 0, 0.6]}>
                <torusGeometry args={[0.16, 0.018, 8, 20, Math.PI]} />
                <meshStandardMaterial color="#9fc6dc" roughness={0.3} />
              </mesh>
            )}
            {/* upper body under blanket */}
            <RoundedBox args={[0.6, 0.18, 0.5]} radius={0.08} position={[0, 0.2, -0.15]} castShadow>
              <meshStandardMaterial color={COLORS.blanket} roughness={0.95} />
            </RoundedBox>
          </>
        )}
      </group>
      {occupied && (
        <RoundedBox args={[0.8, 0.16, 1.22]} radius={0.07} position={[0, 0.74, 0.38]} castShadow>
          <meshStandardMaterial color={COLORS.blanket} roughness={0.95} />
        </RoundedBox>
      )}
      {occupied && (
        <mesh position={[0, 0.8, -0.18]}>
          <boxGeometry args={[0.82, 0.04, 0.2]} />
          <meshStandardMaterial color={COLORS.sheet} roughness={0.9} />
        </mesh>
      )}
      {/* head + foot boards */}
      <RoundedBox args={[0.98, 0.55, 0.06]} radius={0.03} position={[0, 0.82, -0.98]} castShadow>
        <meshStandardMaterial color="#dfe4e8" roughness={0.4} />
      </RoundedBox>
      <RoundedBox args={[0.98, 0.42, 0.06]} radius={0.03} position={[0, 0.76, 1.0]}>
        <meshStandardMaterial color="#dfe4e8" roughness={0.4} />
      </RoundedBox>
      <mesh position={[0, 0.9, 1.04]}>
        <boxGeometry args={[0.5, 0.12, 0.02]} />
        <meshStandardMaterial color="#5d7c8f" />
      </mesh>
      {/* side rails */}
      {[-0.48, 0.48].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.86, -0.45]}>
            <boxGeometry args={[0.03, 0.22, 0.75]} />
            <meshStandardMaterial color="#e9ecef" roughness={0.4} transparent opacity={0.92} />
          </mesh>
          <mesh position={[x, 0.78, 0.5]}>
            <boxGeometry args={[0.03, 0.2, 0.65]} />
            <meshStandardMaterial color="#e9ecef" roughness={0.4} transparent opacity={0.92} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Headwall() {
  return (
    <group>
      <mesh position={[0, 1.45, 0]} receiveShadow>
        <boxGeometry args={[2.6, 0.9, 0.12]} />
        <meshStandardMaterial color={COLORS.headwall} roughness={0.5} />
      </mesh>
      {/* gas outlets: O2 white/green, air black/white, vacuum yellow (colour-coded as in practice) */}
      {[
        ['#2e8b57', -0.9],
        ['#f2f2f2', -0.7],
        ['#e8c547', -0.5],
        ['#2e8b57', 0.6],
      ].map(([c, x]) => (
        <mesh key={String(x)} position={[Number(x), 1.25, 0.07]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.045, 0.045, 0.03, 16]} />
          <meshStandardMaterial color={String(c)} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 1.82, 0.08]}>
        <boxGeometry args={[2.4, 0.04, 0.12]} />
        <meshStandardMaterial color="#cbd3d8" />
      </mesh>
      {/* wall light */}
      <mesh position={[0, 2.0, 0.08]}>
        <boxGeometry args={[1.0, 0.08, 0.1]} />
        <meshStandardMaterial color="#ffffff" emissive="#fff7e6" emissiveIntensity={0.9} />
      </mesh>
    </group>
  );
}

export function BedBay(p: BayProps) {
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ring.current || !p.animate) return;
    const m = ring.current.material as THREE.MeshStandardMaterial;
    m.emissiveIntensity = p.ringStrength * (0.75 + 0.25 * Math.sin(clock.getElapsedTime() * 3));
  });
  return (
    <group position={p.position} rotation={[0, p.rotation, 0]}>
      <group
        onClick={(e) => {
          e.stopPropagation();
          p.onSelect?.();
        }}
        onPointerOver={() => p.onSelect && (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = 'auto')}
      >
        <Bed occupied={p.occupied} skin={COLORS.skin[p.skinIndex % COLORS.skin.length]} ventilated={p.ventilated} />
        {/* status floor ring (colour also shown as text label in the UI) */}
        {!p.hideRing && <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
          <ringGeometry args={p.emphasis ? [1.2, 1.75, 48] : [1.35, p.selected ? 1.6 : 1.5, 48]} />
          <meshStandardMaterial color={p.ringColor} emissive={p.ringColor} emissiveIntensity={p.emphasis ? 0.25 : p.ringStrength} transparent={!p.emphasis} opacity={p.emphasis ? 1 : 0.9} />
        </mesh>}
      </group>
      <group position={[0, 0, -1.92]}>
        <Headwall />
        {p.monitor && (
          <group position={[-0.95, 1.95, 0.35]} rotation={[0.15, 0.35, 0]}>
            <Monitor values={p.monitor} animate={!!p.animate} />
          </group>
        )}
        <mesh position={[-0.95, 1.85, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.02, 0.02, 0.3, 6]} />
          <meshStandardMaterial color={COLORS.chrome} metalness={0.8} roughness={0.3} />
        </mesh>
      </group>
      {p.infusions > 0 && (
        <group position={[0.85, 0, -0.55]}>
          <IvPole bags={p.infusions} />
        </group>
      )}
      {p.ventilated && (
        <group position={[-0.95, 0, -0.75]} rotation={[0, 0.5, 0]}>
          <Ventilator />
        </group>
      )}
      {/* visitor chair + overbed table */}
      <group position={[1.25, 0, 0.75]} rotation={[0, -0.6, 0]}>
        <RoundedBox args={[0.5, 0.1, 0.5]} radius={0.03} position={[0, 0.45, 0]} castShadow>
          <meshStandardMaterial color="#5f8fa8" roughness={0.8} />
        </RoundedBox>
        <RoundedBox args={[0.5, 0.5, 0.08]} radius={0.03} position={[0, 0.72, -0.22]}>
          <meshStandardMaterial color="#5f8fa8" roughness={0.8} />
        </RoundedBox>
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={[0.44, 0.4, 0.44]} />
          <meshStandardMaterial color={COLORS.chrome} metalness={0.6} roughness={0.4} wireframe />
        </mesh>
      </group>
      <group position={[-0.85, 0, 0.6]}>
        <mesh position={[0, 0.9, 0]}>
          <boxGeometry args={[0.45, 0.03, 0.75]} />
          <meshStandardMaterial color={COLORS.wood} roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.45, -0.3]}>
          <boxGeometry args={[0.04, 0.9, 0.04]} />
          <meshStandardMaterial color={COLORS.chrome} metalness={0.7} />
        </mesh>
      </group>
      {!p.isolation && (
        <group position={[-2.4, 1.25, 0.1]} rotation={[0, Math.PI / 2, 0]}>
          <Curtain width={2.6} />
        </group>
      )}
    </group>
  );
}
