import { z } from 'zod';
import { logger } from '../config/logger.js';
import { computeWeatherFactor } from './fatigue/fatigueModel.js';

const openWeatherResponseSchema = z
  .object({
    main: z.object({
      temp: z.number().finite(),
    }),
    wind: z.object({
      speed: z.number().finite().optional(),
      gust: z.number().finite().optional(),
    }),
  })
  .refine(
    (data) => data.wind.gust !== undefined || data.wind.speed !== undefined,
    'La respuesta de clima no incluye wind.gust ni wind.speed'
  );

export interface WeatherSnapshot {
  wind_gust_ms: number;
  temperature_c: number;
  fetched_at: string;
  source: 'openweathermap';
}

export interface WeatherResult {
  available: boolean;
  gustMs: number | null;
  tempC: number | null;
  severity: number;
  snapshot: WeatherSnapshot | null;
}

export interface WeatherQuery {
  baseId: number;
  latitude: number;
  longitude: number;
}

export interface WeatherServiceDeps {
  apiKey: string;
  fetchFn?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  cacheTtlMs?: number;
}

export interface WeatherService {
  getWeather(query: WeatherQuery): Promise<WeatherResult>;
}

const DEFAULT_TIMEOUT_MS = 3000;
const DEFAULT_CACHE_TTL_MS = 600_000;
const MAX_ATTEMPTS = 2; // 1 intento inicial + máximo 1 reintento

function unavailableWeather(): WeatherResult {
  return {
    available: false,
    gustMs: null,
    tempC: null,
    severity: computeWeatherFactor(null, null),
    snapshot: null,
  };
}

function toSafeReason(err: unknown): string {
  if (err instanceof Error) {
    return err.name || 'Error';
  }
  return 'UnknownError';
}

export function createWeatherService(deps: WeatherServiceDeps): WeatherService {
  const apiKey = deps.apiKey.trim();
  const fetchFn = deps.fetchFn ?? fetch;
  const now = deps.now ?? Date.now;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const cacheTtlMs = deps.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;

  const cache = new Map<number, { expiresAt: number; value: WeatherResult }>();

  return {
    async getWeather(query: WeatherQuery): Promise<WeatherResult> {
      const currentTime = now();
      const cached = cache.get(query.baseId);
      if (cached && currentTime < cached.expiresAt) {
        return cached.value;
      }

      if (apiKey.length === 0) {
        return unavailableWeather();
      }

      const url = `https://api.openweathermap.org/data/2.5/weather?lat=${encodeURIComponent(
        String(query.latitude)
      )}&lon=${encodeURIComponent(String(query.longitude))}&units=metric&appid=${encodeURIComponent(
        apiKey
      )}`;

      let lastReason = 'UnknownError';

      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
        const controller = new AbortController();
        const timer = setTimeout(() => {
          controller.abort();
        }, timeoutMs);

        try {
          const response = await fetchFn(url, { signal: controller.signal });
          if (!response.ok) {
            lastReason = `HTTP_${response.status}`;
            continue;
          }

          const rawJson: unknown = await response.json();
          const parsed = openWeatherResponseSchema.safeParse(rawJson);
          if (!parsed.success) {
            lastReason = 'INVALID_SCHEMA';
            continue;
          }

          const gustMs = parsed.data.wind.gust ?? parsed.data.wind.speed;
          if (gustMs === undefined) {
            lastReason = 'MISSING_WIND';
            continue;
          }

          const tempC = parsed.data.main.temp;
          const severity = computeWeatherFactor(gustMs, tempC);
          const fetchedAt = new Date(now()).toISOString();

          const result: WeatherResult = {
            available: true,
            gustMs,
            tempC,
            severity,
            snapshot: {
              wind_gust_ms: gustMs,
              temperature_c: tempC,
              fetched_at: fetchedAt,
              source: 'openweathermap',
            },
          };

          cache.set(query.baseId, {
            expiresAt: now() + cacheTtlMs,
            value: result,
          });

          return result;
        } catch (err: unknown) {
          lastReason = toSafeReason(err);
        } finally {
          clearTimeout(timer);
        }
      }

      // Nunca registramos la URL ni la apiKey en logs.
      logger.warn(
        { baseId: query.baseId, reason: lastReason },
        'No se pudo obtener el clima de OpenWeatherMap; se aplica factor por defecto'
      );

      return unavailableWeather();
    },
  };
}
