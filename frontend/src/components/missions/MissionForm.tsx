import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { ApiError } from '../../api/client';
import {
  getBaseWeather,
  listAirBases,
  registerTelemetry,
} from '../../api/missions';
import { useAuth } from '../../context/AuthContext';
import {
  MAX_TELEMETRY_FILE_BYTES,
  parseTelemetryFile,
  validateMissionForm,
  type MissionFormErrors,
} from '../../lib/missionForm';
import type { AircraftStatus } from '../../types/aircraft';
import { COMPONENT_LABELS, type ComponentKey } from '../../types/components';
import type { AirBase, BaseWeather, TelemetryResult } from '../../types/mission';

export interface MissionFormProps {
  aircraftId: number;
  defaultBaseId: number;
  isGrounded: boolean;
  onSuccess: () => void;
}

const STATUS_LABELS: Record<AircraftStatus, string> = {
  OPERATIONAL: 'Operativa',
  MAINTENANCE: 'En mantenimiento',
  GROUNDED: 'En tierra',
};

function mapSubmitError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'AIRCRAFT_GROUNDED':
        return 'La aeronave está en tierra y no puede registrar misiones';
      case 'NOT_FOUND':
        return 'No se encontró la aeronave o la base';
      case 'FORBIDDEN':
        return 'Solo los pilotos pueden registrar misiones';
      case 'VALIDATION_ERROR':
        return 'Revisa los datos introducidos';
      case 'NETWORK_ERROR':
        return 'No se pudo conectar con el servidor';
      default:
        return 'Ha ocurrido un error inesperado';
    }
  }
  return 'Ha ocurrido un error inesperado';
}

function formatNumberEs(value: number, decimals: number): string {
  return value.toLocaleString('es-ES', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function componentDisplayName(meshNodeName: string): string {
  if (meshNodeName in COMPONENT_LABELS) {
    return COMPONENT_LABELS[meshNodeName as ComponentKey];
  }
  return meshNodeName;
}

export default function MissionForm({
  aircraftId,
  defaultBaseId,
  isGrounded,
  onSuccess,
}: MissionFormProps) {
  const { user, logout } = useAuth();

  const [bases, setBases] = useState<AirBase[]>([]);
  const [basesLoading, setBasesLoading] = useState(true);
  const [basesError, setBasesError] = useState<string | null>(null);

  const [baseId, setBaseId] = useState<string>(String(defaultBaseId));
  const [maxGForce, setMaxGForce] = useState('');
  const [maxEngineTemp, setMaxEngineTemp] = useState('');
  const [flightHours, setFlightHours] = useState('');
  const [landings, setLandings] = useState('1');

  const [weatherState, setWeatherState] = useState<
    | { status: 'loading' }
    | { status: 'ready'; data: BaseWeather }
    | { status: 'unavailable' }
  >({ status: 'loading' });

  const [fieldErrors, setFieldErrors] = useState<MissionFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<TelemetryResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Reiniciamos la base seleccionada y los mensajes cuando cambia la aeronave activa.
  useEffect(() => {
    setBaseId(String(defaultBaseId));
    setFieldErrors({});
    setFormError(null);
    setLastResult(null);
  }, [aircraftId, defaultBaseId]);

  // Carga del catálogo de bases aéreas.
  useEffect(() => {
    let cancelled = false;

    async function fetchBases() {
      setBasesLoading(true);
      setBasesError(null);
      try {
        const list = await listAirBases();
        if (cancelled) return;
        setBases(list);
        setBaseId((prev) => {
          if (list.some((b) => String(b.id) === prev)) {
            return prev;
          }
          if (list.some((b) => b.id === defaultBaseId)) {
            return String(defaultBaseId);
          }
          return list[0] ? String(list[0].id) : '';
        });
      } catch (err: unknown) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          void logout();
          return;
        }
        setBasesError('No se pudo cargar el catálogo de bases aéreas');
      } finally {
        if (!cancelled) {
          setBasesLoading(false);
        }
      }
    }

    void fetchBases();

    return () => {
      cancelled = true;
    };
  }, [defaultBaseId, logout]);

  // Consulta del clima cada vez que cambia la base seleccionada.
  useEffect(() => {
    const parsedBaseId = Number(baseId);
    if (!Number.isInteger(parsedBaseId) || parsedBaseId <= 0) {
      setWeatherState({ status: 'unavailable' });
      return;
    }

    let cancelled = false;
    setWeatherState({ status: 'loading' });

    async function fetchWeather() {
      try {
        const weather = await getBaseWeather(parsedBaseId);
        if (cancelled) return;
        if (!weather.available) {
          setWeatherState({ status: 'unavailable' });
        } else {
          setWeatherState({ status: 'ready', data: weather });
        }
      } catch (err: unknown) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          void logout();
          return;
        }
        setWeatherState({ status: 'unavailable' });
      }
    }

    void fetchWeather();

    return () => {
      cancelled = true;
    };
  }, [baseId, logout]);

  if (user?.role !== 'PILOT') {
    return null;
  }

  async function handleFileChange(
    event: ChangeEvent<HTMLInputElement>
  ): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setFormError(null);

    if (file.size > MAX_TELEMETRY_FILE_BYTES) {
      setFormError('El archivo supera el tamaño máximo permitido (10 KB)');
      return;
    }

    try {
      const content = await file.text();
      const parsed = parseTelemetryFile(content);
      if (!parsed.ok) {
        setFormError(parsed.error);
        return;
      }

      setMaxGForce(String(parsed.values.max_g_force));
      setMaxEngineTemp(String(parsed.values.max_engine_temp));
      setFlightHours(String(parsed.values.flight_hours));
      setLandings(String(parsed.values.landings));

      if (
        parsed.values.base_id !== undefined &&
        bases.some((b) => b.id === parsed.values.base_id)
      ) {
        setBaseId(String(parsed.values.base_id));
      }

      setFieldErrors({});
      setLastResult(null);
    } catch {
      setFormError('No se pudo leer el archivo seleccionado');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (isSubmitting || isGrounded) {
      return;
    }

    setFormError(null);

    const errors = validateMissionForm({
      base_id: baseId,
      max_g_force: maxGForce,
      max_engine_temp: maxEngineTemp,
      flight_hours: flightHours,
      landings,
    });

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = await registerTelemetry({
        aircraft_id: aircraftId,
        base_id: Number(baseId),
        max_g_force: Number(maxGForce),
        max_engine_temp: Number(maxEngineTemp),
        flight_hours: Number(flightHours),
        landings: Number(landings),
      });

      setLastResult(result);
      onSuccess();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        void logout();
        return;
      }
      setFormError(mapSubmitError(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  const formDisabled = isGrounded || isSubmitting;

  return (
    <section className="mt-6 rounded border border-slate-800 bg-slate-900/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-100">
          Registrar telemetría de misión
        </h2>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={(e) => void handleFileChange(e)}
            disabled={formDisabled}
            className="hidden"
          />
          <button
            type="button"
            disabled={formDisabled}
            onClick={() => fileInputRef.current?.click()}
            className="rounded border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cargar desde archivo JSON
          </button>
        </div>
      </div>

      {isGrounded && (
        <p
          role="status"
          className="mt-3 rounded border border-red-800 bg-red-950/70 px-3 py-2 text-xs text-red-200"
        >
          La aeronave está en tierra y no puede volar hasta su reparación
        </p>
      )}

      {basesError !== null && (
        <p
          role="alert"
          className="mt-3 rounded border border-red-800 bg-red-950/70 px-3 py-2 text-xs text-red-200"
        >
          {basesError}
        </p>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3" noValidate>
        <fieldset disabled={formDisabled} className="space-y-3">
          <div>
            <label
              htmlFor="mission-base"
              className="block text-xs font-medium text-slate-300"
            >
              Base de operación
            </label>
            <select
              id="mission-base"
              value={baseId}
              onChange={(e) => setBaseId(e.target.value)}
              disabled={formDisabled || basesLoading}
              aria-invalid={fieldErrors.base_id !== undefined}
              aria-describedby={fieldErrors.base_id ? 'mission-base-error' : undefined}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-50"
            >
              {bases.length === 0 && (
                <option value="">
                  {basesLoading ? 'Cargando bases…' : 'Sin bases disponibles'}
                </option>
              )}
              {bases.map((base) => (
                <option key={base.id} value={base.id}>
                  {base.name} ({base.icao_code})
                </option>
              ))}
            </select>
            {fieldErrors.base_id && (
              <p id="mission-base-error" className="mt-1 text-xs text-red-300">
                {fieldErrors.base_id}
              </p>
            )}

            <p className="mt-1.5 rounded border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-[11px] text-slate-300">
              {weatherState.status === 'loading' && 'Consultando clima de la base…'}
              {weatherState.status === 'unavailable' &&
                'Clima no disponible: se aplicará factor 1,0'}
              {weatherState.status === 'ready' &&
                `Racha ${formatNumberEs(weatherState.data.wind_gust_ms ?? 0, 1)} m/s · Temperatura ${formatNumberEs(weatherState.data.temperature_c ?? 0, 1)} °C · Factor de estrés ×${formatNumberEs(weatherState.data.severity_index, 2)}`}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="mission-max-g"
                className="block text-xs font-medium text-slate-300"
              >
                G máxima
              </label>
              <input
                id="mission-max-g"
                type="number"
                step="0.1"
                value={maxGForce}
                onChange={(e) => setMaxGForce(e.target.value)}
                aria-invalid={fieldErrors.max_g_force !== undefined}
                aria-describedby={
                  fieldErrors.max_g_force ? 'mission-max-g-error' : undefined
                }
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-50"
              />
              {fieldErrors.max_g_force && (
                <p id="mission-max-g-error" className="mt-1 text-[11px] text-red-300">
                  {fieldErrors.max_g_force}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="mission-engine-temp"
                className="block text-xs font-medium text-slate-300"
              >
                Temp. motor (°C)
              </label>
              <input
                id="mission-engine-temp"
                type="number"
                step="1"
                value={maxEngineTemp}
                onChange={(e) => setMaxEngineTemp(e.target.value)}
                aria-invalid={fieldErrors.max_engine_temp !== undefined}
                aria-describedby={
                  fieldErrors.max_engine_temp
                    ? 'mission-engine-temp-error'
                    : undefined
                }
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-50"
              />
              {fieldErrors.max_engine_temp && (
                <p
                  id="mission-engine-temp-error"
                  className="mt-1 text-[11px] text-red-300"
                >
                  {fieldErrors.max_engine_temp}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="mission-flight-hours"
                className="block text-xs font-medium text-slate-300"
              >
                Horas de vuelo
              </label>
              <input
                id="mission-flight-hours"
                type="number"
                step="0.1"
                value={flightHours}
                onChange={(e) => setFlightHours(e.target.value)}
                aria-invalid={fieldErrors.flight_hours !== undefined}
                aria-describedby={
                  fieldErrors.flight_hours
                    ? 'mission-flight-hours-error'
                    : undefined
                }
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-50"
              />
              {fieldErrors.flight_hours && (
                <p
                  id="mission-flight-hours-error"
                  className="mt-1 text-[11px] text-red-300"
                >
                  {fieldErrors.flight_hours}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="mission-landings"
                className="block text-xs font-medium text-slate-300"
              >
                Aterrizajes
              </label>
              <input
                id="mission-landings"
                type="number"
                step="1"
                value={landings}
                onChange={(e) => setLandings(e.target.value)}
                aria-invalid={fieldErrors.landings !== undefined}
                aria-describedby={
                  fieldErrors.landings ? 'mission-landings-error' : undefined
                }
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-50"
              />
              {fieldErrors.landings && (
                <p
                  id="mission-landings-error"
                  className="mt-1 text-[11px] text-red-300"
                >
                  {fieldErrors.landings}
                </p>
              )}
            </div>
          </div>
        </fieldset>

        {formError !== null && (
          <div
            role="alert"
            className="rounded border border-red-800 bg-red-950/70 px-3 py-2 text-xs text-red-200"
          >
            {formError}
          </div>
        )}

        <button
          type="submit"
          disabled={formDisabled || bases.length === 0}
          className="w-full rounded bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? 'Registrando…' : 'Registrar misión'}
        </button>
      </form>

      {lastResult !== null && (
        <div
          role="status"
          className="mt-4 rounded border border-emerald-800 bg-emerald-950/40 p-3 text-xs text-emerald-100"
        >
          <p className="font-semibold text-emerald-300">
            Misión registrada · Estado actual:{' '}
            {STATUS_LABELS[lastResult.aircraft.status]}
          </p>
          <ul className="mt-2 space-y-1 text-slate-200">
            {lastResult.deltas.map((d) => (
              <li key={d.component_id} className="tabular-nums">
                {componentDisplayName(d.mesh_node_name)}: +
                {formatNumberEs(d.delta, 2)} → {formatNumberEs(d.fatigue_after, 2)} %
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
