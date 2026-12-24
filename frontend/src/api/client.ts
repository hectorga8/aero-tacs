import type { ApiErrorPayload } from '../types/auth';

const API_BASE = '/api/v1';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
}

/**
 * Cliente HTTP ligero basado en fetch sobre rutas relativas /api/v1.
 * Envía cookies del mismo origen y normaliza errores del backend y de red.
 */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const headers: Record<string, string> = { ...options.headers };

  const init: RequestInit = {
    method: options.method ?? 'GET',
    credentials: 'same-origin',
    headers,
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${normalizedPath}`, init);
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'No se pudo conectar con el servidor');
  }

  if (!response.ok) {
    let code = 'UNKNOWN_ERROR';
    let message = 'Ha ocurrido un error inesperado';
    let details: unknown;

    try {
      const data: unknown = await response.json();
      if (typeof data === 'object' && data !== null) {
        const payload = data as ApiErrorPayload;
        if (typeof payload.error?.code === 'string') {
          code = payload.error.code;
        }
        if (typeof payload.error?.message === 'string') {
          message = payload.error.message;
        }
        if (payload.error?.details !== undefined) {
          details = payload.error.details;
        }
      }
    } catch {
      // Si el cuerpo no es JSON válido, conservamos los valores por defecto.
    }

    throw new ApiError(response.status, code, message, details);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
