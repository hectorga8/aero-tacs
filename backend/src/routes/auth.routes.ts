import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import type { Env } from '../config/env.js';
import { createAuthController } from '../controllers/auth.controller.js';
import { createAuthenticate } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';
import { loginSchema } from '../schemas/auth.schemas.js';
import type { AuthService } from '../services/auth.service.js';

export interface LoginRateLimitOptions {
  windowMs: number;
  max: number;
}

export interface AuthRouterDeps {
  authService: AuthService;
  nodeEnv: Env['NODE_ENV'];
  loginRateLimit?: LoginRateLimitOptions;
}

const DEFAULT_LOGIN_RATE_LIMIT: LoginRateLimitOptions = {
  windowMs: 15 * 60 * 1000,
  max: 5,
};

export function createAuthRouter(deps: AuthRouterDeps): Router {
  const router = Router();
  const controller = createAuthController({
    authService: deps.authService,
    nodeEnv: deps.nodeEnv,
  });
  const authenticate = createAuthenticate(deps.authService);
  const rateLimitConfig = deps.loginRateLimit ?? DEFAULT_LOGIN_RATE_LIMIT;

  const loginLimiter = rateLimit({
    windowMs: rateLimitConfig.windowMs,
    limit: rateLimitConfig.max,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'TOO_MANY_REQUESTS',
          message:
            'Demasiados intentos de inicio de sesión. Inténtalo de nuevo más tarde.',
        },
      });
    },
  });

  router.post('/login', loginLimiter, validateBody(loginSchema), controller.login);
  router.post('/logout', controller.logout);
  router.get('/me', authenticate, controller.me);

  return router;
}
