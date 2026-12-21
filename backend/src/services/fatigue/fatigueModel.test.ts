import { describe, expect, it } from 'vitest';
import {
  applyDelta,
  computeAircraftStatus,
  computeDelta,
  computeStress,
  computeWeatherFactor,
  type FatigueProfile,
} from './fatigueModel.js';

const wingProfile: FatigueProfile = {
  k: 0.3,
  wG: 0.8,
  wTemp: 0.05,
  wBase: 0.15,
  mG: 3,
  pTemp: 1,
  driverLandings: false,
};

const landingGearProfile: FatigueProfile = {
  k: 0.6,
  wG: 0.3,
  wTemp: 0,
  wBase: 0.7,
  mG: 1.5,
  pTemp: 1,
  driverLandings: true,
};

describe('computeWeatherFactor', () => {
  it('calcula correctamente el factor con rachas de 20 m/s y temperatura de 35 °C', () => {
    // 1 + 0.02*(20-10) + 0.01*(|35-15|-15) = 1 + 0.20 + 0.05 = 1.25
    expect(computeWeatherFactor(20, 35)).toBeCloseTo(1.25, 5);
  });

  it('devuelve 1.0 cuando no hay datos meteorológicos (ambos null)', () => {
    expect(computeWeatherFactor(null, null)).toBe(1.0);
  });

  it('aplica 0 de penalización solo al dato ausente cuando uno de los dos es null', () => {
    // Solo viento 20 m/s -> 1 + 0.20 = 1.20; solo temp 35 °C -> 1 + 0.05 = 1.05
    expect(computeWeatherFactor(20, null)).toBeCloseTo(1.2, 5);
    expect(computeWeatherFactor(null, 35)).toBeCloseTo(1.05, 5);
  });

  it('limita el factor máximo a 1.5 en condiciones extremas', () => {
    // 1 + 0.02*(40-10) + 0.01*(|45-15|-15) = 1 + 0.60 + 0.15 = 1.75 -> tope 1.5
    expect(computeWeatherFactor(40, 45)).toBe(1.5);
  });
});

describe('computeStress y computeDelta', () => {
  it('calcula el delta esperado para el ala (WING) en misión exigente', () => {
    // stress = 0.8*(8/5)^3 + 0.05*(800/600)^1 + 0.15 ≈ 3.493467
    // delta = 0.30 * 1.5 * 3.493467 * 1.0 ≈ 1.57206
    const delta = computeDelta(wingProfile, {
      maxG: 8,
      maxEngineTemp: 800,
      flightHours: 1.5,
      landings: 1,
      weatherFactor: 1.0,
    });
    expect(delta).toBeCloseTo(1.572, 3);
  });

  it('calcula el delta del tren de aterrizaje según aterrizajes e ignorando las horas', () => {
    // Con G=G_ref (5) y temp=T_ref (600), stress = 0.30*1 + 0 + 0.70 = 1.0
    // delta (clima 1.0) = 0.60 * 3 * 1.0 * 1.0 = 1.8
    const deltaBase = computeDelta(landingGearProfile, {
      maxG: 5,
      maxEngineTemp: 600,
      flightHours: 4.5,
      landings: 3,
      weatherFactor: 1.0,
    });
    expect(deltaBase).toBeCloseTo(1.8, 5);

    // Las horas distintas no cambian el resultado cuando driverLandings es true
    const deltaShortFlight = computeDelta(landingGearProfile, {
      maxG: 5,
      maxEngineTemp: 600,
      flightHours: 0.2,
      landings: 3,
      weatherFactor: 1.0,
    });
    expect(deltaShortFlight).toBeCloseTo(1.8, 5);

    // Con clima máximo (1.5): 1.8 * 1.5 = 2.7
    const deltaBadWeather = computeDelta(landingGearProfile, {
      maxG: 5,
      maxEngineTemp: 600,
      flightHours: 4.5,
      landings: 3,
      weatherFactor: 1.5,
    });
    expect(deltaBadWeather).toBeCloseTo(2.7, 5);
  });

  it('trata la G negativa igual que su valor absoluto para evitar potencias inválidas', () => {
    expect(computeStress(landingGearProfile, -5, 600)).toBeCloseTo(
      computeStress(landingGearProfile, 5, 600),
      10
    );

    const deltaPositive = computeDelta(wingProfile, {
      maxG: 8,
      maxEngineTemp: 800,
      flightHours: 1.5,
      landings: 1,
      weatherFactor: 1.0,
    });
    const deltaNegative = computeDelta(wingProfile, {
      maxG: -8,
      maxEngineTemp: 800,
      flightHours: 1.5,
      landings: 1,
      weatherFactor: 1.0,
    });
    expect(deltaNegative).toBeCloseTo(deltaPositive, 10);
  });

  it('devuelve delta 0 si flightHours es 0 y el componente depende de horas', () => {
    const delta = computeDelta(wingProfile, {
      maxG: 8,
      maxEngineTemp: 800,
      flightHours: 0,
      landings: 2,
      weatherFactor: 1.2,
    });
    expect(delta).toBe(0);
  });
});

describe('applyDelta', () => {
  it('redondea el resultado a 2 decimales', () => {
    expect(applyDelta(10, 1.57206)).toBe(11.57);
    expect(applyDelta(10, 1.576)).toBe(11.58);
  });

  it('nunca supera el límite máximo del 100 %', () => {
    expect(applyDelta(98.5, 5.2)).toBe(100);
    expect(applyDelta(100, 1.5)).toBe(100);
  });
});

describe('computeAircraftStatus', () => {
  it('evalúa correctamente los valores frontera de OPERATIONAL, MAINTENANCE y GROUNDED', () => {
    expect(computeAircraftStatus([74.99])).toBe('OPERATIONAL');
    expect(computeAircraftStatus([75])).toBe('MAINTENANCE');
    expect(computeAircraftStatus([89.99])).toBe('MAINTENANCE');
    expect(computeAircraftStatus([90])).toBe('GROUNDED');
  });

  it('devuelve OPERATIONAL cuando la lista de porcentajes está vacía', () => {
    expect(computeAircraftStatus([])).toBe('OPERATIONAL');
  });

  it('prioriza el estado más grave cuando hay varios componentes', () => {
    expect(computeAircraftStatus([10, 76, 90])).toBe('GROUNDED');
    expect(computeAircraftStatus([10, 75, 40])).toBe('MAINTENANCE');
  });
});
