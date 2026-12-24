import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { AppError } from '../errors/AppError.js';

interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

function isMalformedJsonError(err: unknown): boolean {
  if (!(err instanceof SyntaxError)) {
    return false;
  }
  const record = err as unknown as Record<string, unknown>;
  return record['type'] === 'entity.parse.failed' || 'body' in record;
}

/**
 * Manejador para rutas inexistentes (404). Debe colocarse después de todas las rutas.
 */
export function notFoundHandler(_req: Request, res: Response): void {
  const body: ErrorResponseBody = {
    error: {
      code: 'NOT_FOUND',
      message: 'Ruta no encontrada',
    },
  };
  res.status(404).json(body);
}

/**
 * Middleware centralizado de errores. Debe registrarse como el ÚLTIMO middleware de Express.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    const body: ErrorResponseBody = {
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    };
    res.status(err.statusCode).json(body);
    return;
  }

  if (err instanceof ZodError) {
    const body: ErrorResponseBody = {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Datos de entrada inválidos',
        details: err.flatten().fieldErrors,
      },
    };
    res.status(400).json(body);
    return;
  }

  if (isMalformedJsonError(err)) {
    const body: ErrorResponseBody = {
      error: {
        code: 'INVALID_JSON',
        message: 'JSON mal formado en el cuerpo de la petición',
      },
    };
    res.status(400).json(body);
    return;
  }

  logger.error({ err }, 'Error interno no controlado');
  const body: ErrorResponseBody = {
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Error interno del servidor',
    },
  };
  res.status(500).json(body);
}
