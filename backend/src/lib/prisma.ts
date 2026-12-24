import { PrismaClient } from '@prisma/client';

/**
 * Instancia única compartida de PrismaClient para reutilizar el pool de conexiones.
 */
export const prisma = new PrismaClient();
