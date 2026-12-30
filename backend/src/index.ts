import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { PrismaAirBaseRepository } from './repositories/prismaAirBaseRepository.js';
import { PrismaAircraftRepository } from './repositories/prismaAircraftRepository.js';
import { PrismaComponentRepository } from './repositories/prismaComponentRepository.js';
import { PrismaMissionRepository } from './repositories/prismaMissionRepository.js';
import { PrismaUserRepository } from './repositories/prismaUserRepository.js';
import { createWeatherService } from './services/weather.service.js';

const env = loadEnv();
const userRepository = new PrismaUserRepository();
const aircraftRepository = new PrismaAircraftRepository();
const airBaseRepository = new PrismaAirBaseRepository();
const missionRepository = new PrismaMissionRepository();
const componentRepository = new PrismaComponentRepository();
const weatherService = createWeatherService({
  apiKey: env.OPENWEATHER_API_KEY,
});

const app = createApp({
  env,
  userRepository,
  aircraftRepository,
  airBaseRepository,
  missionRepository,
  componentRepository,
  weatherService,
});

app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'AERO-TACS backend iniciado');
});
