import type {
  AircraftDiagnosticsResponse,
  AircraftListResponse,
} from '../types/aircraft';
import { apiRequest } from './client';

export async function listAircraft(): Promise<AircraftListResponse> {
  return apiRequest<AircraftListResponse>('/aircraft', { method: 'GET' });
}

export async function getDiagnostics(
  id: number
): Promise<AircraftDiagnosticsResponse> {
  return apiRequest<AircraftDiagnosticsResponse>(`/aircraft/${id}/diagnostics`, {
    method: 'GET',
  });
}
