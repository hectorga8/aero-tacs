import cookieParser from 'cookie-parser';
import express, { type Express, type Request, type Response } from 'express';
import helmet from 'helmet';
import type { Env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import type { AircraftRepository } from './repositories/aircraftRepository.js';
import type { UserRepository } from './repositories/userRepository.js';
import { createAircraftRouter } from './routes/aircraft.routes.js';
import { createAuthRouter, type LoginRateLimitOptions } from './routes/auth.routes.js';
import { createAircraftService } from './services/aircraft.service.js';
import { createAuthService } from './services/auth.service.js';

export interface AppDependencies {
  env: Pick<Env, 'NODE_ENV' | 'JWT_SECRET' | 'JWT_EXPIRES_IN'>;
  userRepository: UserRepository;
  aircraftRepository: AircraftRepository;
  loginRateLimit?: LoginRateLimitOptions;
}

/**
 * Construye la instancia de Express recibiendo sus dependencias por parámetro,
 * lo que permite probarla con Supertest sin levantar el puerto ni depender de process.env.
 */
export function createApp(deps: AppDependencies): Express {
  const app = express();

  const authService = createAuthService({
    userRepository: deps.userRepository,
    jwtSecret: deps.env.JWT_SECRET,
    jwtExpiresIn: deps.env.JWT_EXPIRES_IN,
  });

  const aircraftService = createAircraftService({
    aircraftRepository: deps.aircraftRepository,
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

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
