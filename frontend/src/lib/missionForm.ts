export const MAX_TELEMETRY_FILE_BYTES = 10 * 1024;

export type MissionFormField =
  | 'base_id'
  | 'max_g_force'
  | 'max_engine_temp'
  | 'flight_hours'
  | 'landings';

export interface MissionFormValues {
  base_id?: string | number;
  max_g_force: string | number;
  max_engine_temp: string | number;
  flight_hours: string | number;
  landings: string | number;
}

export type MissionFormErrors = Partial<Record<MissionFormField, string>>;

export interface ParsedTelemetryValues {
  base_id?: number;
  max_g_force: number;
  max_engine_temp: number;
  flight_hours: number;
  landings: number;
}

export type ParseTelemetryFileResult =
  | { ok: true; values: ParsedTelemetryValues }
  | { ok: false; error: string };

function parseFiniteNumber(raw: string | number): number | null {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      return null;
    }
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }
  return Number.isFinite(raw) ? raw : null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Valida los campos del formulario de misión con los mismos rangos que el backend.
 * Devuelve un objeto vacío si todos los valores son válidos.
 */
export function validateMissionForm(values: MissionFormValues): MissionFormErrors {
  const errors: MissionFormErrors = {};

  if (values.base_id !== undefined) {
    const baseId = parseFiniteNumber(values.base_id);
    if (baseId === null || !Number.isInteger(baseId) || baseId <= 0) {
      errors.base_id = 'Selecciona una base aérea válida';
    }
  }

  const maxG = parseFiniteNumber(values.max_g_force);
  if (maxG === null || maxG < -3 || maxG > 12) {
    errors.max_g_force = 'La fuerza G máxima debe estar entre -3 y 12';
  }

  const maxTemp = parseFiniteNumber(values.max_engine_temp);
  if (maxTemp === null || maxTemp < 200 || maxTemp > 1200) {
    errors.max_engine_temp =
      'La temperatura del motor debe estar entre 200 y 1200 °C';
  }

  const flightHours = parseFiniteNumber(values.flight_hours);
  if (flightHours === null || flightHours <= 0 || flightHours > 12) {
    errors.flight_hours =
      'Las horas de vuelo deben ser mayores que 0 y como máximo 12';
  }

  const landings = parseFiniteNumber(values.landings);
  if (
    landings === null ||
    !Number.isInteger(landings) ||
    landings < 0 ||
    landings > 10
  ) {
    errors.landings =
      'Los aterrizajes deben ser un número entero entre 0 y 10';
  }

  return errors;
}

/**
 * Analiza un archivo JSON de telemetría (máximo 10 KB), ignorando claves desconocidas
 * y exigiendo tipos numéricos reales en los campos requeridos.
 */
export function parseTelemetryFile(text: string): ParseTelemetryFileResult {
  // Comprobamos el tamaño en bytes antes de analizar el JSON.
  if (new TextEncoder().encode(text).length > MAX_TELEMETRY_FILE_BYTES) {
    return {
      ok: false,
      error: 'El archivo supera el tamaño máximo permitido (10 KB)',
    };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: 'El archivo no contiene un JSON válido',
    };
  }

  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      error: 'El JSON debe contener un objeto con los datos de la misión',
    };
  }

  const record = raw as Record<string, unknown>;
  const maxG = record['max_g_force'];
  const maxTemp = record['max_engine_temp'];
  const flightHours = record['flight_hours'];
  const landings = record['landings'];

  if (
    !isFiniteNumber(maxG) ||
    !isFiniteNumber(maxTemp) ||
    !isFiniteNumber(flightHours) ||
    !isFiniteNumber(landings)
  ) {
    return {
      ok: false,
      error:
        'El JSON debe incluir valores numéricos para max_g_force, max_engine_temp, flight_hours y landings',
    };
  }

  const values: ParsedTelemetryValues = {
    max_g_force: maxG,
    max_engine_temp: maxTemp,
    flight_hours: flightHours,
    landings,
  };

  if ('base_id' in record && record['base_id'] !== undefined) {
    const baseId = record['base_id'];
    if (!isFiniteNumber(baseId) || !Number.isInteger(baseId) || baseId <= 0) {
      return {
        ok: false,
        error: 'El campo opcional base_id debe ser un entero positivo',
      };
    }
    values.base_id = baseId;
  }

  return { ok: true, values };
}
