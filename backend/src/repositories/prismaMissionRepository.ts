import { Prisma } from '@prisma/client';
import { AppError } from '../errors/AppError.js';
import { prisma } from '../lib/prisma.js';
import type {
  AircraftTelemetryMeta,
  LockedComponentWithProfile,
  MissionRepository,
  RegisterMissionParams,
  RegisterMissionResult,
} from './missionRepository.js';

interface LockedComponentRow {
  id: number;
  mesh_node_name: string;
  fatigue_percentage: Prisma.Decimal | number | string;
  k: number;
  w_g: number;
  w_temp: number;
  w_base: number;
  m_g: number;
  p_temp: number;
  driver_landings: boolean;
}

// TODO: Añadir test de concurrencia contra una PostgreSQL real en la CI para verificar
// que dos telemetrías simultáneas sobre la misma aeronave serializan con SELECT ... FOR UPDATE.
export class PrismaMissionRepository implements MissionRepository {
  async findAircraftMeta(aircraftId: number): Promise<AircraftTelemetryMeta | null> {
    return prisma.aircraft.findUnique({
      where: { id: aircraftId },
      select: {
        id: true,
        unit: true,
        status: true,
      },
    });
  }

  async registerMission(
    params: RegisterMissionParams
  ): Promise<RegisterMissionResult> {
    return prisma.$transaction(async (tx) => {
      // a) Bloqueamos las filas de componentes de esta aeronave con FOR UPDATE.
      const lockedRows = await tx.$queryRaw<LockedComponentRow[]>`
        SELECT
          ac."id" AS id,
          ac."mesh_node_name" AS mesh_node_name,
          ac."fatigue_percentage" AS fatigue_percentage,
          fp."k" AS k,
          fp."w_g" AS w_g,
          fp."w_temp" AS w_temp,
          fp."w_base" AS w_base,
          fp."m_g" AS m_g,
          fp."p_temp" AS p_temp,
          fp."driver_landings" AS driver_landings
        FROM "aircraft_components" ac
        INNER JOIN "fatigue_profiles" fp ON fp."id" = ac."profile_id"
        WHERE ac."aircraft_id" = ${params.aircraftId}
        ORDER BY ac."id" ASC
        FOR UPDATE OF ac
      `;

      // b) Comprobamos dentro de la transacción que la aeronave existe y no está GROUNDED.
      const currentAircraft = await tx.aircraft.findUnique({
        where: { id: params.aircraftId },
        select: { id: true, status: true },
      });

      if (!currentAircraft) {
        throw new AppError(404, 'NOT_FOUND', 'Aeronave no encontrada');
      }

      if (currentAircraft.status === 'GROUNDED') {
        throw new AppError(
          409,
          'AIRCRAFT_GROUNDED',
          'La aeronave está en tierra y no puede registrar misiones hasta su reparación'
        );
      }

      const components: LockedComponentWithProfile[] = lockedRows.map((row) => ({
        id: row.id,
        meshNodeName: row.mesh_node_name,
        fatiguePercentage: Number(row.fatigue_percentage),
        profile: {
          k: row.k,
          wG: row.w_g,
          wTemp: row.w_temp,
          wBase: row.w_base,
          mG: row.m_g,
          pTemp: row.p_temp,
          driverLandings: row.driver_landings,
        },
      }));

      // c) Calculamos los deltas y el nuevo estado usando la función pura recibida del servicio.
      const { effects, nextStatus } = params.computeEffects(components);

      const weatherSnapshotValue: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput =
        params.weather.snapshot !== null
          ? {
              wind_gust_ms: params.weather.snapshot.wind_gust_ms,
              temperature_c: params.weather.snapshot.temperature_c,
              fetched_at: params.weather.snapshot.fetched_at,
              source: params.weather.snapshot.source,
            }
          : Prisma.JsonNull;

      // d) Insertamos el registro de misión.
      const createdMission = await tx.missionLog.create({
        data: {
          aircraftId: params.aircraftId,
          pilotId: params.pilotId,
          baseId: params.baseId,
          maxGForce: params.input.max_g_force,
          maxEngineTemp: params.input.max_engine_temp,
          flightHours: params.input.flight_hours,
          landings: params.input.landings,
          weatherSeverityIndex: params.weather.severity,
          weatherAvailable: params.weather.available,
          weatherSnapshot: weatherSnapshotValue,
        },
      });

      // e) Insertamos un evento de fatiga por cada componente (append-only).
      if (effects.length > 0) {
        await tx.fatigueEvent.createMany({
          data: effects.map((effect) => ({
            missionId: createdMission.id,
            componentId: effect.componentId,
            delta: effect.delta,
            fatigueAfter: effect.fatigueAfter,
          })),
        });
      }

      // f) Actualizamos el porcentaje de fatiga de cada componente.
      for (const effect of effects) {
        await tx.aircraftComponent.update({
          where: { id: effect.componentId },
          data: { fatiguePercentage: effect.fatigueAfter },
        });
      }

      // g) Sumamos las horas de vuelo y actualizamos el estado operativo de la aeronave.
      const updatedAircraft = await tx.aircraft.update({
        where: { id: params.aircraftId },
        data: {
          totalFlightHours: {
            increment: params.input.flight_hours,
          },
          status: nextStatus,
        },
        select: {
          id: true,
          status: true,
          totalFlightHours: true,
        },
      });

      // h) Devolvemos todo convertido a tipos primitivos number / Date.
      return {
        mission: {
          id: createdMission.id,
          aircraftId: createdMission.aircraftId,
          baseId: createdMission.baseId,
          maxGForce: createdMission.maxGForce.toNumber(),
          maxEngineTemp: createdMission.maxEngineTemp.toNumber(),
          flightHours: createdMission.flightHours.toNumber(),
          landings: createdMission.landings,
          weatherSeverityIndex: createdMission.weatherSeverityIndex.toNumber(),
          weatherAvailable: createdMission.weatherAvailable,
          missionDate: createdMission.missionDate,
        },
        deltas: effects,
        aircraft: {
          id: updatedAircraft.id,
          status: updatedAircraft.status,
          totalFlightHours: updatedAircraft.totalFlightHours.toNumber(),
        },
      };
    });
  }
}
