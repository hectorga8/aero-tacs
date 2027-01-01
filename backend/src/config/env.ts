import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatoria'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET debe tener al menos 16 caracteres'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  COOKIE_DOMAIN: z.string().default('localhost'),
  TRUST_PROXY: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .default('false')
    .transform((value) => value === 'true' || value === '1'),
  OPENWEATHER_API_KEY: z.string().optional().default(''),
  MODEL_BASE_URL: z.string().optional().default('/models/'),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Valida las variables de entorno al arranque y aborta si falta alguna obligatoria.
 */
export function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error('Error en variables de entorno:', parsed.error.flatten().fieldErrors);
    process.exit(1);
  }
  return parsed.data;
}
