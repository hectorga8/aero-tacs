import type { Request, Response } from 'express';
import { AppError } from '../errors/AppError.js';
import {
  componentIdParamSchema,
  type RepairComponentInput,
} from '../schemas/component.schemas.js';
import type { ComponentService } from '../services/component.service.js';

export function createComponentController(deps: {
  componentService: ComponentService;
}) {
  const { componentService } = deps;

  return {
    async repair(req: Request, res: Response): Promise<void> {
      if (!req.user) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Sesión no iniciada');
      }

      const { id } = componentIdParamSchema.parse(req.params);
      const body = req.body as RepairComponentInput;
      const result = await componentService.repair(id, req.user.id, body.notes);
      res.status(200).json(result);
    },
  };
}
