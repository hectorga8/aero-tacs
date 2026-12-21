import { RATE_WINDOW_MISSIONS, THRESHOLD_MAINTENANCE } from './fatigueConfig.js';

export interface FatigueRateEvent {
  delta: number;
  flightHours: number;
}

/**
 * Calcula la tasa media de desgaste por hora de vuelo usando como máximo
 * las últimas RATE_WINDOW_MISSIONS misiones registradas.
 */
export function averageRatePerHour(events: FatigueRateEvent[]): number | null {
  if (events.length === 0) {
    return null;
  }

  const recentEvents = events.slice(-RATE_WINDOW_MISSIONS);
  let totalDelta = 0;
  let totalHours = 0;

  for (const event of recentEvents) {
    totalDelta += event.delta;
    totalHours += event.flightHours;
  }

  if (totalHours <= 0) {
    return null;
  }

  return totalDelta / totalHours;
}

/**
 * Estima linealmente las horas de vuelo restantes hasta alcanzar el umbral (75 % por defecto).
 */
export function estimateHoursToThreshold(
  current: number,
  ratePerHour: number | null,
  threshold = THRESHOLD_MAINTENANCE
): number | null {
  if (current >= threshold) {
    return 0;
  }
  if (ratePerHour === null || ratePerHour <= 0) {
    return null;
  }
  return (threshold - current) / ratePerHour;
}
