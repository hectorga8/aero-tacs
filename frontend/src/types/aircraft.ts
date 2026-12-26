export type AircraftStatus = 'OPERATIONAL' | 'MAINTENANCE' | 'GROUNDED';

export interface AirBaseSummary {
  id: number;
  name: string;
}

export interface AircraftListItem {
  id: number;
  tail_number: string;
  model_name: string;
  unit: string;
  status: AircraftStatus;
  total_flight_hours: number;
  model_file: string;
  home_base: AirBaseSummary;
  max_fatigue_percentage: number;
}

export interface AircraftListResponse {
  aircraft: AircraftListItem[];
}

export interface AircraftDetail {
  id: number;
  tail_number: string;
  model_name: string;
  unit: string;
  status: AircraftStatus;
  total_flight_hours: number;
  model_file: string;
  home_base: AirBaseSummary;
}

export interface ComponentDiagnostics {
  id: number;
  mesh_node_name: string;
  component_name: string;
  component_type: string;
  fatigue_percentage: number;
  last_inspection_date: string | null;
  estimated_hours_to_threshold: number | null;
}

export interface RecentMission {
  id: number;
  mission_date: string;
  max_g_force: number;
  max_engine_temp: number;
  flight_hours: number;
  landings: number;
  weather_severity_index: number;
  weather_available: boolean;
  pilot_name: string;
}

export interface AircraftDiagnosticsResponse {
  aircraft: AircraftDetail;
  components: ComponentDiagnostics[];
  recent_missions: RecentMission[];
}
