import {
  G_REF,
  T_REF,
  THRESHOLD_GROUNDED,
  THRESHOLD_MAINTENANCE,
  WEATHER_FACTOR_MAX,
} from './fatigueConfig.js';

export interface FatigueProfile {
  k: number;
  wG: number;
  wTemp: number;
  wBase: number;
  mG: number;
  pTemp: number;
  driverLandings: boolean;
}

export interface MissionInput {
  maxG: number;
  maxEngineTemp: number;
  flightHours: number;
  landings: number;
  weatherFactor: number;
}

export type AircraftStatus = 'OPERATIONAL' | 'MAINTENANCE' | 'GROUNDED';

/**
 * Calcula el factor multiplicador meteorológico acotado en [1.0, 1.5].
 * Si falta algún dato (null), su penalización vale 0.
 */
export function computeWeatherFactor(
  gustMs: number | null,
  airTempC: number | null
): number {
  const windPenalty = gustMs === null ? 0 : 0.02 * Math.max(0, gustMs - 10);
  const tempPenalty =
    airTempC === null ? 0 : 0.01 * Math.max(0, Math.abs(airTempC - 15) - 15);
  const raw = 1 + windPenalty + tempPenalty;
  return Math.min(WEATHER_FACTOR_MAX, Math.max(1.0, raw));
}

/**
 * Calcula el índice de estrés adimensional de una pieza para una misión.
 * Usa |maxG| para evitar potencias fraccionarias inválidas con G negativas.
 */
export function computeStress(
  profile: FatigueProfile,
  maxG: number,
  maxEngineTemp: number
): number {
  const gTerm = profile.wG * Math.pow(Math.abs(maxG) / G_REF, profile.mG);
  const tempTerm = profile.wTemp * Math.pow(maxEngineTemp / T_REF, profile.pTemp);
  return gTerm + tempTerm + profile.wBase;
}

/**
 * Calcula el incremento (delta) de fatiga en puntos porcentuales para un componente.
 */
export function computeDelta(
  profile: FatigueProfile,
  mission: MissionInput
): number {
  const driver = profile.driverLandings ? mission.landings : mission.flightHours;
  const stress = computeStress(profile, mission.maxG, mission.maxEngineTemp);
  return profile.k * driver * stress * mission.weatherFactor;
}

/**
 * Suma el incremento a la fatiga actual, aplicando el tope del 100 % y redondeo a 2 decimales.
 */
export function applyDelta(current: number, delta: number): number {
  const clamped = Math.min(100, current + delta);
  return Math.round((clamped + Number.EPSILON) * 100) / 100;
}

/**
 * Determina el estado operativo global de la aeronave según la fatiga de sus componentes.
 */
export function computeAircraftStatus(percentages: number[]): AircraftStatus {
  if (percentages.some((p) => p >= THRESHOLD_GROUNDED)) {
    return 'GROUNDED';
  }
  if (percentages.some((p) => p >= THRESHOLD_MAINTENANCE)) {
    return 'MAINTENANCE';
  }
  return 'OPERATIONAL';
}
