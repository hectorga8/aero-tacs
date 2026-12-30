import { AircraftStatus, PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcrypt';
import { DEFAULT_FATIGUE_PROFILES } from '../src/services/fatigue/defaultProfiles.js';

const prisma = new PrismaClient();

const BCRYPT_SALT_ROUNDS = 10;

const AIR_BASES = [
  {
    name: 'Base Aérea Sector Norte',
    icaoCode: 'XSN1',
    // Coordenadas reales del Aeropuerto Adolfo Suárez Madrid-Barajas (aeródromo civil público)
    latitude: 40.4719,
    longitude: -3.5626,
  },
  {
    name: 'Base Aérea Sector Sur',
    icaoCode: 'XSS2',
    // Coordenadas reales del Aeropuerto de Sevilla (aeródromo civil público)
    latitude: 37.418,
    longitude: -5.8931,
  },
  {
    name: 'Base Aérea Sector Este',
    icaoCode: 'XSE3',
    // Coordenadas reales del Aeropuerto de Valencia (aeródromo civil público)
    latitude: 39.4893,
    longitude: -0.4816,
  },
  {
    name: 'Base Aérea Sector Oeste',
    icaoCode: 'XSO4',
    // Coordenadas reales del Aeropuerto de Santiago-Rosalía de Castro (aeródromo civil público)
    latitude: 42.8963,
    longitude: -8.4151,
  },
];

interface ComponentSeed {
  meshNodeName: string;
  componentName: string;
  profileType: string;
}

const FLT_001_COMPONENTS: ComponentSeed[] = [
  { meshNodeName: 'fuselage', componentName: 'Fuselaje', profileType: 'FUSELAGE' },
  { meshNodeName: 'left_wing', componentName: 'Ala izquierda', profileType: 'WING' },
  { meshNodeName: 'right_wing', componentName: 'Ala derecha', profileType: 'WING' },
  { meshNodeName: 'engines', componentName: 'Motores', profileType: 'ENGINE' },
  { meshNodeName: 'landing_gear', componentName: 'Tren de aterrizaje', profileType: 'LANDING_GEAR' },
  { meshNodeName: 'avionics_nose', componentName: 'Aviónica / morro', profileType: 'AVIONICS' },
  { meshNodeName: 'tail_surfaces', componentName: 'Superficies de cola', profileType: 'CONTROL_SURFACE' },
];

function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim().length === 0) {
    throw new Error(
      `Falta la variable de entorno obligatoria "${name}". Rellénala en el archivo .env de la raíz antes de ejecutar el seed.`
    );
  }
  return value;
}

async function main(): Promise<void> {
  const pilotPassword = getRequiredEnv('SEED_PILOT_PASSWORD');
  const mechanicPassword = getRequiredEnv('SEED_MECHANIC_PASSWORD');

  // 1. Perfiles de fatiga (7 tipos según CLAUDE.md §5)
  const profileIdByType = new Map<string, number>();
  for (const profile of DEFAULT_FATIGUE_PROFILES) {
    const saved = await prisma.fatigueProfile.upsert({
      where: { componentType: profile.componentType },
      update: {
        k: profile.k,
        wG: profile.wG,
        wTemp: profile.wTemp,
        wBase: profile.wBase,
        mG: profile.mG,
        pTemp: profile.pTemp,
        driverLandings: profile.driverLandings,
      },
      create: profile,
    });
    profileIdByType.set(saved.componentType, saved.id);
  }

  // 2. Bases aéreas ficticias (4 bases con coordenadas civiles públicas)
  let primaryBaseId: number | null = null;
  for (const base of AIR_BASES) {
    const saved = await prisma.airBase.upsert({
      where: { icaoCode: base.icaoCode },
      update: {
        name: base.name,
        latitude: base.latitude,
        longitude: base.longitude,
      },
      create: base,
    });
    if (primaryBaseId === null) {
      primaryBaseId = saved.id;
    }
  }

  if (primaryBaseId === null) {
    throw new Error('No se pudo crear ninguna base aérea en el seed.');
  }

  // 3. Usuarios iniciales (1 piloto y 1 mecánico con contraseñas desde .env)
  const pilotHash = await bcrypt.hash(pilotPassword, BCRYPT_SALT_ROUNDS);
  const mechanicHash = await bcrypt.hash(mechanicPassword, BCRYPT_SALT_ROUNDS);

  await prisma.user.upsert({
    where: { serviceNumber: 'PLT-001' },
    update: {
      fullName: 'Piloto Demo 01',
      passwordHash: pilotHash,
      role: Role.PILOT,
      unit: '1.er Escuadrón',
    },
    create: {
      serviceNumber: 'PLT-001',
      fullName: 'Piloto Demo 01',
      passwordHash: pilotHash,
      role: Role.PILOT,
      unit: '1.er Escuadrón',
    },
  });

  await prisma.user.upsert({
    where: { serviceNumber: 'MCH-001' },
    update: {
      fullName: 'Mecánico Demo 01',
      passwordHash: mechanicHash,
      role: Role.MECHANIC,
      unit: null,
    },
    create: {
      serviceNumber: 'MCH-001',
      fullName: 'Mecánico Demo 01',
      passwordHash: mechanicHash,
      role: Role.MECHANIC,
      unit: null,
    },
  });

  // 4. Aeronave inicial (solo FLT-001 por ahora)
  // TODO: Añadir las otras 3 aeronaves (FLT-002, FLT-003, FLT-004) cuando estén preparados sus modelos .glb.
  const aircraft = await prisma.aircraft.upsert({
    where: { tailNumber: 'FLT-001' },
    update: {
      modelName: 'F-22 Raptor',
      unit: '1.er Escuadrón',
      homeBaseId: primaryBaseId,
      modelFile: 'F22_01.glb',
    },
    create: {
      tailNumber: 'FLT-001',
      modelName: 'F-22 Raptor',
      unit: '1.er Escuadrón',
      homeBaseId: primaryBaseId,
      modelFile: 'F22_01.glb',
      status: AircraftStatus.OPERATIONAL,
    },
  });

  // 5. Componentes de FLT-001 (contrato de docs/mesh-contract.md)
  for (const comp of FLT_001_COMPONENTS) {
    const profileId = profileIdByType.get(comp.profileType);
    if (profileId === undefined) {
      throw new Error(`No existe perfil de fatiga para el tipo "${comp.profileType}".`);
    }

    await prisma.aircraftComponent.upsert({
      where: {
        aircraftId_meshNodeName: {
          aircraftId: aircraft.id,
          meshNodeName: comp.meshNodeName,
        },
      },
      update: {
        componentName: comp.componentName,
        profileId,
      },
      create: {
        aircraftId: aircraft.id,
        profileId,
        meshNodeName: comp.meshNodeName,
        componentName: comp.componentName,
        fatiguePercentage: 0,
      },
    });
  }

  console.log('Seed completado: 7 perfiles, 4 bases, 2 usuarios, 1 aeronave y 7 componentes.');
}

main()
  .catch((error: unknown) => {
    console.error('Error ejecutando el seed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
