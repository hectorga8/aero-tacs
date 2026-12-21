import { describe, expect, it } from 'vitest';
import { averageRatePerHour, estimateHoursToThreshold } from './estimates.js';

describe('averageRatePerHour', () => {
  it('devuelve null cuando no hay eventos registrados', () => {
    expect(averageRatePerHour([])).toBeNull();
  });

  it('devuelve null cuando las horas de vuelo suman 0', () => {
    expect(
      averageRatePerHour([
        { delta: 1.5, flightHours: 0 },
        { delta: 0.5, flightHours: 0 },
      ])
    ).toBeNull();
  });

  it('calcula la media ponderada suma(delta) / suma(flightHours)', () => {
    // (4 + 2) / (2 + 1) = 2 % por hora
    const rate = averageRatePerHour([
      { delta: 4, flightHours: 2 },
      { delta: 2, flightHours: 1 },
    ]);
    expect(rate).toBeCloseTo(2, 5);
  });

  it('usa únicamente los últimos 10 eventos (RATE_WINDOW_MISSIONS) e ignora los más antiguos', () => {
    // Los 2 primeros eventos tienen una tasa altísima (100/h) y deben quedar fuera de la ventana
    const olderEvents = [
      { delta: 100, flightHours: 1 },
      { delta: 100, flightHours: 1 },
    ];
    // Los últimos 10 eventos tienen exactamente tasa 2 %/h
    const recentTen = Array.from({ length: 10 }, () => ({
      delta: 3,
      flightHours: 1.5,
    }));

    expect(averageRatePerHour([...olderEvents, ...recentTen])).toBeCloseTo(2, 5);
  });
});

describe('estimateHoursToThreshold', () => {
  it('devuelve null si la tasa es null o <= 0 (cuando la fatiga está por debajo del umbral)', () => {
    expect(estimateHoursToThreshold(40, null)).toBeNull();
    expect(estimateHoursToThreshold(40, 0)).toBeNull();
    expect(estimateHoursToThreshold(40, -1)).toBeNull();
  });

  it('devuelve 0 si la fatiga actual ya alcanzó o superó el umbral de mantenimiento (75 %)', () => {
    expect(estimateHoursToThreshold(75, 2)).toBe(0);
    expect(estimateHoursToThreshold(85, null)).toBe(0);
  });

  it('calcula las horas restantes por extrapolación lineal en un caso normal', () => {
    // (75 - 55) / 2 = 10 horas
    expect(estimateHoursToThreshold(55, 2)).toBeCloseTo(10, 5);
  });
});
