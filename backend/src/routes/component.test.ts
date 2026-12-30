import bcrypt from 'bcrypt';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { AppError } from '../errors/AppError.js';
import type { AirBaseRepository } from '../repositories/airBaseRepository.js';
import type {
  AircraftRepository,
  AircraftStatus,
} from '../repositories/aircraftRepository.js';
import type {
  ComponentRepository,
  RepairComponentParams,
  RepairComponentResult,
} from '../repositories/componentRepository.js';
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

interface StoredComponent {
  id: number;
  aircraftId: number;
  meshNodeName: string;
  fatiguePercentage: number;
  lastInspectionDate: Date | null;
}

interface StoredAircraft {
  id: number;
  unit: string;
  status: AircraftStatus;
}

class InMemoryComponentRepository implements ComponentRepository {
  private nextActionId = 1;
  public actions: Array<{
    id: number;
    componentId: number;
    mechanicId: number;
    fatigueBefore: number;
    notes: string | null;
  }> = [];

  constructor(
    private readonly aircraftList: StoredAircraft[],
    private readonly components: StoredComponent[]
  ) {}

  async repairComponent(
    params: RepairComponentParams
  ): Promise<RepairComponentResult> {
    const target = this.components.find((c) => c.id === params.componentId);
    if (!target) {
      throw new AppError(404, 'NOT_FOUND', 'Componente no encontrado');
    }

    if (target.fatiguePercentage === 0) {
      throw new AppError(
        409,
        'NO_REPAIR_NEEDED',
        'La pieza no necesita reparación'
      );
    }

    const aircraft = this.aircraftList.find((a) => a.id === target.aircraftId);
    if (!aircraft) {
      throw new AppError(404, 'NOT_FOUND', 'Aeronave no encontrada');
    }

    const fatigueBefore = target.fatiguePercentage;
    const now = new Date('2026-12-30T11:50:00.000Z');

    target.fatiguePercentage = 0;
    target.lastInspectionDate = now;

    const actionId = this.nextActionId++;
    this.actions.push({
      id: actionId,
      componentId: target.id,
      mechanicId: params.mechanicId,
      fatigueBefore,
      notes: params.notes,
    });

    const siblingPercentages = this.components
      .filter((c) => c.aircraftId === aircraft.id)
      .map((c) => c.fatiguePercentage);
    aircraft.status = params.computeNextStatus(siblingPercentages);

    return {
      component: {
        id: target.id,
        meshNodeName: target.meshNodeName,
        fatiguePercentage: target.fatiguePercentage,
        lastInspectionDate: now,
      },
      aircraft: {
        id: aircraft.id,
        status: aircraft.status,
      },
      maintenanceAction: {
        id: actionId,
        fatigueBefore,
        performedAt: now,
      },
    };
  }
}

let testUsers: UserRecord[] = [];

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

function buildTestApp(
  aircraftList?: StoredAircraft[],
  components?: StoredComponent[]
) {
  const storedAircraft: StoredAircraft[] = aircraftList ?? [
    { id: 1, unit: '2.º Escuadrón', status: 'GROUNDED' },
  ];
  const storedComponents: StoredComponent[] = components ?? [
    {
      id: 10,
      aircraftId: 1,
      meshNodeName: 'engines',
      fatiguePercentage: 92,
      lastInspectionDate: null,
    },
    {
      id: 11,
      aircraftId: 1,
      meshNodeName: 'left_wing',
      fatiguePercentage: 78,
      lastInspectionDate: null,
    },
    {
      id: 12,
      aircraftId: 1,
      meshNodeName: 'fuselage',
      fatiguePercentage: 0,
      lastInspectionDate: null,
    },
  ];

  const componentRepository = new InMemoryComponentRepository(
    storedAircraft,
    storedComponents
  );

  const aircraftRepository: AircraftRepository = {
    async listVisible() {
      return [];
    },
    async findDiagnostics() {
      return null;
    },
  };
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

  const app = createApp({
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: TEST_SECRET,
      JWT_EXPIRES_IN: '8h',
    },
    userRepository: new InMemoryUserRepository(testUsers),
    aircraftRepository,
    airBaseRepository,
    missionRepository,
    componentRepository,
    weatherService: createWeatherService({ apiKey: '' }),
  });

  return { app, componentRepository };
}

async function loginAs(
  app: ReturnType<typeof buildTestApp>['app'],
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

describe('Component repair route (PATCH /api/v1/components/:id/repair)', () => {
  it('aplica RBAC: 401 sin cookie y 403 si el usuario es PILOT', async () => {
    const { app } = buildTestApp();

    const unauth = await request(app).patch('/api/v1/components/10/repair');
    expect(unauth.status).toBe(401);

    const pilot = await loginAs(app, 'PLT-001', 'pilot-pass-123');
    const forbidden = await pilot.patch('/api/v1/components/10/repair');
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');
  });

  it('devuelve 404 si el componente no existe y 400 si :id es inválido', async () => {
    const { app } = buildTestApp();
    const mechanic = await loginAs(app, 'MCH-001', 'mech-pass-123');

    const missing = await mechanic.patch('/api/v1/components/999/repair');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');

    for (const badId of ['abc', '0', '-1', '1.5']) {
      const badRes = await mechanic.patch(`/api/v1/components/${badId}/repair`);
      expect(badRes.status).toBe(400);
      expect(badRes.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('devuelve 409 NO_REPAIR_NEEDED cuando la pieza ya tiene fatiga 0', async () => {
    const { app } = buildTestApp();
    const mechanic = await loginAs(app, 'MCH-001', 'mech-pass-123');

    const res = await mechanic.patch('/api/v1/components/12/repair');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NO_REPAIR_NEEDED');
  });

  it('devuelve 400 VALIDATION_ERROR con campo extra o notas mayores de 500 caracteres', async () => {
    const { app } = buildTestApp();
    const mechanic = await loginAs(app, 'MCH-001', 'mech-pass-123');

    const extraField = await mechanic
      .patch('/api/v1/components/10/repair')
      .send({ extra: 'no-permitido' });
    expect(extraField.status).toBe(400);
    expect(extraField.body.error.code).toBe('VALIDATION_ERROR');

    const tooLongNotes = await mechanic
      .patch('/api/v1/components/10/repair')
      .send({ notes: 'a'.repeat(501) });
    expect(tooLongNotes.status).toBe(400);
    expect(tooLongNotes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('repara con éxito (200), pone fatiga a 0, registra fatigue_before y recalcula estado', async () => {
    const { app, componentRepository } = buildTestApp();
    const mechanic = await loginAs(app, 'MCH-001', 'mech-pass-123');

    // Reparamos la pieza más grave (92 %), pero queda otra pieza en 78 % (>= 75) -> MAINTENANCE
    const res1 = await mechanic
      .patch('/api/v1/components/10/repair')
      .send({ notes: 'Sustitución de álabes de turbina' });

    expect(res1.status).toBe(200);
    expect(res1.body).toEqual({
      component: {
        id: 10,
        mesh_node_name: 'engines',
        fatigue_percentage: 0,
        last_inspection_date: '2026-12-30T11:50:00.000Z',
      },
      aircraft: {
        id: 1,
        status: 'MAINTENANCE',
      },
      maintenance_action: {
        id: 1,
        fatigue_before: 92,
        performed_at: '2026-12-30T11:50:00.000Z',
      },
    });
    expect(componentRepository.actions[0]?.notes).toBe(
      'Sustitución de álabes de turbina'
    );

    // Reparamos ahora la pieza de 78 % (sin body) -> ya no queda ninguna >= 75 -> OPERATIONAL
    const res2 = await mechanic.patch('/api/v1/components/11/repair');
    expect(res2.status).toBe(200);
    expect(res2.body.component.fatigue_percentage).toBe(0);
    expect(res2.body.maintenance_action.fatigue_before).toBe(78);
    expect(res2.body.aircraft.status).toBe('OPERATIONAL');
  });
});
