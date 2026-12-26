import { Router } from 'express';
import { createAircraftController } from '../controllers/aircraft.controller.js';
import { createAuthenticate } from '../middlewares/auth.js';
import { validateParams } from '../middlewares/validate.js';
import { aircraftIdParamSchema } from '../schemas/aircraft.schemas.js';
import type { AircraftService } from '../services/aircraft.service.js';
import type { AuthService } from '../services/auth.service.js';

export interface AircraftRouterDeps {
  authService: AuthService;
  aircraftService: AircraftService;
}

export function createAircraftRouter(deps: AircraftRouterDeps): Router {
  const router = Router();
  const authenticate = createAuthenticate(deps.authService);
  const controller = createAircraftController({
    aircraftService: deps.aircraftService,
  });

  router.get('/', authenticate, controller.list);
  router.get(
    '/:id/diagnostics',
    authenticate,
    validateParams(aircraftIdParamSchema),
    controller.getDiagnostics
  );

  return router;
}
