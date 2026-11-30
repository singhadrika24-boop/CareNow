import { useMemo } from 'react';
import { COLORS, floorTexture } from './materials';

const L = 32; // room length (x)
const D = 15.5; // room depth (z)
const H = 3.1; // wall height

function Wall({ position, size, color = COLORS.wall }: { position: [number, number, number]; size: [number, number, number]; color?: string }) {
  return (
    <mesh position={position} receiveShadow castShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </mesh>
  );
}

function Window({ x, z, rotY = 0, width = 2.2 }: { x: number; z: number; rotY?: number; width?: number }) {
  return (
    <group position={[x, 1.85, z]} rotation={[0, rotY, 0]}>
      <mesh>
        <boxGeometry args={[width + 0.16, 1.36, 0.14]} />
        <meshStandardMaterial color="#e6e8e6" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <boxGeometry args={[width, 1.2, 0.16]} />
        <meshStandardMaterial color={COLORS.window} emissive="#dff0fb" emissiveIntensity={0.55} roughness={0.15} metalness={0.1} />
      </mesh>
      {/* mullion + blinds */}
      <mesh position={[0, 0, 0.1]}>
        <boxGeometry args={[0.05, 1.2, 0.04]} />
        <meshStandardMaterial color="#e6e8e6" />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[0, 0.5 - i * 0.1, 0.11]}>
          <boxGeometry args={[width, 0.025, 0.02]} />
          <meshStandardMaterial color="#f4f4f2" />
        </mesh>
      ))}
    </group>
  );
}

function Door({ x, z, rotY = 0 }: { x: number; z: number; rotY?: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {[-0.62, 0.62].map((dx) => (
        <group key={dx} position={[dx, 1.05, 0]}>
          <mesh castShadow>
            <boxGeometry args={[1.2, 2.1, 0.08]} />
            <meshStandardMaterial color="#d9e2e6" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.45, 0.05]}>
            <boxGeometry args={[0.5, 0.6, 0.02]} />
            <meshStandardMaterial color={COLORS.glass} transparent opacity={0.7} />
          </mesh>
          <mesh position={[dx > 0 ? -0.45 : 0.45, -0.05, 0.07]}>
            <boxGeometry args={[0.05, 0.35, 0.05]} />
            <meshStandardMaterial color={COLORS.chrome} metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 2.2, 0]}>
        <boxGeometry args={[2.7, 0.12, 0.14]} />
        <meshStandardMaterial color="#b9c4c8" />
      </mesh>
      {/* exit sign */}
      <mesh position={[0, 2.55, 0.05]}>
        <boxGeometry args={[0.6, 0.2, 0.04]} />
        <meshStandardMaterial color="#1e8a4c" emissive="#1e8a4c" emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}

export function Room({ floor }: { floor?: string }) {
  const tex = useMemo(() => floorTexture(floor), [floor]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.5, 0, 0]} receiveShadow>
        <planeGeometry args={[L, D]} />
        <meshStandardMaterial map={tex} roughness={0.55} metalness={0.02} />
      </mesh>
      {/* north + south walls (cutaway height on the camera side) */}
      <Wall position={[1.5, H / 2, -D / 2]} size={[L, H, 0.2]} />
      <Wall position={[1.5, 0.45, D / 2]} size={[L, 0.9, 0.2]} />
      {/* west wall */}
      <Wall position={[-L / 2 + 1.5, H / 2, 0]} size={[0.2, H, D]} />
      {/* accent band + skirting along north wall */}
      <mesh position={[1.5, 1.0, -D / 2 + 0.11]}>
        <boxGeometry args={[L, 0.12, 0.02]} />
        <meshStandardMaterial color={COLORS.wallAccent} />
      </mesh>
      <mesh position={[1.5, 0.06, -D / 2 + 0.11]}>
        <boxGeometry args={[L, 0.12, 0.02]} />
        <meshStandardMaterial color={COLORS.skirting} />
      </mesh>
      {[-10, -5, 0, 5, 10].map((x) => (
        <Window key={x} x={x} z={-D / 2 + 0.06} />
      ))}
      <Window x={-L / 2 + 1.62} z={-3} rotY={Math.PI / 2} width={2.6} />
      <Window x={-L / 2 + 1.62} z={3} rotY={Math.PI / 2} width={2.6} />
      <Door x={-L / 2 + 1.62} z={0} rotY={Math.PI / 2} />
      {/* isolation room glass partition */}
      <group position={[11.6, 0, 0]}>
        {[-4.2, 4.2].map((z) => (
          <mesh key={z} position={[0, H / 2, z]}>
            <boxGeometry args={[0.12, H, 7]} />
            <meshStandardMaterial color={COLORS.wall} roughness={0.9} />
          </mesh>
        ))}
        <mesh position={[0, H / 2, 0]}>
          <boxGeometry args={[0.06, H, 1.4]} />
          <meshStandardMaterial color={COLORS.glass} transparent opacity={0.35} roughness={0.05} />
        </mesh>
        <mesh position={[0, 2.95, 0]}>
          <boxGeometry args={[0.14, 0.3, 1.5]} />
          <meshStandardMaterial color="#b9c4c8" />
        </mesh>
      </group>
      <Wall position={[17.4, H / 2, 0]} size={[0.2, H, D]} />
    </group>
  );
}
