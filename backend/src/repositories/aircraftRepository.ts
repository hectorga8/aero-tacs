import type { UserRole } from './userRepository.js';

export type AircraftStatus = 'OPERATIONAL' | 'MAINTENANCE' | 'GROUNDED';

export interface AirBaseSummary {
  id: number;
  name: string;
}

export interface AircraftSummaryRecord {
  id: number;
  tailNumber: string;
  modelName: string;
  unit: string;
  status: AircraftStatus;
  totalFlightHours: number;
  modelFile: string;
  homeBase: AirBaseSummary;
  maxFatiguePercentage: number;
}

export interface ComponentRateEvent {
  delta: number;
  flightHours: number;
}

export interface AircraftComponentDiagnosticsRecord {
  id: number;
  meshNodeName: string;
  componentName: string;
  componentType: string;
  fatiguePercentage: number;
  lastInspectionDate: Date | null;
  recentFatigueEvents: ComponentRateEvent[];
}

export interface MissionDiagnosticsRecord {
  id: number;
  missionDate: Date;
  maxGForce: number;
  maxEngineTemp: number;
  flightHours: number;
  landings: number;
  weatherSeverityIndex: number;
  weatherAvailable: boolean;
  pilotName: string;
}

export interface AircraftDiagnosticsRecord {
  aircraft: {
    id: number;
    tailNumber: string;
    modelName: string;
    unit: string;
    status: AircraftStatus;
    totalFlightHours: number;
    modelFile: string;
    homeBase: AirBaseSummary;
  };
  components: AircraftComponentDiagnosticsRecord[];
  recentMissions: MissionDiagnosticsRecord[];
}

export interface AircraftVisibilityActor {
  role: UserRole;
  unit: string | null;
}

/**
 * Contrato de acceso a aeronaves y diagnósticos desacoplado de Prisma para facilitar tests.
 */
export interface AircraftRepository {
  listVisible(user: AircraftVisibilityActor): Promise<AircraftSummaryRecord[]>;
  findDiagnostics(id: number): Promise<AircraftDiagnosticsRecord | null>;
}
