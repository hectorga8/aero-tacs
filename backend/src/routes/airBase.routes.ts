import { Router } from 'express';
import { createAirBaseController } from '../controllers/airBase.controller.js';
import { createAuthenticate } from '../middlewares/auth.js';
import { validateParams } from '../middlewares/validate.js';
import type { AirBaseRepository } from '../repositories/airBaseRepository.js';
import { airBaseIdParamSchema } from '../schemas/airBase.schemas.js';
import type { AuthService } from '../services/auth.service.js';
import type { WeatherService } from '../services/weather.service.js';

export interface AirBaseRouterDeps {
  authService: AuthService;
  airBaseRepository: AirBaseRepository;
  weatherService: WeatherService;
}

export function createAirBaseRouter(deps: AirBaseRouterDeps): Router {
  const router = Router();
  const authenticate = createAuthenticate(deps.authService);
  const controller = createAirBaseController({
    airBaseRepository: deps.airBaseRepository,
    weatherService: deps.weatherService,
  });

  router.get('/', authenticate, controller.list);
  router.get(
    '/:id/weather',
    authenticate,
    validateParams(airBaseIdParamSchema),
    controller.getWeather
  );

  return router;
}
