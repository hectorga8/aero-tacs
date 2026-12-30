import type { AircraftStatus } from './aircraft';

export interface AirBase {
  id: number;
  name: string;
  icao_code: string;
}

export interface BaseWeather {
  available: boolean;
  wind_gust_ms: number | null;
  temperature_c: number | null;
  severity_index: number;
}

export interface TelemetryInput {
  aircraft_id: number;
  base_id: number;
  max_g_force: number;
  max_engine_temp: number;
  flight_hours: number;
  landings: number;
}

export interface TelemetryDelta {
  component_id: number;
  mesh_node_name: string;
  delta: number;
  fatigue_after: number;
}

export interface TelemetryMission {
  id: number;
  aircraft_id: number;
  base_id: number;
  max_g_force: number;
  max_engine_temp: number;
  flight_hours: number;
  landings: number;
  weather_severity_index: number;
  weather_available: boolean;
  mission_date: string;
}

export interface TelemetryResult {
  mission: TelemetryMission;
  deltas: TelemetryDelta[];
  aircraft: {
    id: number;
    status: AircraftStatus;
    total_flight_hours: number;
  };
}
