import { prisma } from '../lib/prisma.js';
import type {
  AircraftDiagnosticsRecord,
  AircraftRepository,
  AircraftSummaryRecord,
  AircraftVisibilityActor,
} from './aircraftRepository.js';

export class PrismaAircraftRepository implements AircraftRepository {
  async listVisible(user: AircraftVisibilityActor): Promise<AircraftSummaryRecord[]> {
    if (user.role === 'PILOT' && user.unit === null) {
      return [];
    }

    const rows = await prisma.aircraft.findMany({
      where: user.role === 'PILOT' ? { unit: user.unit ?? undefined } : undefined,
      orderBy: { id: 'asc' },
      select: {
        id: true,
        tailNumber: true,
        modelName: true,
        unit: true,
        status: true,
        totalFlightHours: true,
        modelFile: true,
        homeBase: {
          select: {
            id: true,
            name: true,
          },
        },
        components: {
          select: {
            fatiguePercentage: true,
          },
        },
      },
    });

    return rows.map((row) => {
      const maxFatiguePercentage = row.components.reduce(
        (max, component) => Math.max(max, component.fatiguePercentage.toNumber()),
        0
      );

      return {
        id: row.id,
        tailNumber: row.tailNumber,
        modelName: row.modelName,
        unit: row.unit,
        status: row.status,
        totalFlightHours: row.totalFlightHours.toNumber(),
        modelFile: row.modelFile,
        homeBase: row.homeBase,
        maxFatiguePercentage,
      };
    });
  }

  async findDiagnostics(id: number): Promise<AircraftDiagnosticsRecord | null> {
    const row = await prisma.aircraft.findUnique({
      where: { id },
      select: {
        id: true,
        tailNumber: true,
        modelName: true,
        unit: true,
        status: true,
        totalFlightHours: true,
        modelFile: true,
        homeBase: {
          select: {
            id: true,
            name: true,
          },
        },
        components: {
          orderBy: { id: 'asc' },
          select: {
            id: true,
            meshNodeName: true,
            componentName: true,
            fatiguePercentage: true,
            lastInspectionDate: true,
            profile: {
              select: {
                componentType: true,
              },
            },
            fatigueEvents: {
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              take: 10,
              select: {
                delta: true,
                mission: {
                  select: {
                    flightHours: true,
                  },
                },
              },
            },
          },
        },
        missions: {
          orderBy: [{ missionDate: 'desc' }, { id: 'desc' }],
          take: 10,
          select: {
            id: true,
            missionDate: true,
            maxGForce: true,
            maxEngineTemp: true,
            flightHours: true,
            landings: true,
            weatherSeverityIndex: true,
            weatherAvailable: true,
            pilot: {
              select: {
                fullName: true,
              },
            },
          },
        },
      },
    });

    if (!row) {
      return null;
    }

    return {
      aircraft: {
        id: row.id,
        tailNumber: row.tailNumber,
        modelName: row.modelName,
        unit: row.unit,
        status: row.status,
        totalFlightHours: row.totalFlightHours.toNumber(),
        modelFile: row.modelFile,
        homeBase: row.homeBase,
      },
      components: row.components.map((component) => ({
        id: component.id,
        meshNodeName: component.meshNodeName,
        componentName: component.componentName,
        componentType: component.profile.componentType,
        fatiguePercentage: component.fatiguePercentage.toNumber(),
        lastInspectionDate: component.lastInspectionDate,
        // Se piden los 10 últimos en descendente y se invierten para devolverlos del más antiguo al más reciente.
        recentFatigueEvents: [...component.fatigueEvents].reverse().map((event) => ({
          delta: event.delta.toNumber(),
          flightHours: event.mission.flightHours.toNumber(),
        })),
      })),
      recentMissions: row.missions.map((mission) => ({
        id: mission.id,
        missionDate: mission.missionDate,
        maxGForce: mission.maxGForce.toNumber(),
        maxEngineTemp: mission.maxEngineTemp.toNumber(),
        flightHours: mission.flightHours.toNumber(),
        landings: mission.landings,
        weatherSeverityIndex: mission.weatherSeverityIndex.toNumber(),
        weatherAvailable: mission.weatherAvailable,
        pilotName: mission.pilot.fullName,
      })),
    };
  }
}
