import bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { AUTH_COOKIE_NAME } from '../config/cookie.js';
import { createAuthenticate, requireRole } from '../middlewares/auth.js';
import { errorHandler } from '../middlewares/errorHandler.js';
import type { AirBaseRepository } from '../repositories/airBaseRepository.js';
import type { AircraftRepository } from '../repositories/aircraftRepository.js';
import type { ComponentRepository } from '../repositories/componentRepository.js';
import type { MissionRepository } from '../repositories/missionRepository.js';
import type { UserRecord, UserRepository } from '../repositories/userRepository.js';
import { createAuthService } from '../services/auth.service.js';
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

let testUsers: UserRecord[] = [];

beforeAll(async () => {
  const pilotHash = await bcrypt.hash('pilot-pass-123', 4);
  const mechanicHash = await bcrypt.hash('mech-pass-123', 4);

  testUsers = [
    {
      id: 1,
      serviceNumber: 'PLT-001',
      fullName: 'Piloto Test',
      passwordHash: pilotHash,
      role: 'PILOT',
      unit: '1.er Escuadrón',
    },
    {
      id: 2,
      serviceNumber: 'MCH-001',
      fullName: 'Mecánico Test',
      passwordHash: mechanicHash,
      role: 'MECHANIC',
      unit: null,
    },
  ];
});

function buildTestApp(maxAttempts = 50, trustProxy = false) {
  const userRepository = new InMemoryUserRepository(testUsers);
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
      TRUST_PROXY: trustProxy,
    },
    userRepository,
    aircraftRepository,
    airBaseRepository,
    missionRepository,
    componentRepository,
    weatherService: createWeatherService({ apiKey: '' }),
    loginRateLimit: {
      windowMs: 60_000,
      max: maxAttempts,
    },
  });
}

function extractSetCookieHeader(headers: Record<string, string | string[] | undefined>): string {
  const raw = headers['set-cookie'];
  if (Array.isArray(raw)) {
    return raw.join('; ');
  }
  return raw ?? '';
}

describe('Auth routes (/api/v1/auth)', () => {
  it('devuelve 200, { user } sin contraseña y cookie httpOnly SameSite=Strict al hacer login correcto', async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ service_number: 'PLT-001', password: 'pilot-pass-123' });

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: 1,
      service_number: 'PLT-001',
      full_name: 'Piloto Test',
      role: 'PILOT',
      unit: '1.er Escuadrón',
    });
    expect(res.body.user.password).toBeUndefined();
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.password_hash).toBeUndefined();

    const setCookie = extractSetCookieHeader(res.headers);
    expect(setCookie).toContain(`${AUTH_COOKIE_NAME}=`);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
  });

  it('devuelve 401 con exactamente el mismo cuerpo para contraseña incorrecta y usuario inexistente', async () => {
    const app = buildTestApp();

    const wrongPasswordRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ service_number: 'PLT-001', password: 'wrong-password' });

    const unknownUserRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ service_number: 'NO-EXISTE', password: 'wrong-password' });

    expect(wrongPasswordRes.status).toBe(401);
    expect(unknownUserRes.status).toBe(401);
    expect(wrongPasswordRes.body).toEqual(unknownUserRes.body);
    expect(wrongPasswordRes.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('devuelve 400 VALIDATION_ERROR con campos faltantes, tipos incorrectos y cadenas de 10.000 caracteres', async () => {
    const app = buildTestApp();

    const missingFields = await request(app).post('/api/v1/auth/login').send({});
    expect(missingFields.status).toBe(400);
    expect(missingFields.body.error.code).toBe('VALIDATION_ERROR');

    const wrongTypes = await request(app)
      .post('/api/v1/auth/login')
      .send({ service_number: 12345, password: true });
    expect(wrongTypes.status).toBe(400);
    expect(wrongTypes.body.error.code).toBe('VALIDATION_ERROR');

    const hugeString = 'a'.repeat(10_000);
    const tooLong = await request(app)
      .post('/api/v1/auth/login')
      .send({ service_number: hugeString, password: hugeString });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('devuelve 400 INVALID_JSON cuando el cuerpo no es JSON válido', async () => {
    const app = buildTestApp();

    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{bad json');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('protege GET /me: 401 sin cookie y 200 con cookie válida', async () => {
    const app = buildTestApp();

    const noCookieRes = await request(app).get('/api/v1/auth/me');
    expect(noCookieRes.status).toBe(401);
    expect(noCookieRes.body.error.code).toBe('UNAUTHENTICATED');

    const agent = request.agent(app);
    const loginRes = await agent
      .post('/api/v1/auth/login')
      .send({ service_number: 'MCH-001', password: 'mech-pass-123' });
    expect(loginRes.status).toBe(200);

    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user).toEqual({
      id: 2,
      service_number: 'MCH-001',
      full_name: 'Mecánico Test',
      role: 'MECHANIC',
      unit: null,
    });
  });

  it('rechaza con 401 en GET /me tokens basura, caducados, con otro secreto o alg: none', async () => {
    const app = buildTestApp();

    // Token basura
    const garbageRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=esto-no-es-un-jwt`);
    expect(garbageRes.status).toBe(401);

    // Token caducado (expiresIn negativo)
    const expiredToken = jwt.sign(
      { sub: '1', role: 'PILOT', unit: '1.er Escuadrón' },
      TEST_SECRET,
      { algorithm: 'HS256', expiresIn: -10 }
    );
    const expiredRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${expiredToken}`);
    expect(expiredRes.status).toBe(401);

    // Token firmado con otro secreto
    const wrongSecretToken = jwt.sign(
      { sub: '1', role: 'PILOT', unit: '1.er Escuadrón' },
      'otro-secreto-completamente-distinto',
      { algorithm: 'HS256', expiresIn: '1h' }
    );
    const wrongSecretRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${wrongSecretToken}`);
    expect(wrongSecretRes.status).toBe(401);

    // Token con alg: none (ataque clásico sin firma)
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString(
      'base64url'
    );
    const payload = Buffer.from(
      JSON.stringify({ sub: '1', role: 'PILOT', unit: '1.er Escuadrón' })
    ).toString('base64url');
    const algNoneToken = `${header}.${payload}.`;
    const algNoneRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${algNoneToken}`);
    expect(algNoneRes.status).toBe(401);
  });

  it('borra la cookie y devuelve 204 al hacer logout', async () => {
    const app = buildTestApp();
    const agent = request.agent(app);

    await agent
      .post('/api/v1/auth/login')
      .send({ service_number: 'PLT-001', password: 'pilot-pass-123' });

    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(204);

    const setCookie = extractSetCookieHeader(logoutRes.headers);
    expect(setCookie).toContain(`${AUTH_COOKIE_NAME}=;`);

    const meAfterLogout = await agent.get('/api/v1/auth/me');
    expect(meAfterLogout.status).toBe(401);
  });

  it('aplica requireRole: 401 sin cookie, 403 con piloto y 200 con mecánico', async () => {
    const userRepository = new InMemoryUserRepository(testUsers);
    const authService = createAuthService({
      userRepository,
      jwtSecret: TEST_SECRET,
      jwtExpiresIn: '8h',
    });
    const authenticate = createAuthenticate(authService);

    const miniApp = express();
    miniApp.use(cookieParser());
    miniApp.get('/mechanic-only', authenticate, requireRole('MECHANIC'), (_req, res) => {
      res.status(200).json({ ok: true });
    });
    miniApp.use(errorHandler);

    const pilotUser = testUsers[0]!;
    const mechanicUser = testUsers[1]!;
    const pilotToken = authService.signToken(pilotUser);
    const mechanicToken = authService.signToken(mechanicUser);

    const unauthRes = await request(miniApp).get('/mechanic-only');
    expect(unauthRes.status).toBe(401);

    const forbiddenRes = await request(miniApp)
      .get('/mechanic-only')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${pilotToken}`);
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');

    const okRes = await request(miniApp)
      .get('/mechanic-only')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${mechanicToken}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body).toEqual({ ok: true });
  });

  it('bloquea con 429 TOO_MANY_REQUESTS tras 3 intentos fallidos, sin contar los logins correctos', async () => {
    const app = buildTestApp(3);

    // Varios logins correctos seguidos no consumen el límite gracias a skipSuccessfulRequests: true
    for (let i = 0; i < 5; i += 1) {
      const okAttempt = await request(app)
        .post('/api/v1/auth/login')
        .send({ service_number: 'PLT-001', password: 'pilot-pass-123' });
      expect(okAttempt.status).toBe(200);
    }

    // 3 intentos fallidos seguidos sí agotan el límite
    for (let i = 0; i < 3; i += 1) {
      const attempt = await request(app)
        .post('/api/v1/auth/login')
        .send({ service_number: 'PLT-001', password: 'wrong-password' });
      expect(attempt.status).toBe(401);
    }

    const blocked = await request(app)
      .post('/api/v1/auth/login')
      .send({ service_number: 'PLT-001', password: 'pilot-pass-123' });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
  });

  it('distingue IPs distintas mediante X-Forwarded-For cuando TRUST_PROXY está activado', async () => {
    const app = buildTestApp(3, true);

    for (let i = 0; i < 3; i += 1) {
      const attempt = await request(app)
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', '203.0.113.10')
        .send({ service_number: 'PLT-001', password: 'wrong-password' });
      expect(attempt.status).toBe(401);
    }

    const blockedFirstIp = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '203.0.113.10')
      .send({ service_number: 'PLT-001', password: 'pilot-pass-123' });
    expect(blockedFirstIp.status).toBe(429);

    // Otra IP detrás del proxy mantiene su propio contador y puede iniciar sesión
    const secondIp = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '203.0.113.20')
      .send({ service_number: 'PLT-001', password: 'pilot-pass-123' });
    expect(secondIp.status).toBe(200);
  });
});
