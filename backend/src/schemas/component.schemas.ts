import { z } from 'zod';

export const componentIdParamSchema = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d*$/, 'El identificador de componente debe ser un entero positivo')
    .transform((value) => Number.parseInt(value, 10))
    .refine((value) => Number.isSafeInteger(value) && value > 0, {
      message: 'El identificador de componente debe ser un entero positivo válido',
    }),
});

export const repairComponentSchema = z.preprocess(
  (val) => (val === undefined ? {} : val),
  z
    .object({
      notes: z
        .string({ invalid_type_error: 'Las notas deben ser texto' })
        .trim()
        .max(500, 'Las notas no pueden superar los 500 caracteres')
        .optional(),
    })
    .strict()
);

export type RepairComponentInput = z.infer<typeof repairComponentSchema>;
