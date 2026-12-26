import { z } from 'zod';

export const telemetrySchema = z
  .object({
    aircraft_id: z.number().int().positive(),
    base_id: z.number().int().positive(),
    max_g_force: z.number().finite().min(-3).max(12),
    max_engine_temp: z.number().finite().min(200).max(1200),
    flight_hours: z.number().finite().gt(0).max(12),
    landings: z.number().int().min(0).max(10).default(1),
  })
  .strict();

export type TelemetryInput = z.infer<typeof telemetrySchema>;
