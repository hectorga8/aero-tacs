import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { PrismaAircraftRepository } from './repositories/prismaAircraftRepository.js';
import { PrismaUserRepository } from './repositories/prismaUserRepository.js';

const env = loadEnv();
const userRepository = new PrismaUserRepository();
const aircraftRepository = new PrismaAircraftRepository();
const app = createApp({ env, userRepository, aircraftRepository });

app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'AERO-TACS backend iniciado');
});
