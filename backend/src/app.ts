import cookieParser from 'cookie-parser';
import express, { type Request, type Response } from 'express';
import helmet from 'helmet';

/**
 * Construye la instancia de Express sin acoplarla al arranque del puerto,
 * lo que facilita probarla directamente con Supertest.
 */
export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/v1/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', service: 'aero-tacs-backend' });
  });

  return app;
}
