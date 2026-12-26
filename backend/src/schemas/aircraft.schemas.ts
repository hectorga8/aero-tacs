import { z } from 'zod';

export const aircraftIdParamSchema = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d*$/, 'El identificador de aeronave debe ser un entero positivo')
    .transform((value) => Number.parseInt(value, 10))
    .refine((value) => Number.isSafeInteger(value) && value > 0, {
      message: 'El identificador de aeronave debe ser un entero positivo válido',
    }),
});

export type AircraftIdParams = z.infer<typeof aircraftIdParamSchema>;
