import type {
  AirBase,
  BaseWeather,
  TelemetryInput,
  TelemetryResult,
} from '../types/mission';
import { apiRequest } from './client';

export async function listAirBases(): Promise<AirBase[]> {
  const data = await apiRequest<{ air_bases: AirBase[] }>('/air-bases', {
    method: 'GET',
  });
  return data.air_bases;
}

export async function getBaseWeather(baseId: number): Promise<BaseWeather> {
  const data = await apiRequest<{ weather: BaseWeather }>(
    `/air-bases/${baseId}/weather`,
    { method: 'GET' }
  );
  return data.weather;
}

export async function registerTelemetry(
  input: TelemetryInput
): Promise<TelemetryResult> {
  return apiRequest<TelemetryResult>('/missions/telemetry', {
    method: 'POST',
    body: input,
  });
}
