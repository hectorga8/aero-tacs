import type { PrismaClient } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import type {
  AirBaseListItemRecord,
  AirBaseRecord,
  AirBaseRepository,
} from './airBaseRepository.js';

export class PrismaAirBaseRepository implements AirBaseRepository {
  constructor(private readonly db: PrismaClient = prisma) {}

  async listAll(): Promise<AirBaseListItemRecord[]> {
    return this.db.airBase.findMany({
      orderBy: { id: 'asc' },
      select: {
        id: true,
        name: true,
        icaoCode: true,
      },
    });
  }

  async findById(id: number): Promise<AirBaseRecord | null> {
    return this.db.airBase.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        icaoCode: true,
        latitude: true,
        longitude: true,
      },
    });
  }
}
