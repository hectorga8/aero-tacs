import type { Request, Response } from 'express';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '../config/cookie.js';
import type { Env } from '../config/env.js';
import { AppError } from '../errors/AppError.js';
import type { LoginInput } from '../schemas/auth.schemas.js';
import type { AuthService } from '../services/auth.service.js';

export interface AuthControllerDeps {
  authService: AuthService;
  nodeEnv: Env['NODE_ENV'];
}

export function createAuthController(deps: AuthControllerDeps) {
  const { authService, nodeEnv } = deps;
  const cookieOptions = getAuthCookieOptions(nodeEnv);

  return {
    async login(req: Request, res: Response): Promise<void> {
      const { service_number, password } = req.body as LoginInput;
      const user = await authService.login(service_number, password);
      const token = authService.signToken(user);

      res.cookie(AUTH_COOKIE_NAME, token, cookieOptions);
      res.status(200).json({ user: authService.toPublicUser(user) });
    },

    logout(_req: Request, res: Response): void {
      res.clearCookie(AUTH_COOKIE_NAME, cookieOptions);
      res.status(204).send();
    },

    async me(req: Request, res: Response): Promise<void> {
      if (!req.user) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Sesión no iniciada');
      }

      const user = await authService.getUserById(req.user.id);
      if (!user) {
        throw new AppError(401, 'UNAUTHENTICATED', 'Usuario no válido');
      }

      res.status(200).json({ user: authService.toPublicUser(user) });
    },
  };
}
