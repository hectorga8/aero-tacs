import type { Request, Response } from 'express';
import { AppError } from '../errors/AppError.js';
import type { TelemetryInput } from '../schemas/mission.schemas.js';
import type { MissionService } from '../services/mission.service.js';

export function createMissionController(deps: { missionService: MissionService }) {
  const { missionService } = deps;

  return {
    async registerTelemetry(req: Request, res: Response): Promise<void> {
      if (!req.user) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Sesión no iniciada');
      }

      const input = req.body as TelemetryInput;
      const result = await missionService.registerTelemetry(req.user, input);
      res.status(201).json(result);
    },
  };
}
