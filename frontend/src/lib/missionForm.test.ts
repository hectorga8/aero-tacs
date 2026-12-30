import { describe, expect, it } from 'vitest';
import {
  MAX_TELEMETRY_FILE_BYTES,
  parseTelemetryFile,
  validateMissionForm,
} from './missionForm';

const VALID_FORM = {
  base_id: '1',
  max_g_force: '6.5',
  max_engine_temp: '820',
  flight_hours: '1.5',
  landings: '2',
};

describe('validateMissionForm', () => {
  it('devuelve un objeto vacío cuando todos los valores son válidos', () => {
    expect(validateMissionForm(VALID_FORM)).toEqual({});
  });

  it('acepta los límites exactos dentro de rango', () => {
    expect(
      validateMissionForm({
        base_id: 1,
        max_g_force: -3,
        max_engine_temp: 200,
        flight_hours: 0.01,
        landings: 0,
      })
    ).toEqual({});

    expect(
      validateMissionForm({
        base_id: 1,
        max_g_force: 12,
        max_engine_temp: 1200,
        flight_hours: 12,
        landings: 10,
      })
    ).toEqual({});
  });

  it('rechaza cada límite justo por fuera del rango permitido', () => {
    const tooLow = validateMissionForm({
      base_id: 0,
      max_g_force: -3.1,
      max_engine_temp: 199.9,
      flight_hours: 0,
      landings: -1,
    });
    expect(tooLow.base_id).toBeDefined();
    expect(tooLow.max_g_force).toBeDefined();
    expect(tooLow.max_engine_temp).toBeDefined();
    expect(tooLow.flight_hours).toBeDefined();
    expect(tooLow.landings).toBeDefined();

    const tooHigh = validateMissionForm({
      base_id: 1.5,
      max_g_force: 12.1,
      max_engine_temp: 1200.1,
      flight_hours: 12.1,
      landings: 11,
    });
    expect(tooHigh.base_id).toBeDefined();
    expect(tooHigh.max_g_force).toBeDefined();
    expect(tooHigh.max_engine_temp).toBeDefined();
    expect(tooHigh.flight_hours).toBeDefined();
    expect(tooHigh.landings).toBeDefined();

    // Aterrizajes decimales también deben rechazarse
    const decimalLandings = validateMissionForm({
      ...VALID_FORM,
      landings: '1.5',
    });
    expect(decimalLandings.landings).toBeDefined();
  });

  it('rechaza campos vacíos, NaN e Infinity', () => {
    const emptyErrors = validateMissionForm({
      base_id: '',
      max_g_force: '',
      max_engine_temp: '   ',
      flight_hours: '',
      landings: '',
    });
    expect(Object.keys(emptyErrors)).toHaveLength(5);

    const nanErrors = validateMissionForm({
      base_id: Number.NaN,
      max_g_force: Number.NaN,
      max_engine_temp: Number.NaN,
      flight_hours: Number.NaN,
      landings: Number.NaN,
    });
    expect(Object.keys(nanErrors)).toHaveLength(5);

    const infErrors = validateMissionForm({
      base_id: Number.POSITIVE_INFINITY,
      max_g_force: Number.POSITIVE_INFINITY,
      max_engine_temp: Number.NEGATIVE_INFINITY,
      flight_hours: Number.POSITIVE_INFINITY,
      landings: Number.POSITIVE_INFINITY,
    });
    expect(Object.keys(infErrors)).toHaveLength(5);
  });
});

describe('parseTelemetryFile', () => {
  it('lee un JSON válido e ignora claves desconocidas', () => {
    const json = JSON.stringify({
      aircraft_id: 1,
      base_id: 2,
      max_g_force: 7.5,
      max_engine_temp: 850,
      flight_hours: 1.75,
      landings: 1,
      extra_field: 'se ignora',
    });

    const result = parseTelemetryFile(json);
    expect(result).toEqual({
      ok: true,
      values: {
        base_id: 2,
        max_g_force: 7.5,
        max_engine_temp: 850,
        flight_hours: 1.75,
        landings: 1,
      },
    });
  });

  it('acepta JSON válido sin base_id opcional', () => {
    const json = JSON.stringify({
      max_g_force: 5,
      max_engine_temp: 600,
      flight_hours: 1,
      landings: 1,
    });

    const result = parseTelemetryFile(json);
    expect(result).toEqual({
      ok: true,
      values: {
        max_g_force: 5,
        max_engine_temp: 600,
        flight_hours: 1,
        landings: 1,
      },
    });
  });

  it('rechaza JSON roto o que no sea un objeto', () => {
    expect(parseTelemetryFile('{mal formado').ok).toBe(false);
    expect(parseTelemetryFile('[1, 2, 3]').ok).toBe(false);
  });

  it('rechaza claves con texto en lugar de número o campos faltantes', () => {
    const stringValue = JSON.stringify({
      max_g_force: '7.5',
      max_engine_temp: 800,
      flight_hours: 1.5,
      landings: 1,
    });
    expect(parseTelemetryFile(stringValue).ok).toBe(false);

    const missingField = JSON.stringify({
      max_g_force: 7.5,
      max_engine_temp: 800,
      flight_hours: 1.5,
    });
    expect(parseTelemetryFile(missingField).ok).toBe(false);

    const badBaseId = JSON.stringify({
      base_id: '1',
      max_g_force: 7.5,
      max_engine_temp: 800,
      flight_hours: 1.5,
      landings: 1,
    });
    expect(parseTelemetryFile(badBaseId).ok).toBe(false);
  });

  it('rechaza archivos que superen los 10 KB antes de analizarlos', () => {
    // Creamos un texto inválido de > 10 KB; como se comprueba el tamaño antes, devuelve el error de tamaño.
    const hugeInvalidText = 'x'.repeat(MAX_TELEMETRY_FILE_BYTES + 1);
    const result = parseTelemetryFile(hugeInvalidText);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('10 KB');
    }
  });
});
