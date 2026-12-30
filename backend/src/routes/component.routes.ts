import { Router } from 'express';
import { createComponentController } from '../controllers/component.controller.js';
import { createAuthenticate, requireRole } from '../middlewares/auth.js';
import { validateBody, validateParams } from '../middlewares/validate.js';
import {
  componentIdParamSchema,
  repairComponentSchema,
} from '../schemas/component.schemas.js';
import type { AuthService } from '../services/auth.service.js';
import type { ComponentService } from '../services/component.service.js';

export interface ComponentRouterDeps {
  authService: AuthService;
  componentService: ComponentService;
}

export function createComponentRouter(deps: ComponentRouterDeps): Router {
  const router = Router();
  const authenticate = createAuthenticate(deps.authService);
  const controller = createComponentController({
    componentService: deps.componentService,
  });

  router.patch(
    '/:id/repair',
    authenticate,
    requireRole('MECHANIC'),
    validateParams(componentIdParamSchema),
    validateBody(repairComponentSchema),
    controller.repair
  );

  return router;
}
