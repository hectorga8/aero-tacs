import { z } from 'zod';

export const airBaseIdParamSchema = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d*$/, 'El identificador de base debe ser un entero positivo')
    .transform((value) => Number.parseInt(value, 10))
    .refine((value) => Number.isSafeInteger(value) && value > 0, {
      message: 'El identificador de base debe ser un entero positivo válido',
    }),
});

export type AirBaseIdParams = z.infer<typeof airBaseIdParamSchema>;
