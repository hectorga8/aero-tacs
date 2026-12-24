import { useCallback, useState } from "react";
import AircraftCanvas from "../viewer3d/AircraftCanvas";
import type { ModelStatus } from "../viewer3d/ModelLoader";
import { fatigueToCss, THRESHOLD_ALERT, THRESHOLD_WARN } from "../lib/heatmap";
import {
  COMPONENT_KEYS,
  COMPONENT_LABELS,
  emptyFatigue,
  type ComponentKey,
  type FatigueMap,
} from "../types/components";

const MODEL_URL = import.meta.env.VITE_MODEL_URL ?? "/models/F22_01.glb";

const PRESETS: Record<string, FatigueMap> = {
  "Todo en buen estado": emptyFatigue(),
  "Desgaste mixto": {
    fuselage: 20,
    left_wing: 55,
    right_wing: 48,
    engines: 82,
    landing_gear: 35,
    avionics_nose: 12,
    tail_surfaces: 60,
  },
  "Aeronave en alerta": {
    fuselage: 70,
    left_wing: 91,
    right_wing: 88,
    engines: 95,
    landing_gear: 78,
    avionics_nose: 45,
    tail_surfaces: 80,
  },
};

function statusText(status: ModelStatus): string {
  switch (status.source) {
    case "loading":
      return "Cargando modelo…";
    case "glb":
      return "Modelo .glb cargado";
    case "fallback":
      return `Usando el caza esquemático (${status.reason})`;
  }
}

export default function ViewerTestPage() {
  const [fatigue, setFatigue] = useState<FatigueMap>(PRESETS["Desgaste mixto"]);
  const [forceFallback, setForceFallback] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [status, setStatus] = useState<ModelStatus>({ source: "loading" });

  const handleStatus = useCallback((next: ModelStatus) => setStatus(next), []);

  const setOne = (key: ComponentKey, value: number) =>
    setFatigue((prev) => ({ ...prev, [key]: value }));

  const found = status.source === "glb" ? status.foundNodes : null;

  return (
    <div className="flex h-full flex-col md:flex-row">
      <main className="min-h-[50vh] flex-1 bg-gradient-to-b from-slate-900 to-slate-950">
        <AircraftCanvas
          url={MODEL_URL}
          fatigue={fatigue}
          forceFallback={forceFallback}
          showStats={showStats}
          onStatus={handleStatus}
        />
      </main>

      <aside className="w-full overflow-y-auto border-t border-slate-800 bg-slate-950 p-5 md:w-96 md:border-l md:border-t-0">
        <h1 className="text-lg font-semibold text-slate-100">Prueba del visor 3D</h1>
        <p className="mt-1 text-sm text-slate-400">{statusText(status)}</p>

        <section className="mt-5">
          <h2 className="text-sm font-medium text-slate-300">Fatiga por pieza</h2>
          <ul className="mt-3 space-y-4">
            {COMPONENT_KEYS.map((key) => {
              const value = fatigue[key];
              const present = found ? found.includes(key) : null;
              return (
                <li key={key}>
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor={key} className="flex items-center gap-2 text-slate-200">
                      <span
                        className="inline-block h-3 w-3 rounded-full"
                        style={{ backgroundColor: fatigueToCss(value) }}
                      />
                      {COMPONENT_LABELS[key]}
                    </label>
                    <span className="tabular-nums text-slate-400">{value}%</span>
                  </div>
                  <input
                    id={key}
                    type="range"
                    min={0}
                    max={100}
                    value={value}
                    onChange={(e) => setOne(key, Number(e.target.value))}
                    className="mt-1 w-full"
                  />
                  {present === false && (
                    <p className="mt-1 text-xs text-amber-400">
                      No se encontró «{key}» en el modelo: revisa el nombre en Blender.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="mt-6">
          <h2 className="text-sm font-medium text-slate-300">Casos de prueba</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {Object.entries(PRESETS).map(([label, values]) => (
              <button
                key={label}
                type="button"
                onClick={() => setFatigue(values)}
                className="rounded border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="mt-6 space-y-2 text-sm text-slate-300">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={forceFallback}
              onChange={(e) => {
                setForceFallback(e.target.checked);
                if (!e.target.checked) setStatus({ source: "loading" });
              }}
            />
            Forzar el caza esquemático
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={showStats}
              onChange={(e) => setShowStats(e.target.checked)}
            />
            Mostrar FPS
          </label>
        </section>

        <section className="mt-6 text-xs text-slate-400">
          <h2 className="text-sm font-medium text-slate-300">Leyenda</h2>
          <ul className="mt-2 space-y-1">
            <li className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: fatigueToCss(0) }} />
              Menos del {THRESHOLD_WARN}%: en buen estado
            </li>
            <li className="flex items-center gap-2">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: fatigueToCss(THRESHOLD_WARN) }}
              />
              {THRESHOLD_WARN}–{THRESHOLD_ALERT}%: atención
            </li>
            <li className="flex items-center gap-2">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: fatigueToCss(THRESHOLD_ALERT) }}
              />
              {THRESHOLD_ALERT}% o más: requiere mantenimiento
            </li>
          </ul>
        </section>

        <p className="mt-8 border-t border-slate-800 pt-4 text-xs text-slate-500">
          Datos simulados. Proyecto sin relación oficial con ninguna fuerza armada ni fabricante.
        </p>
      </aside>
    </div>
  );
}
