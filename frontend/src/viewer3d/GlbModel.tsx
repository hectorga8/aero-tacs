import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { applyHeat, findContractNodes } from "../lib/heatmap";
import type { FatigueMap } from "../types/components";

interface GlbModelProps {
  url: string;
  fatigue: FatigueMap;
  onLoaded: (foundNodes: string[]) => void;
}

/**
 * Carga el .glb real. useGLTF(url, useDraco, useMeshopt):
 *  - Draco desactivado: su decodificador se descarga de un servidor externo.
 *  - Meshopt activado: el decodificador viene incluido en la librería (sin red).
 */
export default function GlbModel({ url, fatigue, onLoaded }: GlbModelProps) {
  const { scene } = useGLTF(url, false, true);
  const invalidate = useThree((s) => s.invalidate);

  // Clon de la escena para no mutar la copia en caché de useGLTF.
  const root = useMemo(() => scene.clone(true), [scene]);

  // El callback se guarda en una ref para que un callback "inline" del padre
  // no relance el efecto en cada render.
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;

  useEffect(() => {
    onLoadedRef.current(findContractNodes(root));
  }, [root]);

  useEffect(() => {
    applyHeat(root, fatigue);
    invalidate();
  }, [root, fatigue, invalidate]);

  return <primitive object={root} />;
}
