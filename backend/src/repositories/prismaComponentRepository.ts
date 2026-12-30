import { Prisma, type PrismaClient } from '@prisma/client';
import { AppError } from '../errors/AppError.js';
import { prisma } from '../lib/prisma.js';
import type {
  ComponentRepository,
  RepairComponentParams,
  RepairComponentResult,
} from './componentRepository.js';

interface LockedComponentRow {
  id: number;
  aircraft_id: number;
  mesh_node_name: string;
  fatigue_percentage: Prisma.Decimal | number | string;
}

export class PrismaComponentRepository implements ComponentRepository {
  constructor(private readonly db: PrismaClient = prisma) {}

  async repairComponent(
    params: RepairComponentParams
  ): Promise<RepairComponentResult> {
    return this.db.$transaction(
      async (tx) => {
      // a) Bloqueamos todas las piezas de la aeronave propietaria de la pieza objetivo.
      const lockedRows = await tx.$queryRaw<LockedComponentRow[]>`
        SELECT
          ac."id" AS id,
          ac."aircraft_id" AS aircraft_id,
          ac."mesh_node_name" AS mesh_node_name,
          ac."fatigue_percentage" AS fatigue_percentage
        FROM "aircraft_components" ac
        WHERE ac."aircraft_id" = (
          SELECT "aircraft_id"
          FROM "aircraft_components"
          WHERE "id" = ${params.componentId}
        )
        ORDER BY ac."id" ASC
        FOR UPDATE OF ac
      `;

      const target = lockedRows.find((row) => row.id === params.componentId);
      if (!target) {
        throw new AppError(404, 'NOT_FOUND', 'Componente no encontrado');
      }

      const fatigueBefore = Number(target.fatigue_percentage);
      if (fatigueBefore === 0) {
        throw new AppError(
          409,
          'NO_REPAIR_NEEDED',
          'La pieza no necesita reparación'
        );
      }

      const inspectionDate = new Date();

      // c) Registramos la acción de mantenimiento (append-only).
      const action = await tx.maintenanceAction.create({
        data: {
          componentId: target.id,
          mechanicId: params.mechanicId,
          fatigueBefore,
          notes: params.notes,
          performedAt: inspectionDate,
        },
      });

      // d) Restablecemos la fatiga a 0 y actualizamos la fecha de última inspección.
      const updatedComponent = await tx.aircraftComponent.update({
        where: { id: target.id },
        data: {
          fatiguePercentage: 0,
          lastInspectionDate: inspectionDate,
        },
        select: {
          id: true,
          meshNodeName: true,
          fatiguePercentage: true,
          lastInspectionDate: true,
        },
      });

      // e) Recalculamos el estado de la aeronave con los porcentajes de TODAS sus piezas.
      const updatedPercentages = lockedRows.map((row) =>
        row.id === target.id ? 0 : Number(row.fatigue_percentage)
      );
      const nextStatus = params.computeNextStatus(updatedPercentages);

      const updatedAircraft = await tx.aircraft.update({
        where: { id: target.aircraft_id },
        data: { status: nextStatus },
        select: {
          id: true,
          status: true,
        },
      });

      return {
        component: {
          id: updatedComponent.id,
          meshNodeName: updatedComponent.meshNodeName,
          fatiguePercentage: updatedComponent.fatiguePercentage.toNumber(),
          lastInspectionDate: updatedComponent.lastInspectionDate ?? inspectionDate,
        },
        aircraft: {
          id: updatedAircraft.id,
          status: updatedAircraft.status,
        },
        maintenanceAction: {
          id: action.id,
          fatigueBefore: action.fatigueBefore.toNumber(),
          performedAt: action.performedAt,
        },
      };
    },
    { maxWait: 5000, timeout: 10000 }
  );
  }
}
