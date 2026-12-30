import bcrypt from 'bcrypt';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type { AirBaseRepository } from '../repositories/airBaseRepository.js';
import type {
  AircraftDiagnosticsRecord,
  AircraftRepository,
  AircraftSummaryRecord,
  AircraftVisibilityActor,
} from '../repositories/aircraftRepository.js';
import type { ComponentRepository } from '../repositories/componentRepository.js';
import type { MissionRepository } from '../repositories/missionRepository.js';
import type { UserRecord, UserRepository } from '../repositories/userRepository.js';
import { createWeatherService } from '../services/weather.service.js';

const TEST_SECRET = 'test-jwt-secret-with-at-least-32-chars';

class InMemoryUserRepository implements UserRepository {
  constructor(private readonly users: UserRecord[]) {}

  async findByServiceNumber(serviceNumber: string): Promise<UserRecord | null> {
    return this.users.find((u) => u.serviceNumber === serviceNumber) ?? null;
  }

  async findById(id: number): Promise<UserRecord | null> {
    return this.users.find((u) => u.id === id) ?? null;
  }
}

class InMemoryAircraftRepository implements AircraftRepository {
  constructor(private readonly records: AircraftDiagnosticsRecord[]) {}

  async listVisible(user: AircraftVisibilityActor): Promise<AircraftSummaryRecord[]> {
    const visible =
      user.role === 'PILOT'
        ? this.records.filter((r) => user.unit !== null && r.aircraft.unit === user.unit)
        : this.records;

    return visible.map((r) => ({
      ...r.aircraft,
      maxFatiguePercentage: r.components.reduce(
        (max, component) => Math.max(max, component.fatiguePercentage),
        0
      ),
    }));
  }

  async findDiagnostics(id: number): Promise<AircraftDiagnosticsRecord | null> {
    return this.records.find((r) => r.aircraft.id === id) ?? null;
  }
}

let testUsers: UserRecord[] = [];
let testAircraft: AircraftDiagnosticsRecord[] = [];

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

  testAircraft = [
    {
      aircraft: {
        id: 1,
        tailNumber: 'FLT-001',
        modelName: 'F-22 Raptor',
        unit: '1.er Escuadrón',
        status: 'MAINTENANCE',
        totalFlightHours: 42.5,
        modelFile: 'F22_01.glb',
        homeBase: { id: 1, name: 'Base Aérea Sector Norte' },
      },
      components: [
        {
          id: 101,
          meshNodeName: 'fuselage',
          componentName: 'Fuselaje',
          componentType: 'FUSELAGE',
          fatiguePercentage: 55,
          lastInspectionDate: new Date('2026-12-01T10:00:00.000Z'),
          // Tasa media = (4 + 2) / (2 + 1) = 2 %/h → (75 - 55) / 2 = 10 horas restantes
          recentFatigueEvents: [
            { delta: 4, flightHours: 2 },
            { delta: 2, flightHours: 1 },
          ],
        },
        {
          id: 102,
          meshNodeName: 'left_wing',
          componentName: 'Ala izquierda',
          componentType: 'WING',
          fatiguePercentage: 15,
          lastInspectionDate: null,
          // Sin eventos → estimated_hours_to_threshold debe ser null
          recentFatigueEvents: [],
        },
        {
          id: 103,
          meshNodeName: 'engines',
          componentName: 'Motores',
          componentType: 'ENGINE',
          fatiguePercentage: 75,
          lastInspectionDate: null,
          // Fatiga >= 75 → estimated_hours_to_threshold debe ser 0
          recentFatigueEvents: [{ delta: 3, flightHours: 1.5 }],
        },
      ],
      recentMissions: [
        {
          id: 10,
          missionDate: new Date('2026-12-20T14:30:00.000Z'),
          maxGForce: 6.5,
          maxEngineTemp: 820,
          flightHours: 1.5,
          landings: 1,
          weatherSeverityIndex: 1.15,
          weatherAvailable: true,
          pilotName: 'Piloto Uno',
        },
      ],
    },
    {
      aircraft: {
        id: 2,
        tailNumber: 'FLT-002',
        modelName: 'Eurofighter Typhoon',
        unit: '1.er Escuadrón',
        status: 'OPERATIONAL',
        totalFlightHours: 12,
        modelFile: 'eurofighter.glb',
        homeBase: { id: 1, name: 'Base Aérea Sector Norte' },
      },
      components: [
        {
          id: 201,
          meshNodeName: 'fuselage',
          componentName: 'Fuselaje',
          componentType: 'FUSELAGE',
          fatiguePercentage: 22,
          lastInspectionDate: null,
          recentFatigueEvents: [],
        },
      ],
      recentMissions: [],
    },
    {
      aircraft: {
        id: 3,
        tailNumber: 'FLT-003',
        modelName: 'F/A-18 Hornet',
        unit: '2.º Escuadrón',
        status: 'GROUNDED',
        totalFlightHours: 80,
        modelFile: 'f18.glb',
        homeBase: { id: 2, name: 'Base Aérea Sector Sur' },
      },
      components: [
        {
          id: 301,
          meshNodeName: 'engines',
          componentName: 'Motores',
          componentType: 'ENGINE',
          fatiguePercentage: 91,
          lastInspectionDate: null,
          recentFatigueEvents: [],
        },
      ],
      recentMissions: [],
    },
  ];
});

function buildTestApp() {
  const airBaseRepository: AirBaseRepository = {
    async listAll() {
      return [];
    },
    async findById() {
      return null;
    },
  };
  const missionRepository: MissionRepository = {
    async findAircraftMeta() {
      return null;
    },
    async registerMission() {
      throw new Error('No implementado en este stub');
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
    aircraftRepository: new InMemoryAircraftRepository(testAircraft),
    airBaseRepository,
    missionRepository,
    componentRepository,
    weatherService: createWeatherService({ apiKey: '' }),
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

describe('Aircraft read routes (/api/v1/aircraft)', () => {
  it('devuelve 401 en ambas rutas cuando no hay cookie de sesión', async () => {
    const app = buildTestApp();

    const listRes = await request(app).get('/api/v1/aircraft');
    expect(listRes.status).toBe(401);

    const diagRes = await request(app).get('/api/v1/aircraft/1/diagnostics');
    expect(diagRes.status).toBe(401);
  });

  it('filtra la flota por unidad para PILOT (2) y devuelve todas para MECHANIC (3)', async () => {
    const app = buildTestApp();

    const pilotAgent = await loginAs(app, 'PLT-001', 'pilot-pass-123');
    const pilotList = await pilotAgent.get('/api/v1/aircraft');
    expect(pilotList.status).toBe(200);
    expect(pilotList.body.aircraft).toHaveLength(2);
    expect(
      pilotList.body.aircraft.map((a: { tail_number: string }) => a.tail_number)
    ).toEqual(['FLT-001', 'FLT-002']);
    expect(pilotList.body.aircraft[0].max_fatigue_percentage).toBe(75);
    expect(typeof pilotList.body.aircraft[0].total_flight_hours).toBe('number');
    expect(typeof pilotList.body.aircraft[0].max_fatigue_percentage).toBe('number');

    const mechAgent = await loginAs(app, 'MCH-001', 'mech-pass-123');
    const mechList = await mechAgent.get('/api/v1/aircraft');
    expect(mechList.status).toBe(200);
    expect(mechList.body.aircraft).toHaveLength(3);
  });

  it('devuelve 200 con componentes, tipos numéricos y estimaciones de fatiga en aeronave propia', async () => {
    const app = buildTestApp();
    const pilotAgent = await loginAs(app, 'PLT-001', 'pilot-pass-123');

    const res = await pilotAgent.get('/api/v1/aircraft/1/diagnostics');
    expect(res.status).toBe(200);

    expect(res.body.aircraft).toEqual({
      id: 1,
      tail_number: 'FLT-001',
      model_name: 'F-22 Raptor',
      unit: '1.er Escuadrón',
      status: 'MAINTENANCE',
      total_flight_hours: 42.5,
      model_file: 'F22_01.glb',
      home_base: { id: 1, name: 'Base Aérea Sector Norte' },
    });
    expect(typeof res.body.aircraft.total_flight_hours).toBe('number');

    const [fuselage, leftWing, engines] = res.body.components;
    expect(typeof fuselage.fatigue_percentage).toBe('number');
    // Cálculo manual: delta (4 + 2) / horas (2 + 1) = 2 %/h → (75 - 55) / 2 = 10 h
    expect(fuselage.estimated_hours_to_threshold).toBe(10);
    expect(fuselage.last_inspection_date).toBe('2026-12-01T10:00:00.000Z');

    // Sin eventos → null
    expect(leftWing.estimated_hours_to_threshold).toBeNull();

    // Fatiga >= 75 → 0
    expect(engines.estimated_hours_to_threshold).toBe(0);

    expect(res.body.recent_missions).toHaveLength(1);
    const mission = res.body.recent_missions[0];
    expect(mission.pilot_name).toBe('Piloto Uno');
    expect(mission.mission_date).toBe('2026-12-20T14:30:00.000Z');
    expect(typeof mission.max_g_force).toBe('number');
    expect(typeof mission.max_engine_temp).toBe('number');
    expect(typeof mission.flight_hours).toBe('number');
    expect(typeof mission.weather_severity_index).toBe('number');
  });

  it('devuelve 404 NOT_FOUND idéntico si un PILOT pide aeronave de otra unidad o un id inexistente', async () => {
    const app = buildTestApp();
    const pilotAgent = await loginAs(app, 'PLT-001', 'pilot-pass-123');

    const otherUnitRes = await pilotAgent.get('/api/v1/aircraft/3/diagnostics');
    const missingRes = await pilotAgent.get('/api/v1/aircraft/999/diagnostics');

    expect(otherUnitRes.status).toBe(404);
    expect(missingRes.status).toBe(404);
    expect(otherUnitRes.body).toEqual(missingRes.body);
    expect(otherUnitRes.body.error.code).toBe('NOT_FOUND');
  });

  it('permite a MECHANIC consultar el diagnóstico de cualquier aeronave existente', async () => {
    const app = buildTestApp();
    const mechAgent = await loginAs(app, 'MCH-001', 'mech-pass-123');

    const res = await mechAgent.get('/api/v1/aircraft/3/diagnostics');
    expect(res.status).toBe(200);
    expect(res.body.aircraft.tail_number).toBe('FLT-003');
    expect(res.body.aircraft.unit).toBe('2.º Escuadrón');
  });

  it('devuelve 400 VALIDATION_ERROR cuando :id es inválido', async () => {
    const app = buildTestApp();
    const mechAgent = await loginAs(app, 'MCH-001', 'mech-pass-123');

    for (const badId of ['abc', '-1', '0', '1.5']) {
      const res = await mechAgent.get(`/api/v1/aircraft/${badId}/diagnostics`);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('no filtra nunca las cadenas passwordHash ni password en las respuestas', async () => {
    const app = buildTestApp();
    const mechAgent = await loginAs(app, 'MCH-001', 'mech-pass-123');

    const listRes = await mechAgent.get('/api/v1/aircraft');
    const diagRes = await mechAgent.get('/api/v1/aircraft/1/diagnostics');

    const serializedList = JSON.stringify(listRes.body);
    const serializedDiag = JSON.stringify(diagRes.body);

    expect(serializedList).not.toContain('passwordHash');
    expect(serializedList).not.toContain('password');
    expect(serializedDiag).not.toContain('passwordHash');
    expect(serializedDiag).not.toContain('password');
  });
});
