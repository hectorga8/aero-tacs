import { prisma } from '../lib/prisma.js';
import type {
  AirBaseListItemRecord,
  AirBaseRecord,
  AirBaseRepository,
} from './airBaseRepository.js';

export class PrismaAirBaseRepository implements AirBaseRepository {
  async listAll(): Promise<AirBaseListItemRecord[]> {
    return prisma.airBase.findMany({
      orderBy: { id: 'asc' },
      select: {
        id: true,
        name: true,
        icaoCode: true,
      },
    });
  }

  async findById(id: number): Promise<AirBaseRecord | null> {
    return prisma.airBase.findUnique({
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
