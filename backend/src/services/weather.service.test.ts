import { describe, expect, it, vi } from 'vitest';
import { logger } from '../config/logger.js';
import { createWeatherService } from './weather.service.js';

describe('WeatherService (OpenWeatherMap)', () => {
  it('reutiliza la caché en memoria dentro del TTL sin repetir peticiones fetch', async () => {
    let currentNow = 1_000_000;
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          main: { temp: 35 },
          wind: { gust: 20, speed: 12 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const service = createWeatherService({
      apiKey: 'fake-key',
      fetchFn: fetchMock,
      now: () => currentNow,
      cacheTtlMs: 600_000,
    });

    const first = await service.getWeather({ baseId: 1, latitude: 40.4, longitude: -3.5 });
    currentNow += 120_000; // 2 minutos después, dentro de los 10 minutos
    const second = await service.getWeather({ baseId: 1, latitude: 40.4, longitude: -3.5 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first).toEqual(second);
    expect(first.available).toBe(true);
    expect(first.gustMs).toBe(20);
    expect(first.tempC).toBe(35);
    // factor = 1 + 0.02*(20-10) + 0.01*(|35-15|-15) = 1.25
    expect(first.severity).toBeCloseTo(1.25, 5);
    expect(first.snapshot?.source).toBe('openweathermap');
  });

  it('usa wind.speed si OpenWeatherMap no incluye wind.gust', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          main: { temp: 20 },
          wind: { speed: 15 },
        }),
        { status: 200 }
      )
    );

    const service = createWeatherService({
      apiKey: 'fake-key',
      fetchFn: fetchMock,
    });

    const result = await service.getWeather({ baseId: 2, latitude: 37.4, longitude: -5.8 });
    expect(result.available).toBe(true);
    expect(result.gustMs).toBe(15);
    expect(result.tempC).toBe(20);
  });

  it('devuelve no disponible si la petición excede el timeout (AbortController)', async () => {
    const fetchMock = vi.fn<typeof fetch>((_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortError = new Error('The operation was aborted');
          abortError.name = 'AbortError';
          reject(abortError);
        });
      });
    });

    const service = createWeatherService({
      apiKey: 'fake-key',
      fetchFn: fetchMock,
      timeoutMs: 15,
    });

    const result = await service.getWeather({ baseId: 3, latitude: 39.4, longitude: -0.4 });
    // 1 intento + 1 reintento = 2 llamadas
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      available: false,
      gustMs: null,
      tempC: null,
      severity: 1.0,
      snapshot: null,
    });
  });

  it('devuelve no disponible cuando la respuesta JSON tiene forma inválida', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => {
      return new Response(JSON.stringify({ main: { temp: 'no-es-numero' } }), {
        status: 200,
      });
    });

    const service = createWeatherService({
      apiKey: 'fake-key',
      fetchFn: fetchMock,
    });

    const result = await service.getWeather({ baseId: 4, latitude: 42.8, longitude: -8.4 });
    expect(result.available).toBe(false);
    expect(result.gustMs).toBeNull();
    expect(result.tempC).toBeNull();
    expect(result.severity).toBe(1.0);
  });

  it('no llama a fetch cuando apiKey está vacía', async () => {
    const fetchMock = vi.fn<typeof fetch>();

    const service = createWeatherService({
      apiKey: '',
      fetchFn: fetchMock,
    });

    const result = await service.getWeather({ baseId: 1, latitude: 40.4, longitude: -3.5 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.available).toBe(false);
    expect(result.severity).toBe(1.0);
  });

  it('nunca filtra la apiKey en logs ni en el resultado ante un fallo', async () => {
    const secretKey = 'super-secret-owm-key-999';
    const warnSpy = vi.spyOn(logger, 'warn');

    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(
      new Error(`Request failed for https://api.openweathermap.org/data/2.5/weather?appid=${secretKey}`)
    );

    const service = createWeatherService({
      apiKey: secretKey,
      fetchFn: fetchMock,
    });

    const result = await service.getWeather({ baseId: 5, latitude: 40.0, longitude: -3.0 });

    expect(result.available).toBe(false);
    expect(JSON.stringify(result)).not.toContain(secretKey);
    expect(warnSpy).toHaveBeenCalled();
    for (const call of warnSpy.mock.calls) {
      expect(JSON.stringify(call)).not.toContain(secretKey);
    }

    warnSpy.mockRestore();
  });
});
