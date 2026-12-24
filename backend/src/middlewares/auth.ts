import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AUTH_COOKIE_NAME } from '../config/cookie.js';
import { AppError } from '../errors/AppError.js';
import type { UserRole } from '../repositories/userRepository.js';
import type { AuthService } from '../services/auth.service.js';

/**
 * Middleware de autenticación: lee la cookie httpOnly, verifica el JWT HS256
 * e inyecta req.user para los siguientes middlewares y controladores.
 */
export function createAuthenticate(authService: AuthService): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const rawToken = cookies?.[AUTH_COOKIE_NAME];

    if (typeof rawToken !== 'string' || rawToken.length === 0) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Sesión no iniciada'));
      return;
    }

    try {
      req.user = authService.verifyToken(rawToken);
      next();
    } catch (err: unknown) {
      next(err);
    }
  };
}

/**
 * Middleware de autorización por rol (RBAC). Debe ejecutarse después de authenticate.
 */
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Sesión no iniciada'));
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          'No tienes permisos para acceder a este recurso'
        )
      );
      return;
    }

    next();
  };
}
