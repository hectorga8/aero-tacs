import cookieParser from 'cookie-parser';
import express, { type Express, type Request, type Response } from 'express';
import helmet from 'helmet';
import type { Env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import type { AirBaseRepository } from './repositories/airBaseRepository.js';
import type { AircraftRepository } from './repositories/aircraftRepository.js';
import type { ComponentRepository } from './repositories/componentRepository.js';
import type { MissionRepository } from './repositories/missionRepository.js';
import type { UserRepository } from './repositories/userRepository.js';
import { createAirBaseRouter } from './routes/airBase.routes.js';
import { createAircraftRouter } from './routes/aircraft.routes.js';
import { createAuthRouter, type LoginRateLimitOptions } from './routes/auth.routes.js';
import { createComponentRouter } from './routes/component.routes.js';
import { createMissionRouter } from './routes/mission.routes.js';
import { createAircraftService } from './services/aircraft.service.js';
import { createAuthService } from './services/auth.service.js';
import { createComponentService } from './services/component.service.js';
import { createMissionService } from './services/mission.service.js';
import type { WeatherService } from './services/weather.service.js';

export interface AppDependencies {
  env: Pick<Env, 'NODE_ENV' | 'JWT_SECRET' | 'JWT_EXPIRES_IN'> & {
    TRUST_PROXY?: boolean;
  };
  userRepository: UserRepository;
  aircraftRepository: AircraftRepository;
  airBaseRepository: AirBaseRepository;
  missionRepository: MissionRepository;
  componentRepository: ComponentRepository;
  weatherService: WeatherService;
  loginRateLimit?: LoginRateLimitOptions;
}

/**
 * Construye la instancia de Express recibiendo sus dependencias por parámetro,
 * lo que permite probarla con Supertest sin levantar el puerto ni depender de process.env.
 */
export function createApp(deps: AppDependencies): Express {
  const app = express();

  if (deps.env.TRUST_PROXY) {
    app.set('trust proxy', 1);
  }

  const authService = createAuthService({
    userRepository: deps.userRepository,
    jwtSecret: deps.env.JWT_SECRET,
    jwtExpiresIn: deps.env.JWT_EXPIRES_IN,
  });

  const aircraftService = createAircraftService({
    aircraftRepository: deps.aircraftRepository,
  });

  const missionService = createMissionService({
    missionRepository: deps.missionRepository,
    airBaseRepository: deps.airBaseRepository,
    weatherService: deps.weatherService,
  });

  const componentService = createComponentService({
    componentRepository: deps.componentRepository,
  });

  app.use(helmet());
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/v1/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', service: 'aero-tacs-backend' });
  });

  app.use(
    '/api/v1/auth',
    createAuthRouter({
      authService,
      nodeEnv: deps.env.NODE_ENV,
      ...(deps.loginRateLimit !== undefined
        ? { loginRateLimit: deps.loginRateLimit }
        : {}),
    })
  );

  app.use(
    '/api/v1/aircraft',
    createAircraftRouter({
      authService,
      aircraftService,
    })
  );

  app.use(
    '/api/v1/air-bases',
    createAirBaseRouter({
      authService,
      airBaseRepository: deps.airBaseRepository,
      weatherService: deps.weatherService,
    })
  );

  app.use(
    '/api/v1/missions',
    createMissionRouter({
      authService,
      missionService,
    })
  );

  app.use(
    '/api/v1/components',
    createComponentRouter({
      authService,
      componentService,
    })
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
