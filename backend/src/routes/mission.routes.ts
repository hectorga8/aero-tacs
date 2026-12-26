import { Router } from 'express';
import { createMissionController } from '../controllers/mission.controller.js';
import { createAuthenticate, requireRole } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';
import { telemetrySchema } from '../schemas/mission.schemas.js';
import type { AuthService } from '../services/auth.service.js';
import type { MissionService } from '../services/mission.service.js';

export interface MissionRouterDeps {
  authService: AuthService;
  missionService: MissionService;
}

export function createMissionRouter(deps: MissionRouterDeps): Router {
  const router = Router();
  const authenticate = createAuthenticate(deps.authService);
  const controller = createMissionController({
    missionService: deps.missionService,
  });

  router.post(
    '/telemetry',
    authenticate,
    requireRole('PILOT'),
    validateBody(telemetrySchema),
    controller.registerTelemetry
  );

  return router;
}
