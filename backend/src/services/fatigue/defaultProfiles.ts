export interface FatigueProfileSeed {
  componentType: string;
  k: number;
  wG: number;
  wTemp: number;
  wBase: number;
  mG: number;
  pTemp: number;
  driverLandings: boolean;
}

/**
 * Coeficientes iniciales de los 7 perfiles de fatiga (CLAUDE.md §5).
 * Compartidos entre prisma/seed.ts y los tests de integración.
 */
export const DEFAULT_FATIGUE_PROFILES: FatigueProfileSeed[] = [
  {
    componentType: 'WING',
    k: 0.3,
    wG: 0.8,
    wTemp: 0.05,
    wBase: 0.15,
    mG: 3.0,
    pTemp: 1.0,
    driverLandings: false,
  },
  {
    componentType: 'CONTROL_SURFACE',
    k: 0.28,
    wG: 0.7,
    wTemp: 0.05,
    wBase: 0.25,
    mG: 2.5,
    pTemp: 1.0,
    driverLandings: false,
  },
  {
    componentType: 'ENGINE',
    k: 0.35,
    wG: 0.15,
    wTemp: 0.7,
    wBase: 0.15,
    mG: 1.5,
    pTemp: 2.5,
    driverLandings: false,
  },
  {
    componentType: 'NOZZLE',
    k: 0.4,
    wG: 0.1,
    wTemp: 0.8,
    wBase: 0.1,
    mG: 1.5,
    pTemp: 3.0,
    driverLandings: false,
  },
  {
    componentType: 'LANDING_GEAR',
    k: 0.6,
    wG: 0.3,
    wTemp: 0.0,
    wBase: 0.7,
    mG: 1.5,
    pTemp: 1.0,
    driverLandings: true,
  },
  {
    componentType: 'FUSELAGE',
    k: 0.2,
    wG: 0.5,
    wTemp: 0.2,
    wBase: 0.3,
    mG: 2.0,
    pTemp: 1.0,
    driverLandings: false,
  },
  {
    componentType: 'AVIONICS',
    k: 0.15,
    wG: 0.1,
    wTemp: 0.3,
    wBase: 0.6,
    mG: 1.0,
    pTemp: 1.5,
    driverLandings: false,
  },
];
