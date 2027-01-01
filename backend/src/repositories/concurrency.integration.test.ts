import { AircraftStatus, PrismaClient, Role } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppError } from '../errors/AppError.js';
import { createComponentService } from '../services/component.service.js';
import { DEFAULT_FATIGUE_PROFILES } from '../services/fatigue/defaultProfiles.js';
import {
  applyDelta,
  computeAircraftStatus,
  computeDelta,
  type FatigueProfile,
} from '../services/fatigue/fatigueModel.js';
import { createMissionService } from '../services/mission.service.js';
import type { WeatherService } from '../services/weather.service.js';
import { PrismaAirBaseRepository } from './prismaAirBaseRepository.js';
import { PrismaComponentRepository } from './prismaComponentRepository.js';
import { PrismaMissionRepository } from './prismaMissionRepository.js';

const TEST_COMPONENTS = [
  { meshNodeName: 'fuselage', componentName: 'Fuselaje', profileType: 'FUSELAGE' },
  { meshNodeName: 'left_wing', componentName: 'Ala izquierda', profileType: 'WING' },
  { meshNodeName: 'right_wing', componentName: 'Ala derecha', profileType: 'WING' },
  { meshNodeName: 'engines', componentName: 'Motores', profileType: 'ENGINE' },
  { meshNodeName: 'landing_gear', componentName: 'Tren de aterrizaje', profileType: 'LANDING_GEAR' },
  { meshNodeName: 'avionics_nose', componentName: 'Aviónica / morro', profileType: 'AVIONICS' },
  { meshNodeName: 'tail_surfaces', componentName: 'Superficies de cola', profileType: 'CONTROL_SURFACE' },
] as const;

let testPrisma: PrismaClient;
let isSafeTestDatabase = false;

const fakeWeatherService: WeatherService = {
  async getWeather() {
    return {
      available: true,
      gustMs: 10,
      tempC: 20,
      severity: 1.0,
      snapshot: null,
    };
  },
};

function assertDatabaseUrlIsTest(rawUrl: string | undefined): string {
  if (!rawUrl || rawUrl.trim().length === 0) {
    throw new Error('DATABASE_URL no está definida para los tests de integración.');
  }
  const parsed = new URL(rawUrl);
  const dbName = parsed.pathname.replace(/^\//, '');
  if (!dbName.endsWith('_test')) {
    throw new Error(
      `Abortado por seguridad: la base "${dbName}" no termina en "_test".`
    );
  }
  return rawUrl;
}

interface SeedContext {
  baseId: number;
  pilotId: number;
  mechanicId: number;
  aircraftId: number;
  componentIdsByNode: Record<string, number>;
  profilesByNode: Record<string, FatigueProfile>;
}

let ctx: SeedContext;

beforeAll(async () => {
  const dbUrl = assertDatabaseUrlIsTest(process.env['DATABASE_URL']);
  testPrisma = new PrismaClient({
    datasources: { db: { url: dbUrl } },
  });

  const rows = await testPrisma.$queryRaw<Array<{ db: string }>>`
    SELECT current_database() AS db
  `;
  const activeDb = rows[0]?.db ?? '';
  if (!activeDb.endsWith('_test')) {
    await testPrisma.$disconnect();
    throw new Error(
      `Abortado por seguridad: current_database() devolvió "${activeDb}", que no termina en "_test".`
    );
  }
  isSafeTestDatabase = true;
});

afterAll(async () => {
  if (testPrisma) {
    await testPrisma.$disconnect();
  }
});

beforeEach(async () => {
  if (!isSafeTestDatabase) {
    throw new Error('No se verificó que la base de datos sea de test (_test).');
  }

  await testPrisma.$executeRaw`
    TRUNCATE TABLE
      "maintenance_actions",
      "fatigue_events",
      "mission_logs",
      "aircraft_components",
      "aircrafts",
      "fatigue_profiles",
      "air_bases",
      "users"
    RESTART IDENTITY CASCADE
  `;

  const profileIdByType = new Map<string, number>();
  const profileDataByType = new Map<string, FatigueProfile>();
  for (const profile of DEFAULT_FATIGUE_PROFILES) {
    const created = await testPrisma.fatigueProfile.create({ data: profile });
    profileIdByType.set(created.componentType, created.id);
    profileDataByType.set(created.componentType, {
      k: created.k,
      wG: created.wG,
      wTemp: created.wTemp,
      wBase: created.wBase,
      mG: created.mG,
      pTemp: created.pTemp,
      driverLandings: created.driverLandings,
    });
  }

  const base = await testPrisma.airBase.create({
    data: {
      name: 'Base Test',
      icaoCode: 'XTS1',
      latitude: 40.4719,
      longitude: -3.5626,
    },
  });

  const pilot = await testPrisma.user.create({
    data: {
      serviceNumber: 'PLT-TEST',
      fullName: 'Piloto Concurrencia',
      passwordHash: 'hash-no-usado-en-este-test',
      role: Role.PILOT,
      unit: '1.er Escuadrón',
    },
  });

  const mechanic = await testPrisma.user.create({
    data: {
      serviceNumber: 'MCH-TEST',
      fullName: 'Mecánico Concurrencia',
      passwordHash: 'hash-no-usado-en-este-test',
      role: Role.MECHANIC,
      unit: null,
    },
  });

  const aircraft = await testPrisma.aircraft.create({
    data: {
      tailNumber: 'FLT-TEST',
      modelName: 'F-22 Raptor',
      unit: '1.er Escuadrón',
      homeBaseId: base.id,
      modelFile: 'F22_01.glb',
      status: AircraftStatus.OPERATIONAL,
    },
  });

  const componentIdsByNode: Record<string, number> = {};
  const profilesByNode: Record<string, FatigueProfile> = {};

  for (const comp of TEST_COMPONENTS) {
    const profileId = profileIdByType.get(comp.profileType);
    const profileData = profileDataByType.get(comp.profileType);
    if (!profileId || !profileData) {
      throw new Error(`Falta perfil ${comp.profileType}`);
    }
    const createdComp = await testPrisma.aircraftComponent.create({
      data: {
        aircraftId: aircraft.id,
        profileId,
        meshNodeName: comp.meshNodeName,
        componentName: comp.componentName,
        fatiguePercentage: 0,
      },
    });
    componentIdsByNode[comp.meshNodeName] = createdComp.id;
    profilesByNode[comp.meshNodeName] = profileData;
  }

  ctx = {
    baseId: base.id,
    pilotId: pilot.id,
    mechanicId: mechanic.id,
    aircraftId: aircraft.id,
    componentIdsByNode,
    profilesByNode,
  };
});

describe('Concurrencia real con PostgreSQL (SELECT ... FOR UPDATE)', () => {
  it('Escenario 1: 5 misiones idénticas en paralelo no pierden ninguna actualización', async () => {
    const missionService = createMissionService({
      missionRepository: new PrismaMissionRepository(testPrisma),
      airBaseRepository: new PrismaAirBaseRepository(testPrisma),
      weatherService: fakeWeatherService,
    });

    const input = {
      aircraft_id: ctx.aircraftId,
      base_id: ctx.baseId,
      max_g_force: 8,
      max_engine_temp: 800,
      flight_hours: 1.5,
      landings: 2,
    };

    const pilotActor = {
      id: ctx.pilotId,
      role: 'PILOT' as const,
      unit: '1.er Escuadrón',
    };

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        missionService.registerTelemetry(pilotActor, input)
      )
    );
    expect(results).toHaveLength(5);

    const missionsCount = await testPrisma.missionLog.count();
    const eventsCount = await testPrisma.fatigueEvent.count();
    expect(missionsCount).toBe(5);
    expect(eventsCount).toBe(5 * 7);

    const aircraft = await testPrisma.aircraft.findUniqueOrThrow({
      where: { id: ctx.aircraftId },
      include: { components: { include: { fatigueEvents: true } } },
    });
    expect(aircraft.totalFlightHours.toNumber()).toBeCloseTo(5 * input.flight_hours, 2);

    // Comprobamos cada pieza contra el cálculo secuencial de 5 misiones con las funciones puras.
    for (const component of aircraft.components) {
      const profile = ctx.profilesByNode[component.meshNodeName];
      expect(profile).toBeDefined();

      let expectedFatigue = 0;
      for (let i = 0; i < 5; i += 1) {
        const theoretical = computeDelta(profile!, {
          maxG: input.max_g_force,
          maxEngineTemp: input.max_engine_temp,
          flightHours: input.flight_hours,
          landings: input.landings,
          weatherFactor: 1.0,
        });
        expectedFatigue = applyDelta(expectedFatigue, theoretical);
      }

      const finalFatigue = component.fatiguePercentage.toNumber();
      expect(Math.abs(finalFatigue - expectedFatigue)).toBeLessThanOrEqual(0.05);

      // La suma de deltas reales guardados debe coincidir con (fatiga final - fatiga inicial 0).
      const sumDeltas = component.fatigueEvents.reduce(
        (acc, ev) => acc + ev.delta.toNumber(),
        0
      );
      expect(Math.abs(sumDeltas - finalFatigue)).toBeLessThanOrEqual(0.01);
    }
  });

  it('Escenario 2: 2 misiones extremas concurrentes dejan pasar solo 1 y rechazan la otra con 409 AIRCRAFT_GROUNDED', async () => {
    const leftWingId = ctx.componentIdsByNode['left_wing']!;
    await testPrisma.aircraftComponent.update({
      where: { id: leftWingId },
      data: { fatiguePercentage: 89.0 },
    });

    const missionService = createMissionService({
      missionRepository: new PrismaMissionRepository(testPrisma),
      airBaseRepository: new PrismaAirBaseRepository(testPrisma),
      weatherService: fakeWeatherService,
    });

    const extremeInput = {
      aircraft_id: ctx.aircraftId,
      base_id: ctx.baseId,
      max_g_force: 9,
      max_engine_temp: 850,
      flight_hours: 1.5,
      landings: 1,
    };
    const pilotActor = {
      id: ctx.pilotId,
      role: 'PILOT' as const,
      unit: '1.er Escuadrón',
    };

    const settled = await Promise.allSettled([
      missionService.registerTelemetry(pilotActor, extremeInput),
      missionService.registerTelemetry(pilotActor, extremeInput),
    ]);

    const fulfilled = settled.filter((r) => r.status === 'fulfilled');
    const rejected = settled.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected'
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const err = rejected[0]!.reason;
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).statusCode).toBe(409);
    expect((err as AppError).code).toBe('AIRCRAFT_GROUNDED');

    const missionCount = await testPrisma.missionLog.count();
    expect(missionCount).toBe(1);

    const aircraft = await testPrisma.aircraft.findUniqueOrThrow({
      where: { id: ctx.aircraftId },
    });
    expect(aircraft.status).toBe('GROUNDED');
  });

  it('Escenario 3: una misión y una reparación concurrentes producen un resultado serializable válido', async () => {
    const enginesId = ctx.componentIdsByNode['engines']!;
    await testPrisma.aircraftComponent.update({
      where: { id: enginesId },
      data: { fatiguePercentage: 82.0 },
    });
    await testPrisma.aircraft.update({
      where: { id: ctx.aircraftId },
      data: { status: AircraftStatus.MAINTENANCE },
    });

    const missionService = createMissionService({
      missionRepository: new PrismaMissionRepository(testPrisma),
      airBaseRepository: new PrismaAirBaseRepository(testPrisma),
      weatherService: fakeWeatherService,
    });
    const componentService = createComponentService({
      componentRepository: new PrismaComponentRepository(testPrisma),
    });

    const input = {
      aircraft_id: ctx.aircraftId,
      base_id: ctx.baseId,
      max_g_force: 7,
      max_engine_temp: 850,
      flight_hours: 1.5,
      landings: 1,
    };

    const [missionResult, repairResult] = await Promise.all([
      missionService.registerTelemetry(
        { id: ctx.pilotId, role: 'PILOT', unit: '1.er Escuadrón' },
        input
      ),
      componentService.repair(enginesId, ctx.mechanicId, 'Revisión en paralelo'),
    ]);

    expect(missionResult.mission.id).toBeGreaterThan(0);
    expect(repairResult.component.id).toBe(enginesId);

    const enginesAfter = await testPrisma.aircraftComponent.findUniqueOrThrow({
      where: { id: enginesId },
    });
    const actions = await testPrisma.maintenanceAction.findMany({
      where: { componentId: enginesId },
    });
    expect(actions).toHaveLength(1);

    const enginesProfile = ctx.profilesByNode['engines']!;
    const theoreticalDelta = computeDelta(enginesProfile, {
      maxG: input.max_g_force,
      maxEngineTemp: input.max_engine_temp,
      flightHours: input.flight_hours,
      landings: input.landings,
      weatherFactor: 1.0,
    });
    const expectedIfMissionFirst = applyDelta(82.0, theoreticalDelta);
    const expectedIfRepairFirst = applyDelta(0, theoreticalDelta);

    const finalEnginesFatigue = enginesAfter.fatiguePercentage.toNumber();
    const recordedBefore = actions[0]!.fatigueBefore.toNumber();

    const matchesMissionThenRepair =
      finalEnginesFatigue === 0 &&
      Math.abs(recordedBefore - expectedIfMissionFirst) <= 0.02;
    const matchesRepairThenMission =
      Math.abs(finalEnginesFatigue - expectedIfRepairFirst) <= 0.02 &&
      recordedBefore === 82;

    expect(matchesMissionThenRepair || matchesRepairThenMission).toBe(true);

    // El estado final de la aeronave debe coincidir con computeAircraftStatus sobre las piezas finales.
    const finalAircraft = await testPrisma.aircraft.findUniqueOrThrow({
      where: { id: ctx.aircraftId },
      include: { components: true },
    });
    const expectedStatus = computeAircraftStatus(
      finalAircraft.components.map((c) => c.fatiguePercentage.toNumber())
    );
    expect(finalAircraft.status).toBe(expectedStatus);
  });

  it('Escenario 4: un UPDATE directo con fatigue_percentage = 150 falla por la restricción CHECK', async () => {
    const targetId = ctx.componentIdsByNode['fuselage']!;
    await expect(
      testPrisma.$executeRaw`
        UPDATE "aircraft_components"
        SET "fatigue_percentage" = 150
        WHERE "id" = ${targetId}
      `
    ).rejects.toThrow();
  });
});
