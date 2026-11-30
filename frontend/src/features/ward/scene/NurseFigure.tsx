import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { COLORS } from './materials';

/** Simple, non-identifying staff figure in scrubs. */
export function NurseFigure({ position, color = COLORS.scrubs, skin = '#b9805f', dimmed, animate }: { position: [number, number, number]; color?: string; skin?: string; dimmed?: boolean; animate?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const target = useRef(new THREE.Vector3(...position));
  target.current.set(...position);
  useFrame((state, dt) => {
    if (!ref.current) return;
    if (!animate) {
      ref.current.position.copy(target.current);
      return;
    }
    ref.current.position.lerp(target.current, Math.min(1, dt * 2.5));
    // In on-demand rendering, keep requesting frames until the figure arrives.
    if (ref.current.position.distanceTo(target.current) > 0.02) state.invalidate();
  });
  const opacity = dimmed ? 0.35 : 1;
  return (
    <group ref={ref} position={position}>
      {[-0.09, 0.09].map((x) => (
        <mesh key={x} position={[x, 0.42, 0]} castShadow>
          <capsuleGeometry args={[0.075, 0.6, 4, 10]} />
          <meshStandardMaterial color={color} roughness={0.85} transparent opacity={opacity} />
        </mesh>
      ))}
      <mesh position={[0, 1.12, 0]} castShadow>
        <capsuleGeometry args={[0.19, 0.5, 4, 12]} />
        <meshStandardMaterial color={color} roughness={0.85} transparent opacity={opacity} />
      </mesh>
      {[-0.25, 0.25].map((x) => (
        <mesh key={x} position={[x, 1.1, 0.02]} rotation={[0, 0, x > 0 ? 0.12 : -0.12]} castShadow>
          <capsuleGeometry args={[0.055, 0.5, 4, 8]} />
          <meshStandardMaterial color={color} roughness={0.85} transparent opacity={opacity} />
        </mesh>
      ))}
      <mesh position={[0, 1.62, 0]}>
        <sphereGeometry args={[0.13, 18, 14]} />
        <meshStandardMaterial color={skin} roughness={0.7} transparent opacity={opacity} />
      </mesh>
      <mesh position={[0, 1.69, 0]} scale={[1, 0.55, 1]}>
        <sphereGeometry args={[0.138, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#2a2420" roughness={0.9} transparent opacity={opacity} />
      </mesh>
      {/* ID badge */}
      <mesh position={[0.08, 1.25, 0.2]}>
        <boxGeometry args={[0.06, 0.08, 0.01]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}
