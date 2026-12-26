import type { Request, Response } from 'express';
import { AppError } from '../errors/AppError.js';
import type { AirBaseRepository } from '../repositories/airBaseRepository.js';
import { airBaseIdParamSchema } from '../schemas/airBase.schemas.js';
import type { WeatherService } from '../services/weather.service.js';

export function createAirBaseController(deps: {
  airBaseRepository: AirBaseRepository;
  weatherService: WeatherService;
}) {
  const { airBaseRepository, weatherService } = deps;

  return {
    async list(_req: Request, res: Response): Promise<void> {
      const bases = await airBaseRepository.listAll();
      res.status(200).json({
        air_bases: bases.map((base) => ({
          id: base.id,
          name: base.name,
          icao_code: base.icaoCode,
        })),
      });
    },

    async getWeather(req: Request, res: Response): Promise<void> {
      const { id } = airBaseIdParamSchema.parse(req.params);
      const base = await airBaseRepository.findById(id);
      if (!base) {
        throw new AppError(404, 'NOT_FOUND', 'Base aérea no encontrada');
      }

      const weather = await weatherService.getWeather({
        baseId: base.id,
        latitude: base.latitude,
        longitude: base.longitude,
      });

      res.status(200).json({
        weather: {
          available: weather.available,
          wind_gust_ms: weather.gustMs,
          temperature_c: weather.tempC,
          severity_index: weather.severity,
        },
      });
    },
  };
}
