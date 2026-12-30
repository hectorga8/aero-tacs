import bcrypt from 'bcrypt';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type {
  AirBaseListItemRecord,
  AirBaseRecord,
  AirBaseRepository,
} from '../repositories/airBaseRepository.js';
import type {
  AircraftDiagnosticsRecord,
  AircraftRepository,
  AircraftStatus,
  AircraftSummaryRecord,
  AircraftVisibilityActor,
} from '../repositories/aircraftRepository.js';
import type { ComponentRepository } from '../repositories/componentRepository.js';
import type {
  AircraftTelemetryMeta,
  LockedComponentWithProfile,
  MissionRepository,
  RegisterMissionParams,
  RegisterMissionResult,
} from '../repositories/missionRepository.js';
import type { UserRecord, UserRepository } from '../repositories/userRepository.js';
import { telemetrySchema } from '../schemas/mission.schemas.js';
import type { FatigueProfile } from '../services/fatigue/fatigueModel.js';
import type { WeatherQuery, WeatherResult, WeatherService } from '../services/weather.service.js';

const TEST_SECRET = 'test-jwt-secret-with-at-least-32-chars';

const WING_PROFILE: FatigueProfile = {
  k: 0.3,
  wG: 0.8,
  wTemp: 0.05,
  wBase: 0.15,
  mG: 3.0,
  pTemp: 1.0,
  driverLandings: false,
};

const LANDING_GEAR_PROFILE: FatigueProfile = {
  k: 0.6,
  wG: 0.3,
  wTemp: 0.0,
  wBase: 0.7,
  mG: 1.5,
  pTemp: 1.0,
  driverLandings: true,
};

class InMemoryUserRepository implements UserRepository {
  constructor(private readonly users: UserRecord[]) {}
  async findByServiceNumber(serviceNumber: string): Promise<UserRecord | null> {
    return this.users.find((u) => u.serviceNumber === serviceNumber) ?? null;
  }
  async findById(id: number): Promise<UserRecord | null> {
    return this.users.find((u) => u.id === id) ?? null;
  }
}

class InMemoryAirBaseRepository implements AirBaseRepository {
  constructor(private readonly bases: AirBaseRecord[]) {}
  async listAll(): Promise<AirBaseListItemRecord[]> {
    return this.bases.map(({ id, name, icaoCode }) => ({ id, name, icaoCode }));
  }
  async findById(id: number): Promise<AirBaseRecord | null> {
    return this.bases.find((b) => b.id === id) ?? null;
  }
}

interface StoredAircraftState {
  id: number;
  tailNumber: string;
  unit: string;
  status: AircraftStatus;
  totalFlightHours: number;
  components: LockedComponentWithProfile[];
}

class InMemoryMissionRepository implements MissionRepository {
  private nextMissionId = 1;

  constructor(private readonly fleet: StoredAircraftState[]) {}

  async findAircraftMeta(aircraftId: number): Promise<AircraftTelemetryMeta | null> {
    const found = this.fleet.find((a) => a.id === aircraftId);
    if (!found) {
      return null;
    }
    return {
      id: found.id,
      unit: found.unit,
      status: found.status,
    };
  }

  async registerMission(params: RegisterMissionParams): Promise<RegisterMissionResult> {
    const aircraft = this.fleet.find((a) => a.id === params.aircraftId);
    if (!aircraft) {
      throw new Error('Aeronave no encontrada en repositorio de test');
    }

    const { effects, nextStatus } = params.computeEffects(aircraft.components);

    for (const effect of effects) {
      const target = aircraft.components.find((c) => c.id === effect.componentId);
      if (target) {
        target.fatiguePercentage = effect.fatigueAfter;
      }
    }

    aircraft.totalFlightHours += params.input.flight_hours;
    aircraft.status = nextStatus;

    return {
      mission: {
        id: this.nextMissionId++,
        aircraftId: params.aircraftId,
        baseId: params.baseId,
        maxGForce: params.input.max_g_force,
        maxEngineTemp: params.input.max_engine_temp,
        flightHours: params.input.flight_hours,
        landings: params.input.landings,
        weatherSeverityIndex: params.weather.severity,
        weatherAvailable: params.weather.available,
        missionDate: new Date('2026-12-26T12:00:00.000Z'),
      },
      deltas: effects,
      aircraft: {
        id: aircraft.id,
        status: aircraft.status,
        totalFlightHours: aircraft.totalFlightHours,
      },
    };
  }
}

let testUsers: UserRecord[] = [];
const TEST_BASES: AirBaseRecord[] = [
  {
    id: 1,
    name: 'Base Aérea Sector Norte',
    icaoCode: 'XSN1',
    latitude: 40.4719,
    longitude: -3.5626,
  },
];

beforeAll(async () => {
  const pilotHash = await bcrypt.hash('pilot-pass-123', 4);
  const mechanicHash = await bcrypt.hash('mech-pass-123', 4);

  testUsers = [
    {
      id: 1,
      serviceNumber: 'PLT-001',
      fullName: 'Piloto Uno',
      passwordHash: pilotHash,
      role: 'PILOT',
      unit: '1.er Escuadrón',
    },
    {
      id: 2,
      serviceNumber: 'MCH-001',
      fullName: 'Mecánico Uno',
      passwordHash: mechanicHash,
      role: 'MECHANIC',
      unit: null,
    },
  ];
});

function createDefaultFleet(): StoredAircraftState[] {
  return [
    {
      id: 1,
      tailNumber: 'FLT-001',
      unit: '1.er Escuadrón',
      status: 'OPERATIONAL',
      totalFlightHours: 10,
      components: [
        {
          id: 101,
          meshNodeName: 'left_wing',
          fatiguePercentage: 0,
          profile: WING_PROFILE,
        },
        {
          id: 102,
          meshNodeName: 'landing_gear',
          fatiguePercentage: 0,
          profile: LANDING_GEAR_PROFILE,
        },
      ],
    },
    {
      id: 2,
      tailNumber: 'FLT-002',
      unit: '2.º Escuadrón',
      status: 'OPERATIONAL',
      totalFlightHours: 5,
      components: [
        {
          id: 201,
          meshNodeName: 'left_wing',
          fatiguePercentage: 0,
          profile: WING_PROFILE,
        },
      ],
    },
    {
      id: 3,
      tailNumber: 'FLT-003',
      unit: '1.er Escuadrón',
      status: 'GROUNDED',
      totalFlightHours: 50,
      components: [
        {
          id: 301,
          meshNodeName: 'left_wing',
          fatiguePercentage: 95,
          profile: WING_PROFILE,
        },
      ],
    },
  ];
}

function buildTestApp(options?: {
  fleet?: StoredAircraftState[];
  weatherResult?: WeatherResult;
}) {
  const fleet = options?.fleet ?? createDefaultFleet();
  const weatherResult: WeatherResult = options?.weatherResult ?? {
    available: true,
    gustMs: 10,
    tempC: 20,
    severity: 1.0,
    snapshot: {
      wind_gust_ms: 10,
      temperature_c: 20,
      fetched_at: '2026-12-26T12:00:00.000Z',
      source: 'openweathermap',
    },
  };

  const weatherService: WeatherService = {
    async getWeather(_query: WeatherQuery): Promise<WeatherResult> {
      return weatherResult;
    },
  };

  const aircraftRepository: AircraftRepository = {
    async listVisible(_user: AircraftVisibilityActor): Promise<AircraftSummaryRecord[]> {
      return [];
    },
    async findDiagnostics(_id: number): Promise<AircraftDiagnosticsRecord | null> {
      return null;
    },
  };

  const componentRepository: ComponentRepository = {
    async repairComponent() {
      throw new Error('No implementado en este stub');
    },
  };

  return createApp({
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: TEST_SECRET,
      JWT_EXPIRES_IN: '8h',
    },
    userRepository: new InMemoryUserRepository(testUsers),
    aircraftRepository,
    airBaseRepository: new InMemoryAirBaseRepository(TEST_BASES),
    missionRepository: new InMemoryMissionRepository(fleet),
    componentRepository,
    weatherService,
  });
}

async function loginAs(
  app: ReturnType<typeof buildTestApp>,
  serviceNumber: string,
  password: string
) {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/v1/auth/login')
    .send({ service_number: serviceNumber, password });
  expect(res.status).toBe(200);
  return agent;
}

describe('Air-bases & telemetry routes', () => {
  it('devuelve catálogo de bases y clima a usuarios autenticados y 404 si la base no existe', async () => {
    const app = buildTestApp();

    const unauth = await request(app).get('/api/v1/air-bases');
    expect(unauth.status).toBe(401);

    const pilot = await loginAs(app, 'PLT-001', 'pilot-pass-123');
    const basesRes = await pilot.get('/api/v1/air-bases');
    expect(basesRes.status).toBe(200);
    expect(basesRes.body).toEqual({
      air_bases: [{ id: 1, name: 'Base Aérea Sector Norte', icao_code: 'XSN1' }],
    });

    const weatherRes = await pilot.get('/api/v1/air-bases/1/weather');
    expect(weatherRes.status).toBe(200);
    expect(weatherRes.body).toEqual({
      weather: {
        available: true,
        wind_gust_ms: 10,
        temperature_c: 20,
        severity_index: 1.0,
      },
    });

    const missingBase = await pilot.get('/api/v1/air-bases/999/weather');
    expect(missingBase.status).toBe(404);
    expect(missingBase.body.error.code).toBe('NOT_FOUND');
  });

  it('aplica RBAC en POST /missions/telemetry: 401 sin cookie, 403 mecánico, 201 piloto', async () => {
    const app = buildTestApp();
    const payload = {
      aircraft_id: 1,
      base_id: 1,
      max_g_force: 5,
      max_engine_temp: 600,
      flight_hours: 1,
      landings: 1,
    };

    const noCookie = await request(app).post('/api/v1/missions/telemetry').send(payload);
    expect(noCookie.status).toBe(401);

    const mechanic = await loginAs(app, 'MCH-001', 'mech-pass-123');
    const mechRes = await mechanic.post('/api/v1/missions/telemetry').send(payload);
    expect(mechRes.status).toBe(403);
    expect(mechRes.body.error.code).toBe('FORBIDDEN');

    const pilot = await loginAs(app, 'PLT-001', 'pilot-pass-123');
    const pilotRes = await pilot.post('/api/v1/missions/telemetry').send(payload);
    expect(pilotRes.status).toBe(201);
    expect(pilotRes.body.mission.aircraft_id).toBe(1);
    expect(pilotRes.body.aircraft.total_flight_hours).toBe(11);
  });

  it('devuelve 404 idéntico para piloto con aeronave de otra unidad o id inexistente', async () => {
    const app = buildTestApp();
    const pilot = await loginAs(app, 'PLT-001', 'pilot-pass-123');

    const otherUnit = await pilot.post('/api/v1/missions/telemetry').send({
      aircraft_id: 2,
      base_id: 1,
      max_g_force: 5,
      max_engine_temp: 600,
      flight_hours: 1,
      landings: 1,
    });
    const nonExistent = await pilot.post('/api/v1/missions/telemetry').send({
      aircraft_id: 999,
      base_id: 1,
      max_g_force: 5,
      max_engine_temp: 600,
      flight_hours: 1,
      landings: 1,
    });

    expect(otherUnit.status).toBe(404);
    expect(nonExistent.status).toBe(404);
    expect(otherUnit.body).toEqual(nonExistent.body);
    expect(otherUnit.body.error.code).toBe('NOT_FOUND');
  });

  it('rechaza con 409 AIRCRAFT_GROUNDED si la aeronave está en tierra', async () => {
    const app = buildTestApp();
    const pilot = await loginAs(app, 'PLT-001', 'pilot-pass-123');

    const res = await pilot.post('/api/v1/missions/telemetry').send({
      aircraft_id: 3,
      base_id: 1,
      max_g_force: 4,
      max_engine_temp: 600,
      flight_hours: 1,
      landings: 1,
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('AIRCRAFT_GROUNDED');
  });

  it('devuelve 400 VALIDATION_ERROR en entradas fuera de rango, campos extra, tipos incorrectos y NaN', async () => {
    const app = buildTestApp();
    const pilot = await loginAs(app, 'PLT-001', 'pilot-pass-123');

    const validBase = {
      aircraft_id: 1,
      base_id: 1,
      max_g_force: 5,
      max_engine_temp: 600,
      flight_hours: 1.5,
      landings: 1,
    };

    const invalidBodies: unknown[] = [
      { ...validBase, max_g_force: 13 },
      { ...validBase, max_engine_temp: 100 },
      { ...validBase, flight_hours: 0 },
      { ...validBase, landings: 11 },
      { ...validBase, extra_field: 'unexpected' },
      { ...validBase, aircraft_id: '1' },
    ];

    for (const body of invalidBodies) {
      const res = await pilot
        .post('/api/v1/missions/telemetry')
        .send(body as Record<string, unknown>);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    // NaN e Infinity rechazados explícitamente por el esquema Zod
    expect(
      telemetrySchema.safeParse({ ...validBase, max_g_force: Number.NaN }).success
    ).toBe(false);
    expect(
      telemetrySchema.safeParse({ ...validBase, flight_hours: Number.POSITIVE_INFINITY })
        .success
    ).toBe(false);
  });

  it('calcula el cambio real de fatiga del ala (1.57) y del tren (1.8) con clima 1.0', async () => {
    const app = buildTestApp();
    const pilot = await loginAs(app, 'PLT-001', 'pilot-pass-123');

    // Ala con G=8, 800 °C, 1.5 h, clima 1.0:
    // delta teórico = 1.57206 -> applyDelta(0, 1.57206) = 1.57 -> delta real = 1.57
    const wingRes = await pilot.post('/api/v1/missions/telemetry').send({
      aircraft_id: 1,
      base_id: 1,
      max_g_force: 8,
      max_engine_temp: 800,
      flight_hours: 1.5,
      landings: 1,
    });
    expect(wingRes.status).toBe(201);
    const wingDelta = wingRes.body.deltas.find(
      (d: { mesh_node_name: string }) => d.mesh_node_name === 'left_wing'
    );
    expect(wingDelta.delta).toBeCloseTo(1.57, 2);
    expect(wingDelta.fatigue_after).toBeCloseTo(0 + wingDelta.delta, 2);

    const gearBefore = wingRes.body.deltas.find(
      (d: { mesh_node_name: string }) => d.mesh_node_name === 'landing_gear'
    ).fatigue_after;

    // Tren con G=5, 600 °C, 3 aterrizajes, clima 1.0:
    // delta teórico = 1.8 -> delta real = 1.8
    const gearRes = await pilot.post('/api/v1/missions/telemetry').send({
      aircraft_id: 1,
      base_id: 1,
      max_g_force: 5,
      max_engine_temp: 600,
      flight_hours: 1,
      landings: 3,
    });
    expect(gearRes.status).toBe(201);
    const gearDelta = gearRes.body.deltas.find(
      (d: { mesh_node_name: string }) => d.mesh_node_name === 'landing_gear'
    );
    expect(gearDelta.delta).toBeCloseTo(1.8, 2);
    expect(gearDelta.fatigue_after).toBeCloseTo(gearBefore + gearDelta.delta, 2);
  });

  it('multiplica los deltas por el factor clima 1.25', async () => {
    const app = buildTestApp({
      weatherResult: {
        available: true,
        gustMs: 20,
        tempC: 35,
        severity: 1.25,
        snapshot: {
          wind_gust_ms: 20,
          temperature_c: 35,
          fetched_at: '2026-12-26T12:00:00.000Z',
          source: 'openweathermap',
        },
      },
    });
    const pilot = await loginAs(app, 'PLT-001', 'pilot-pass-123');

    const res = await pilot.post('/api/v1/missions/telemetry').send({
      aircraft_id: 1,
      base_id: 1,
      max_g_force: 8,
      max_engine_temp: 800,
      flight_hours: 1.5,
      landings: 3,
    });

    expect(res.status).toBe(201);
    const wingDelta = res.body.deltas.find(
      (d: { mesh_node_name: string }) => d.mesh_node_name === 'left_wing'
    );
    // 1.57206 * 1.25 = 1.965075 -> applyDelta(0, 1.965075) = 1.97 -> delta real = 1.97
    expect(wingDelta.delta).toBeCloseTo(1.97, 2);
    expect(res.body.mission.weather_severity_index).toBe(1.25);
  });

  it('guarda el delta real al alcanzar el tope del 100 % (99->100 da delta 1 y 100->100 da 0)', async () => {
    const fleet: StoredAircraftState[] = [
      {
        id: 1,
        tailNumber: 'FLT-001',
        unit: '1.er Escuadrón',
        status: 'OPERATIONAL',
        totalFlightHours: 20,
        components: [
          {
            id: 101,
            meshNodeName: 'left_wing',
            fatiguePercentage: 99,
            profile: WING_PROFILE,
          },
          {
            id: 102,
            meshNodeName: 'landing_gear',
            fatiguePercentage: 100,
            profile: LANDING_GEAR_PROFILE,
          },
        ],
      },
    ];

    const app = buildTestApp({ fleet });
    const pilot = await loginAs(app, 'PLT-001', 'pilot-pass-123');

    // Con G=12, 1200°C, 12h el delta teórico del ala supera 40, pero de 99 a 100 el cambio real es 1.00.
    // La pieza ya al 100 % tiene cambio real 0.
    const res = await pilot.post('/api/v1/missions/telemetry').send({
      aircraft_id: 1,
      base_id: 1,
      max_g_force: 12,
      max_engine_temp: 1200,
      flight_hours: 12,
      landings: 10,
    });

    expect(res.status).toBe(201);
    const wingDelta = res.body.deltas.find(
      (d: { mesh_node_name: string }) => d.mesh_node_name === 'left_wing'
    );
    const gearDelta = res.body.deltas.find(
      (d: { mesh_node_name: string }) => d.mesh_node_name === 'landing_gear'
    );

    expect(wingDelta.delta).toBe(1);
    expect(wingDelta.fatigue_after).toBe(100);
    expect(Math.abs(wingDelta.fatigue_after - (99 + wingDelta.delta))).toBeLessThanOrEqual(
      0.01
    );

    expect(gearDelta.delta).toBe(0);
    expect(gearDelta.fatigue_after).toBe(100);
    expect(Math.abs(gearDelta.fatigue_after - (100 + gearDelta.delta))).toBeLessThanOrEqual(
      0.01
    );
  });

  it('cambia estado a MAINTENANCE (>=75) y GROUNDED (>=90) sin superar 100 %', async () => {
    const fleet: StoredAircraftState[] = [
      {
        id: 1,
        tailNumber: 'FLT-001',
        unit: '1.er Escuadrón',
        status: 'OPERATIONAL',
        totalFlightHours: 10,
        components: [
          {
            id: 101,
            meshNodeName: 'left_wing',
            fatiguePercentage: 74.0,
            profile: WING_PROFILE,
          },
          {
            id: 102,
            meshNodeName: 'landing_gear',
            fatiguePercentage: 10.0,
            profile: LANDING_GEAR_PROFILE,
          },
        ],
      },
    ];
    const app = buildTestApp({ fleet });
    const pilot = await loginAs(app, 'PLT-001', 'pilot-pass-123');

    // Cruza 75 % en ala (y ninguna pieza llega a 90) -> MAINTENANCE
    const res1 = await pilot.post('/api/v1/missions/telemetry').send({
      aircraft_id: 1,
      base_id: 1,
      max_g_force: 8,
      max_engine_temp: 800,
      flight_hours: 1.5,
      landings: 1,
    });
    expect(res1.status).toBe(201);
    expect(res1.body.aircraft.status).toBe('MAINTENANCE');

    // Llevamos el ala al 89 % y el tren al 99.5 %: cruza 90 % -> GROUNDED y el tren hace tope en 100
    fleet[0]!.components[0]!.fatiguePercentage = 89.0;
    fleet[0]!.components[1]!.fatiguePercentage = 99.5;
    const res2 = await pilot.post('/api/v1/missions/telemetry').send({
      aircraft_id: 1,
      base_id: 1,
      max_g_force: 8,
      max_engine_temp: 800,
      flight_hours: 1.5,
      landings: 3,
    });
    expect(res2.status).toBe(201);
    expect(res2.body.aircraft.status).toBe('GROUNDED');
    const gearAfter = res2.body.deltas.find(
      (d: { mesh_node_name: string }) => d.mesh_node_name === 'landing_gear'
    );
    expect(gearAfter.fatigue_after).toBe(100);
  });

  it('registra la misión igualmente si falla el clima (weather_available=false, index=1.0)', async () => {
    const app = buildTestApp({
      weatherResult: {
        available: false,
        gustMs: null,
        tempC: null,
        severity: 1.0,
        snapshot: null,
      },
    });
    const pilot = await loginAs(app, 'PLT-001', 'pilot-pass-123');

    const res = await pilot.post('/api/v1/missions/telemetry').send({
      aircraft_id: 1,
      base_id: 1,
      max_g_force: 5,
      max_engine_temp: 600,
      flight_hours: 1,
      landings: 1,
    });

    expect(res.status).toBe(201);
    expect(res.body.mission.weather_available).toBe(false);
    expect(res.body.mission.weather_severity_index).toBe(1.0);
  });
});
