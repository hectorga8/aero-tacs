import { useCallback, useEffect, useMemo, useState } from 'react';
import { listAircraft } from '../api/aircraft';
import { ApiError } from '../api/client';
import { repairComponent } from '../api/maintenance';
import MissionForm from '../components/missions/MissionForm';
import { useAuth } from '../context/AuthContext';
import { useDiagnostics } from '../hooks/useDiagnostics';
import { diagnosticsToFatigueMap } from '../lib/diagnostics';
import { fatigueToCss, THRESHOLD_ALERT, THRESHOLD_WARN } from '../lib/heatmap';
import type {
  AircraftListItem,
  AircraftStatus,
  ComponentDiagnostics,
} from '../types/aircraft';
import { emptyFatigue } from '../types/components';
import AircraftCanvas from '../viewer3d/AircraftCanvas';
import type { ModelStatus } from '../viewer3d/ModelLoader';

const STATUS_BADGES: Record<
  AircraftStatus,
  { label: string; className: string }
> = {
  OPERATIONAL: {
    label: 'Operativa',
    className: 'border-emerald-700 bg-emerald-950/80 text-emerald-300',
  },
  MAINTENANCE: {
    label: 'En mantenimiento',
    className: 'border-amber-700 bg-amber-950/80 text-amber-300',
  },
  GROUNDED: {
    label: 'En tierra',
    className: 'border-red-700 bg-red-950/80 text-red-300',
  },
};

function formatRemainingHours(hours: number | null): string {
  if (hours === null) {
    return 'Sin datos';
  }
  if (hours === 0) {
    return 'Requiere mantenimiento';
  }
  return `${hours.toFixed(1)} h`;
}

function formatMissionDate(isoDate: string): string {
  return new Date(isoDate).toLocaleString('es-ES', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function formatInspectionDate(isoDate: string | null): string {
  if (isoDate === null) {
    return 'Sin inspecciones';
  }
  return new Date(isoDate).toLocaleString('es-ES', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function formatPercentShort(value: number): string {
  if (Number.isInteger(value)) {
    return String(value);
  }
  return value.toLocaleString('es-ES', { maximumFractionDigits: 2 });
}

function mapRepairError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'NO_REPAIR_NEEDED':
        return 'La pieza no necesita reparación porque ya está al 0 %';
      case 'NOT_FOUND':
        return 'No se encontró la pieza seleccionada';
      case 'FORBIDDEN':
        return 'Solo los mecánicos pueden certificar reparaciones';
      case 'NETWORK_ERROR':
        return 'No se pudo conectar con el servidor';
      default:
        return 'Ha ocurrido un error inesperado';
    }
  }
  return 'Ha ocurrido un error inesperado';
}

function modelStatusText(status: ModelStatus): string {
  switch (status.source) {
    case 'loading':
      return 'Cargando modelo 3D…';
    case 'glb':
      return 'Modelo 3D cargado';
    case 'fallback':
      return `Usando el caza esquemático (${status.reason})`;
  }
}

export default function AircraftDashboardPage() {
  const { user, logout } = useAuth();

  const [fleet, setFleet] = useState<AircraftListItem[]>([]);
  const [fleetStatus, setFleetStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  );
  const [fleetError, setFleetError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const [modelStatus, setModelStatus] = useState<ModelStatus>({
    source: 'loading',
  });
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [repairTarget, setRepairTarget] = useState<ComponentDiagnostics | null>(
    null
  );
  const [repairNotes, setRepairNotes] = useState('');
  const [isRepairing, setIsRepairing] = useState(false);
  const [repairError, setRepairError] = useState<string | null>(null);
  const [repairSuccess, setRepairSuccess] = useState<string | null>(null);

  const loadFleet = useCallback(async () => {
    setFleetStatus('loading');
    setFleetError(null);
    try {
      const response = await listAircraft();
      setFleet(response.aircraft);
      setFleetStatus('ready');
      setSelectedId((prev) => {
        if (prev !== null && response.aircraft.some((a) => a.id === prev)) {
          return prev;
        }
        return response.aircraft[0]?.id ?? null;
      });
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        void logout();
        return;
      }
      setFleetStatus('error');
      setFleetError(
        err instanceof ApiError
          ? err.message
          : 'No se pudo cargar la lista de aeronaves'
      );
    }
  }, [logout]);

  useEffect(() => {
    void loadFleet();
  }, [loadFleet]);

  const {
    data: diagnostics,
    status: diagStatus,
    error: diagError,
    lastUpdated,
    refresh,
  } = useDiagnostics(selectedId);

  useEffect(() => {
    if (lastUpdated === null) {
      return;
    }
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lastUpdated]);

  const handleModelStatus = useCallback((next: ModelStatus) => {
    setModelStatus(next);
  }, []);

  const isMechanic = user?.role === 'MECHANIC';

  const handleOpenRepair = (component: ComponentDiagnostics) => {
    setRepairTarget(component);
    setRepairNotes('');
    setRepairError(null);
    setRepairSuccess(null);
  };

  const handleCancelRepair = () => {
    if (isRepairing) {
      return;
    }
    setRepairTarget(null);
    setRepairNotes('');
    setRepairError(null);
  };

  const handleConfirmRepair = async () => {
    if (!repairTarget || isRepairing) {
      return;
    }

    setIsRepairing(true);
    setRepairError(null);

    try {
      const result = await repairComponent(repairTarget.id, repairNotes);
      const repairedName = repairTarget.component_name;
      const beforePct = formatPercentShort(
        result.maintenance_action.fatigue_before
      );
      setRepairSuccess(
        `Pieza reparada: ${repairedName} pasa de ${beforePct} % a 0 %`
      );
      setRepairTarget(null);
      setRepairNotes('');
      refresh();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        void logout();
        return;
      }
      setRepairError(mapRepairError(err));
    } finally {
      setIsRepairing(false);
    }
  };

  const fatigueMap = useMemo(() => {
    if (!diagnostics) {
      return emptyFatigue();
    }
    return diagnosticsToFatigueMap(diagnostics.components);
  }, [diagnostics]);

  const secondsSinceUpdate =
    lastUpdated === null
      ? null
      : Math.max(0, Math.floor((nowMs - lastUpdated.getTime()) / 1000));

  if (fleetStatus === 'loading') {
    return (
      <div className="flex h-full items-center justify-center bg-slate-950 text-sm text-slate-300">
        Cargando flota…
      </div>
    );
  }

  if (fleetStatus === 'error') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-slate-950 px-4 text-center">
        <p className="text-sm text-red-300">
          {fleetError ?? 'Error al cargar la flota'}
        </p>
        <button
          type="button"
          onClick={() => void loadFleet()}
          className="rounded border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (fleet.length === 0) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-950 px-4 text-sm text-slate-400">
        No hay aeronaves disponibles
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col md:flex-row">
      <main className="relative min-h-[45vh] flex-1 bg-gradient-to-b from-slate-900 to-slate-950">
        {diagnostics !== null ? (
          <AircraftCanvas
            url={`/models/${diagnostics.aircraft.model_file}`}
            fatigue={fatigueMap}
            forceFallback={false}
            showStats={false}
            onStatus={handleModelStatus}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            {diagStatus === 'error'
              ? 'No se pudo cargar el visor para esta aeronave.'
              : 'Cargando diagnóstico de la aeronave…'}
          </div>
        )}

        <div className="pointer-events-none absolute bottom-3 left-3 rounded bg-slate-950/75 px-2.5 py-1 text-xs text-slate-300">
          {diagnostics !== null ? modelStatusText(modelStatus) : 'Esperando datos…'}
        </div>
      </main>

      <aside className="w-full overflow-y-auto border-t border-slate-800 bg-slate-950 p-5 md:w-[32rem] md:border-l md:border-t-0">
        <div className="flex flex-col gap-3 border-b border-slate-800 pb-4">
          <div>
            <label
              htmlFor="aircraft-select"
              className="block text-xs font-medium uppercase tracking-wider text-slate-400"
            >
              Aeronave seleccionada
            </label>
            <select
              id="aircraft-select"
              value={selectedId ?? ''}
              onChange={(e) => {
                setModelStatus({ source: 'loading' });
                setRepairTarget(null);
                setRepairNotes('');
                setRepairError(null);
                setRepairSuccess(null);
                setSelectedId(Number(e.target.value));
              }}
              className="mt-1.5 w-full rounded border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              {fleet.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.tail_number} — {item.model_name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              {secondsSinceUpdate !== null
                ? `Actualizado hace ${secondsSinceUpdate} segundos`
                : 'Sin actualizar todavía'}
            </span>
            <button
              type="button"
              onClick={refresh}
              className="rounded border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              Actualizar ahora
            </button>
          </div>

          {diagStatus === 'ready' && diagError !== null && (
            <p
              role="status"
              className="rounded border border-amber-800/80 bg-amber-950/60 px-3 py-2 text-xs text-amber-200"
            >
              No se pudo actualizar ({diagError}). Mostrando los últimos datos disponibles.
            </p>
          )}
        </div>

        {diagStatus === 'loading' && diagnostics === null && (
          <p className="mt-6 text-sm text-slate-400">Cargando diagnóstico…</p>
        )}

        {diagStatus === 'error' && diagnostics === null && (
          <div className="mt-6 rounded border border-red-800 bg-red-950/60 p-4 text-sm text-red-200">
            <p>{diagError ?? 'No se pudo cargar el diagnóstico.'}</p>
            <button
              type="button"
              onClick={refresh}
              className="mt-3 rounded border border-red-700 px-3 py-1 text-xs text-red-100 hover:bg-red-900/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              Reintentar
            </button>
          </div>
        )}

        {diagnostics !== null && (
          <>
            <section className="mt-5 rounded border border-slate-800 bg-slate-900/50 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h1 className="text-lg font-semibold text-slate-100">
                    {diagnostics.aircraft.tail_number}
                  </h1>
                  <p className="text-sm text-slate-300">
                    {diagnostics.aircraft.model_name}
                  </p>
                </div>
                <span
                  className={`rounded border px-2.5 py-1 text-xs font-medium ${STATUS_BADGES[diagnostics.aircraft.status].className}`}
                >
                  {STATUS_BADGES[diagnostics.aircraft.status].label}
                </span>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div>
                  <dt className="text-slate-400">Unidad</dt>
                  <dd className="font-medium text-slate-200">
                    {diagnostics.aircraft.unit}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Base de origen</dt>
                  <dd className="font-medium text-slate-200">
                    {diagnostics.aircraft.home_base.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Horas totales de vuelo</dt>
                  <dd className="font-medium tabular-nums text-slate-200">
                    {diagnostics.aircraft.total_flight_hours.toFixed(2)} h
                  </dd>
                </div>
              </dl>
            </section>

            {user?.role === 'PILOT' && (
              <MissionForm
                aircraftId={diagnostics.aircraft.id}
                defaultBaseId={diagnostics.aircraft.home_base.id}
                isGrounded={diagnostics.aircraft.status === 'GROUNDED'}
                onSuccess={refresh}
              />
            )}

            <section className="mt-6">
              <h2 className="text-sm font-medium text-slate-200">
                Componentes y fatiga
              </h2>

              {isMechanic && repairSuccess !== null && (
                <p
                  role="status"
                  className="mt-3 rounded border border-emerald-800 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200"
                >
                  {repairSuccess}
                </p>
              )}

              {isMechanic && repairTarget !== null && (
                <div className="mt-3 rounded border border-amber-700/80 bg-slate-900 p-3.5 text-xs">
                  <p className="font-medium text-slate-100">
                    ¿Certificar la reparación de «{repairTarget.component_name}» (
                    {formatPercentShort(repairTarget.fatigue_percentage)} %)?
                  </p>

                  <div className="mt-2.5">
                    <label
                      htmlFor="repair-notes"
                      className="block text-[11px] font-medium text-slate-300"
                    >
                      Notas de mantenimiento (opcional, máx. 500 caracteres)
                    </label>
                    <textarea
                      id="repair-notes"
                      rows={2}
                      maxLength={500}
                      value={repairNotes}
                      onChange={(e) => setRepairNotes(e.target.value)}
                      disabled={isRepairing}
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-50"
                      placeholder="Describe la inspección o sustitución realizada…"
                    />
                  </div>

                  {repairError !== null && (
                    <p
                      role="alert"
                      className="mt-2 rounded border border-red-800 bg-red-950/70 px-2.5 py-1.5 text-xs text-red-200"
                    >
                      {repairError}
                    </p>
                  )}

                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleCancelRepair}
                      disabled={isRepairing}
                      className="rounded border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleConfirmRepair()}
                      disabled={isRepairing}
                      className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isRepairing ? 'Confirmando…' : 'Confirmar'}
                    </button>
                  </div>
                </div>
              )}

              {diagnostics.components.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  Sin componentes registrados.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-2 font-medium">Pieza</th>
                        <th className="py-2 px-2 font-medium">Fatiga</th>
                        <th className="py-2 px-2 font-medium">
                          Última inspección
                        </th>
                        <th className="py-2 pl-2 text-right font-medium">
                          Horas restantes
                        </th>
                        {isMechanic && (
                          <th className="py-2 pl-2 text-right font-medium">
                            Acción
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {diagnostics.components.map((component) => {
                        const color = fatigueToCss(component.fatigue_percentage);
                        const widthPct = Math.min(
                          100,
                          Math.max(0, component.fatigue_percentage)
                        );
                        return (
                          <tr key={component.id}>
                            <td className="py-2.5 pr-2 text-slate-200">
                              {component.component_name}
                            </td>
                            <td className="py-2.5 px-2">
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-800">
                                  <div
                                    className="h-full transition-all"
                                    style={{
                                      width: `${widthPct}%`,
                                      backgroundColor: color,
                                    }}
                                  />
                                </div>
                                <span className="tabular-nums text-slate-300">
                                  {component.fatigue_percentage.toFixed(1)}%
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-slate-400">
                              {formatInspectionDate(
                                component.last_inspection_date
                              )}
                            </td>
                            <td className="py-2.5 pl-2 text-right tabular-nums text-slate-300">
                              {formatRemainingHours(
                                component.estimated_hours_to_threshold
                              )}
                            </td>
                            {isMechanic && (
                              <td className="py-2.5 pl-2 text-right">
                                {component.fatigue_percentage > 0 && (
                                  <button
                                    type="button"
                                    disabled={isRepairing}
                                    onClick={() => handleOpenRepair(component)}
                                    className="rounded border border-sky-700 bg-sky-950/60 px-2.5 py-1 text-xs font-medium text-sky-200 hover:bg-sky-900/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    Reparar
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <ul className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-400">
                <li className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: fatigueToCss(0) }}
                  />
                  &lt; {THRESHOLD_WARN}% OK
                </li>
                <li className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: fatigueToCss(THRESHOLD_WARN) }}
                  />
                  {THRESHOLD_WARN}–{THRESHOLD_ALERT}% Atención
                </li>
                <li className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: fatigueToCss(THRESHOLD_ALERT) }}
                  />
                  ≥ {THRESHOLD_ALERT}% Mantenimiento
                </li>
              </ul>
            </section>

            <section className="mt-6">
              <h2 className="text-sm font-medium text-slate-200">
                Últimas misiones
              </h2>
              {diagnostics.recent_missions.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  Sin misiones registradas.
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {diagnostics.recent_missions.map((mission) => (
                    <li
                      key={mission.id}
                      className="rounded border border-slate-800 bg-slate-900/40 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between text-slate-200">
                        <span className="font-medium">{mission.pilot_name}</span>
                        <span className="tabular-nums text-slate-400">
                          {formatMissionDate(mission.mission_date)}
                        </span>
                      </div>
                      <div className="mt-1 flex gap-4 tabular-nums text-slate-400">
                        <span>G máx: {mission.max_g_force} g</span>
                        <span>Duración: {mission.flight_hours} h</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        <p className="mt-8 border-t border-slate-800 pt-4 text-xs text-slate-500">
          Datos simulados. Proyecto sin relación oficial con ninguna fuerza armada ni fabricante.
        </p>
      </aside>
    </div>
  );
}
