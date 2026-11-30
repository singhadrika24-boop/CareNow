import { RoundedBox } from '@react-three/drei';
import { COLORS } from './materials';

function Screen({ position, rotY = 0 }: { position: [number, number, number]; rotY?: number }) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh castShadow>
        <boxGeometry args={[0.55, 0.34, 0.03]} />
        <meshStandardMaterial color="#2a3036" />
      </mesh>
      <mesh position={[0, 0, 0.017]}>
        <planeGeometry args={[0.5, 0.29]} />
        <meshBasicMaterial color="#eaf2fb" />
      </mesh>
      {[0.08, 0.02, -0.04, -0.1].map((y, i) => (
        <mesh key={y} position={[-0.05 + (i % 2) * 0.04, y, 0.019]}>
          <planeGeometry args={[0.3 - i * 0.04, 0.025]} />
          <meshBasicMaterial color={i === 0 ? '#1f5fad' : i === 2 ? '#e0a127' : '#9bb0c4'} />
        </mesh>
      ))}
      <mesh position={[0, -0.24, -0.03]}>
        <boxGeometry args={[0.05, 0.16, 0.05]} />
        <meshStandardMaterial color="#2a3036" />
      </mesh>
    </group>
  );
}

function OfficeChair({ position, rotY }: { position: [number, number, number]; rotY: number }) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <RoundedBox args={[0.48, 0.08, 0.46]} radius={0.03} position={[0, 0.5, 0]} castShadow>
        <meshStandardMaterial color="#38505f" roughness={0.8} />
      </RoundedBox>
      <RoundedBox args={[0.46, 0.5, 0.06]} radius={0.03} position={[0, 0.82, -0.22]} castShadow>
        <meshStandardMaterial color="#38505f" roughness={0.8} />
      </RoundedBox>
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 0.45, 8]} />
        <meshStandardMaterial color="#666" metalness={0.6} />
      </mesh>
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.28, 0.28, 0.04, 5]} />
        <meshStandardMaterial color="#444" />
      </mesh>
    </group>
  );
}

/** Central nursing station, facing both bed rows. */
export function Station() {
  return (
    <group position={[0, 0, 0]}>
      {[-1, 1].map((side) => (
        <group key={side} position={[0, 0, side * 0.75]}>
          <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
            <boxGeometry args={[6, 1.1, 0.5]} />
            <meshStandardMaterial color={COLORS.counterFront} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.82, side * 0.255]}>
            <boxGeometry args={[6, 0.06, 0.01]} />
            <meshStandardMaterial color="#2bb3a3" />
          </mesh>
          <mesh position={[0, 1.12, 0]} castShadow>
            <boxGeometry args={[6.1, 0.05, 0.62]} />
            <meshStandardMaterial color={COLORS.counterTop} roughness={0.5} />
          </mesh>
        </group>
      ))}
      {[-1, 1].map((x) => (
        <mesh key={x} position={[x * 3.05, 0.55, 0]} castShadow>
          <boxGeometry args={[0.5, 1.1, 2.0]} />
          <meshStandardMaterial color={COLORS.counterFront} roughness={0.7} />
        </mesh>
      ))}
      {/* inner desk */}
      <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
        <boxGeometry args={[5.4, 0.05, 0.9]} />
        <meshStandardMaterial color={COLORS.counterTop} roughness={0.5} />
      </mesh>
      <Screen position={[-1.6, 1.0, -0.25]} rotY={Math.PI} />
      <Screen position={[0, 1.0, -0.25]} rotY={Math.PI} />
      <Screen position={[1.6, 1.0, 0.25]} />
      <Screen position={[-0.4, 1.0, 0.25]} />
      {/* central monitoring display on a pillar */}
      <mesh position={[2.4, 1.4, 0]} castShadow>
        <boxGeometry args={[0.12, 2.8, 0.12]} />
        <meshStandardMaterial color="#dfe4e8" />
      </mesh>
      <group position={[2.4, 2.3, 0]}>
        <mesh>
          <boxGeometry args={[1.1, 0.62, 0.06]} />
          <meshStandardMaterial color="#2a3036" />
        </mesh>
        <mesh position={[0, 0, 0.035]}>
          <planeGeometry args={[1.02, 0.54]} />
          <meshBasicMaterial color="#0b1116" />
        </mesh>
        {Array.from({ length: 8 }, (_, i) => (
          <mesh key={i} position={[-0.38 + (i % 4) * 0.25, 0.12 - Math.floor(i / 4) * 0.26, 0.037]}>
            <planeGeometry args={[0.2, 0.2]} />
            <meshBasicMaterial color={i === 0 ? '#5a1f1b' : '#112a22'} />
          </mesh>
        ))}
      </group>
      <OfficeChair position={[-1.6, 0, 0.1]} rotY={Math.PI} />
      <OfficeChair position={[1.4, 0, -0.1]} rotY={0} />
      {/* medication trolley + linen cart near station */}
      <group position={[-4.2, 0, 1.4]}>
        <RoundedBox args={[0.7, 0.95, 0.5]} radius={0.03} position={[0, 0.55, 0]} castShadow>
          <meshStandardMaterial color="#e9eef2" roughness={0.6} />
        </RoundedBox>
        {[0.3, 0.55, 0.8].map((y) => (
          <mesh key={y} position={[0, y, 0.255]}>
            <boxGeometry args={[0.62, 0.18, 0.01]} />
            <meshStandardMaterial color={y === 0.8 ? '#3d8fb8' : '#b8c7d1'} />
          </mesh>
        ))}
      </group>
      <group position={[4.4, 0, -1.4]}>
        <RoundedBox args={[0.6, 1.3, 0.6]} radius={0.03} position={[0, 0.7, 0]} castShadow>
          <meshStandardMaterial color="#c4362c" roughness={0.6} />
        </RoundedBox>
        <mesh position={[0, 1.4, 0]}>
          <boxGeometry args={[0.4, 0.12, 0.3]} />
          <meshStandardMaterial color="#e6e6e6" />
        </mesh>
      </group>
    </group>
  );
}
