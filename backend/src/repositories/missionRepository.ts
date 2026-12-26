import type { TelemetryInput } from '../schemas/mission.schemas.js';
import type { FatigueProfile } from '../services/fatigue/fatigueModel.js';
import type { WeatherResult } from '../services/weather.service.js';
import type { AircraftStatus } from './aircraftRepository.js';

export interface AircraftTelemetryMeta {
  id: number;
  unit: string;
  status: AircraftStatus;
}

export interface LockedComponentWithProfile {
  id: number;
  meshNodeName: string;
  fatiguePercentage: number;
  profile: FatigueProfile;
}

export interface ComputedComponentEffect {
  componentId: number;
  meshNodeName: string;
  delta: number;
  fatigueAfter: number;
}

export interface ComputeEffectsResult {
  effects: ComputedComponentEffect[];
  nextStatus: AircraftStatus;
}

export type ComputeEffectsFn = (
  components: readonly LockedComponentWithProfile[]
) => ComputeEffectsResult;

export interface RegisterMissionParams {
  aircraftId: number;
  pilotId: number;
  baseId: number;
  input: TelemetryInput;
  weather: WeatherResult;
  computeEffects: ComputeEffectsFn;
}

export interface RegisterMissionResult {
  mission: {
    id: number;
    aircraftId: number;
    baseId: number;
    maxGForce: number;
    maxEngineTemp: number;
    flightHours: number;
    landings: number;
    weatherSeverityIndex: number;
    weatherAvailable: boolean;
    missionDate: Date;
  };
  deltas: ComputedComponentEffect[];
  aircraft: {
    id: number;
    status: AircraftStatus;
    totalFlightHours: number;
  };
}

/**
 * Contrato de registro transaccional de misiones desacoplado de Prisma.
 */
export interface MissionRepository {
  findAircraftMeta(aircraftId: number): Promise<AircraftTelemetryMeta | null>;
  registerMission(params: RegisterMissionParams): Promise<RegisterMissionResult>;
}
