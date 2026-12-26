import { AppError } from '../errors/AppError.js';
import type {
  AircraftRepository,
  AircraftStatus,
  AircraftVisibilityActor,
} from '../repositories/aircraftRepository.js';
import {
  averageRatePerHour,
  estimateHoursToThreshold,
} from './fatigue/estimates.js';

export interface AircraftListItemDto {
  id: number;
  tail_number: string;
  model_name: string;
  unit: string;
  status: AircraftStatus;
  total_flight_hours: number;
  model_file: string;
  home_base: {
    id: number;
    name: string;
  };
  max_fatigue_percentage: number;
}

export interface AircraftComponentDiagnosticsDto {
  id: number;
  mesh_node_name: string;
  component_name: string;
  component_type: string;
  fatigue_percentage: number;
  last_inspection_date: string | null;
  estimated_hours_to_threshold: number | null;
}

export interface RecentMissionDto {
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

export interface AircraftDiagnosticsDto {
  aircraft: {
    id: number;
    tail_number: string;
    model_name: string;
    unit: string;
    status: AircraftStatus;
    total_flight_hours: number;
    model_file: string;
    home_base: {
      id: number;
      name: string;
    };
  };
  components: AircraftComponentDiagnosticsDto[];
  recent_missions: RecentMissionDto[];
}

export interface AircraftService {
  listAircraft(user: AircraftVisibilityActor): Promise<{ aircraft: AircraftListItemDto[] }>;
  getDiagnostics(
    user: AircraftVisibilityActor,
    aircraftId: number
  ): Promise<AircraftDiagnosticsDto>;
}

export function createAircraftService(deps: {
  aircraftRepository: AircraftRepository;
}): AircraftService {
  const { aircraftRepository } = deps;

  return {
    async listAircraft(user: AircraftVisibilityActor) {
      const items = await aircraftRepository.listVisible(user);
      return {
        aircraft: items.map((item) => ({
          id: item.id,
          tail_number: item.tailNumber,
          model_name: item.modelName,
          unit: item.unit,
          status: item.status,
          total_flight_hours: item.totalFlightHours,
          model_file: item.modelFile,
          home_base: {
            id: item.homeBase.id,
            name: item.homeBase.name,
          },
          max_fatigue_percentage: item.maxFatiguePercentage,
        })),
      };
    },

    async getDiagnostics(
      user: AircraftVisibilityActor,
      aircraftId: number
    ): Promise<AircraftDiagnosticsDto> {
      const data = await aircraftRepository.findDiagnostics(aircraftId);

      // Si no existe o el piloto pertenece a otra unidad, devolvemos exactamente el mismo 404.
      if (!data || (user.role === 'PILOT' && data.aircraft.unit !== user.unit)) {
        throw new AppError(404, 'NOT_FOUND', 'Aeronave no encontrada');
      }

      return {
        aircraft: {
          id: data.aircraft.id,
          tail_number: data.aircraft.tailNumber,
          model_name: data.aircraft.modelName,
          unit: data.aircraft.unit,
          status: data.aircraft.status,
          total_flight_hours: data.aircraft.totalFlightHours,
          model_file: data.aircraft.modelFile,
          home_base: {
            id: data.aircraft.homeBase.id,
            name: data.aircraft.homeBase.name,
          },
        },
        components: data.components.map((component) => {
          const ratePerHour = averageRatePerHour(component.recentFatigueEvents);
          const estimatedHours = estimateHoursToThreshold(
            component.fatiguePercentage,
            ratePerHour
          );

          return {
            id: component.id,
            mesh_node_name: component.meshNodeName,
            component_name: component.componentName,
            component_type: component.componentType,
            fatigue_percentage: component.fatiguePercentage,
            last_inspection_date: component.lastInspectionDate
              ? component.lastInspectionDate.toISOString()
              : null,
            estimated_hours_to_threshold: estimatedHours,
          };
        }),
        recent_missions: data.recentMissions.map((mission) => ({
          id: mission.id,
          mission_date: mission.missionDate.toISOString(),
          max_g_force: mission.maxGForce,
          max_engine_temp: mission.maxEngineTemp,
          flight_hours: mission.flightHours,
          landings: mission.landings,
          weather_severity_index: mission.weatherSeverityIndex,
          weather_available: mission.weatherAvailable,
          pilot_name: mission.pilotName,
        })),
      };
    },
  };
}
