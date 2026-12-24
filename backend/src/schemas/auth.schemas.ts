import { z } from 'zod';

export const loginSchema = z.object({
  service_number: z
    .string({
      required_error: 'El número de servicio es obligatorio',
      invalid_type_error: 'El número de servicio debe ser texto',
    })
    .trim()
    .min(1, 'El número de servicio es obligatorio')
    .max(32, 'El número de servicio no puede superar los 32 caracteres'),
  password: z
    .string({
      required_error: 'La contraseña es obligatoria',
      invalid_type_error: 'La contraseña debe ser texto',
    })
    .min(1, 'La contraseña es obligatoria')
    .max(128, 'La contraseña no puede superar los 128 caracteres'),
});

export type LoginInput = z.infer<typeof loginSchema>;
