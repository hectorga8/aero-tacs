import { Canvas } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls, Stats } from "@react-three/drei";
import ModelLoader, { type ModelStatus } from "./ModelLoader";
import type { FatigueMap } from "../types/components";

interface AircraftCanvasProps {
  url: string;
  fatigue: FatigueMap;
  forceFallback: boolean;
  showStats: boolean;
  onStatus: (status: ModelStatus) => void;
}

export default function AircraftCanvas({
  url,
  fatigue,
  forceFallback,
  showStats,
  onStatus,
}: AircraftCanvasProps) {
  return (
    <Canvas frameloop="demand" dpr={[1, 2]} camera={{ position: [6, 3, 8], fov: 40 }}>
      <ambientLight intensity={0.35} />
      <directionalLight position={[6, 8, 5]} intensity={1.4} />

      {/* Entorno procedural: no descarga ningún HDR externo. */}
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={2.2} position={[0, 6, -4]} scale={[14, 6, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-6, 2, 4]} scale={[6, 4, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[6, 2, 4]} scale={[6, 4, 1]} />
      </Environment>

      <ModelLoader url={url} fatigue={fatigue} forceFallback={forceFallback} onStatus={onStatus} />

      <OrbitControls makeDefault />
      {showStats && <Stats />}
    </Canvas>
  );
}
