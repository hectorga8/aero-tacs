import { useEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import type { Group } from "three";
import { applyHeat } from "../lib/heatmap";
import type { FatigueMap } from "../types/components";

interface FallbackJetProps {
  fatigue: FatigueMap;
}

const BODY_COLOR = "#8b97a8";

function Mat() {
  return <meshStandardMaterial color={BODY_COLOR} metalness={0.45} roughness={0.5} />;
}

/**
 * Caza esquemático generado por código. Usa EXACTAMENTE los mismos nombres de pieza
 * que el .glb real, así que el mapa de calor funciona igual con ambos.
 * Convención: el morro apunta a +Z; la "izquierda" es la del piloto (+X).
 */
export default function FallbackJet({ fatigue }: FallbackJetProps) {
  const root = useRef<Group>(null);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    if (!root.current) return;
    applyHeat(root.current, fatigue);
    invalidate();
  }, [fatigue, invalidate]);

  return (
    <group ref={root}>
      <group name="fuselage">
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.3, 0.45, 4, 20]} />
          <Mat />
        </mesh>
      </group>

      <group name="avionics_nose">
        <mesh position={[0, 0, 2.6]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.3, 1.2, 20]} />
          <Mat />
        </mesh>
      </group>

      <group name="left_wing">
        <mesh position={[1.5, 0, -0.4]} rotation={[0, -0.45, 0]}>
          <boxGeometry args={[2.2, 0.08, 1.5]} />
          <Mat />
        </mesh>
      </group>

      <group name="right_wing">
        <mesh position={[-1.5, 0, -0.4]} rotation={[0, 0.45, 0]}>
          <boxGeometry args={[2.2, 0.08, 1.5]} />
          <Mat />
        </mesh>
      </group>

      <group name="engines">
        <mesh position={[0.28, 0, -2.1]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.2, 0.24, 1.3, 16]} />
          <Mat />
        </mesh>
        <mesh position={[-0.28, 0, -2.1]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.2, 0.24, 1.3, 16]} />
          <Mat />
        </mesh>
      </group>

      <group name="landing_gear">
        <mesh position={[0, -0.55, 1.3]}>
          <cylinderGeometry args={[0.04, 0.04, 0.7, 8]} />
          <Mat />
        </mesh>
        <mesh position={[0.5, -0.55, -0.5]}>
          <cylinderGeometry args={[0.04, 0.04, 0.7, 8]} />
          <Mat />
        </mesh>
        <mesh position={[-0.5, -0.55, -0.5]}>
          <cylinderGeometry args={[0.04, 0.04, 0.7, 8]} />
          <Mat />
        </mesh>
      </group>

      <group name="tail_surfaces">
        <mesh position={[0.3, 0.55, -2.2]} rotation={[0, 0, -0.25]}>
          <boxGeometry args={[0.07, 0.9, 0.7]} />
          <Mat />
        </mesh>
        <mesh position={[-0.3, 0.55, -2.2]} rotation={[0, 0, 0.25]}>
          <boxGeometry args={[0.07, 0.9, 0.7]} />
          <Mat />
        </mesh>
        <mesh position={[0.75, 0, -2.3]}>
          <boxGeometry args={[1, 0.06, 0.6]} />
          <Mat />
        </mesh>
        <mesh position={[-0.75, 0, -2.3]}>
          <boxGeometry args={[1, 0.06, 0.6]} />
          <Mat />
        </mesh>
      </group>
    </group>
  );
}
