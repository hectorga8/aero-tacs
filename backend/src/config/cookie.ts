import type { CookieOptions } from 'express';
import type { Env } from './env.js';

export const AUTH_COOKIE_NAME = 'aerotacs_token';

/**
 * Opciones centralizadas de la cookie de sesión.
 * Se reutilizan tanto al crear la cookie en /login como al borrarla en /logout.
 */
export function getAuthCookieOptions(nodeEnv: Env['NODE_ENV']): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: nodeEnv === 'production',
    path: '/',
  };
}
