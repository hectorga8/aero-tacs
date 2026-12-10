import { Suspense, useEffect, useRef } from "react";
import { Bounds, Html } from "@react-three/drei";
import FallbackJet from "./FallbackJet";
import GlbModel from "./GlbModel";
import ModelBoundary from "./ModelBoundary";
import type { FatigueMap } from "../types/components";

export type ModelStatus =
  | { source: "loading" }
  | { source: "glb"; foundNodes: string[] }
  | { source: "fallback"; reason: string };

interface ModelLoaderProps {
  url: string;
  fatigue: FatigueMap;
  forceFallback: boolean;
  onStatus: (status: ModelStatus) => void;
}

function Loading() {
  return (
    <Html center>
      <span className="rounded bg-slate-900/80 px-3 py-1 text-sm text-slate-300">
        Cargando modelo…
      </span>
    </Html>
  );
}

/**
 * Intenta cargar el .glb; si falla (o se fuerza) usa el caza paramétrico.
 * Garantiza que la aplicación siempre muestra algo funcional.
 *
 * Importante: <Bounds> va DENTRO de <Suspense>, de modo que se monta cuando el
 * modelo ya está cargado y puede encuadrarlo correctamente.
 */
export default function ModelLoader({ url, fatigue, forceFallback, onStatus }: ModelLoaderProps) {
  const onStatusRef = useRef(onStatus);
  onStatusRef.current = onStatus;

  useEffect(() => {
    if (forceFallback) {
      onStatusRef.current({ source: "fallback", reason: "Forzado manualmente" });
    }
  }, [forceFallback]);

  const fallback = (
    <Bounds fit clip observe margin={1.25}>
      <FallbackJet fatigue={fatigue} />
    </Bounds>
  );

  if (forceFallback) return fallback;

  return (
    <ModelBoundary
      key={url}
      fallback={fallback}
      onError={(message) => onStatusRef.current({ source: "fallback", reason: message })}
    >
      <Suspense fallback={<Loading />}>
        <Bounds fit clip observe margin={1.25}>
          <GlbModel
            url={url}
            fatigue={fatigue}
            onLoaded={(foundNodes) => onStatusRef.current({ source: "glb", foundNodes })}
          />
        </Bounds>
      </Suspense>
    </ModelBoundary>
  );
}
