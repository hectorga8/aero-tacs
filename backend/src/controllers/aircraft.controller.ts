import type { Request, Response } from 'express';
import { AppError } from '../errors/AppError.js';
import { aircraftIdParamSchema } from '../schemas/aircraft.schemas.js';
import type { AircraftService } from '../services/aircraft.service.js';

export function createAircraftController(deps: { aircraftService: AircraftService }) {
  const { aircraftService } = deps;

  return {
    async list(req: Request, res: Response): Promise<void> {
      if (!req.user) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Sesión no iniciada');
      }

      const result = await aircraftService.listAircraft({
        role: req.user.role,
        unit: req.user.unit,
      });
      res.status(200).json(result);
    },

    async getDiagnostics(req: Request, res: Response): Promise<void> {
      if (!req.user) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Sesión no iniciada');
      }

      const { id } = aircraftIdParamSchema.parse(req.params);
      const result = await aircraftService.getDiagnostics(
        {
          role: req.user.role,
          unit: req.user.unit,
        },
        id
      );
      res.status(200).json(result);
    },
  };
}
