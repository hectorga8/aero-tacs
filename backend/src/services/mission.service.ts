import { AppError } from '../errors/AppError.js';
import type { AircraftStatus } from '../repositories/aircraftRepository.js';
import type { AirBaseRepository } from '../repositories/airBaseRepository.js';
import type {
  ComputeEffectsFn,
  MissionRepository,
} from '../repositories/missionRepository.js';
import type { UserRole } from '../repositories/userRepository.js';
import type { TelemetryInput } from '../schemas/mission.schemas.js';
import {
  applyDelta,
  computeAircraftStatus,
  computeDelta,
} from './fatigue/fatigueModel.js';
import type { WeatherService } from './weather.service.js';

export interface TelemetryActor {
  id: number;
  role: UserRole;
  unit: string | null;
}

export interface RegisterTelemetryResponse {
  mission: {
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
  };
  deltas: Array<{
    component_id: number;
    mesh_node_name: string;
    delta: number;
    fatigue_after: number;
  }>;
  aircraft: {
    id: number;
    status: AircraftStatus;
    total_flight_hours: number;
  };
}

export interface MissionService {
  registerTelemetry(
    user: TelemetryActor,
    input: TelemetryInput
  ): Promise<RegisterTelemetryResponse>;
}

export interface MissionServiceDeps {
  missionRepository: MissionRepository;
  airBaseRepository: AirBaseRepository;
  weatherService: WeatherService;
}

export function createMissionService(deps: MissionServiceDeps): MissionService {
  const { missionRepository, airBaseRepository, weatherService } = deps;

  return {
    async registerTelemetry(
      user: TelemetryActor,
      input: TelemetryInput
    ): Promise<RegisterTelemetryResponse> {
      // 1. Verificar existencia y pertenencia a la unidad del piloto con el mismo 404.
      const aircraft = await missionRepository.findAircraftMeta(input.aircraft_id);
      if (!aircraft || (user.role === 'PILOT' && aircraft.unit !== user.unit)) {
        throw new AppError(404, 'NOT_FOUND', 'Aeronave no encontrada');
      }

      // 2. Rechazar si la aeronave ya está en tierra.
      if (aircraft.status === 'GROUNDED') {
        throw new AppError(
          409,
          'AIRCRAFT_GROUNDED',
          'La aeronave está en tierra y no puede registrar misiones hasta su reparación'
        );
      }

      // 3. Buscar la base aérea de despegue/operación.
      const base = await airBaseRepository.findById(input.base_id);
      if (!base) {
        throw new AppError(404, 'NOT_FOUND', 'Base aérea no encontrada');
      }

      // 4. Obtener clima fuera de la transacción de base de datos.
      const weather = await weatherService.getWeather({
        baseId: base.id,
        latitude: base.latitude,
        longitude: base.longitude,
      });

      // 5. Función pura que calcula el cambio real de fatiga (fatigue_after - fatigue_before)
      // a partir de los perfiles de BD y determina el nuevo estado de la aeronave.
      const computeEffects: ComputeEffectsFn = (components) => {
        const effects = components.map((component) => {
          const theoreticalDelta = computeDelta(component.profile, {
            maxG: input.max_g_force,
            maxEngineTemp: input.max_engine_temp,
            flightHours: input.flight_hours,
            landings: input.landings,
            weatherFactor: weather.severity,
          });
          const fatigueAfter = applyDelta(
            component.fatiguePercentage,
            theoreticalDelta
          );
          const delta =
            Math.round(
              (fatigueAfter - component.fatiguePercentage + Number.EPSILON) * 100
            ) / 100;

          return {
            componentId: component.id,
            meshNodeName: component.meshNodeName,
            delta,
            fatigueAfter,
          };
        });

        const nextStatus = computeAircraftStatus(
          effects.map((effect) => effect.fatigueAfter)
        );

        return { effects, nextStatus };
      };

      const result = await missionRepository.registerMission({
        aircraftId: aircraft.id,
        pilotId: user.id,
        baseId: base.id,
        input,
        weather,
        computeEffects,
      });

      return {
        mission: {
          id: result.mission.id,
          aircraft_id: result.mission.aircraftId,
          base_id: result.mission.baseId,
          max_g_force: result.mission.maxGForce,
          max_engine_temp: result.mission.maxEngineTemp,
          flight_hours: result.mission.flightHours,
          landings: result.mission.landings,
          weather_severity_index: result.mission.weatherSeverityIndex,
          weather_available: result.mission.weatherAvailable,
          mission_date: result.mission.missionDate.toISOString(),
        },
        deltas: result.deltas.map((d) => ({
          component_id: d.componentId,
          mesh_node_name: d.meshNodeName,
          delta: d.delta,
          fatigue_after: d.fatigueAfter,
        })),
        aircraft: {
          id: result.aircraft.id,
          status: result.aircraft.status,
          total_flight_hours: result.aircraft.totalFlightHours,
        },
      };
    },
  };
}
