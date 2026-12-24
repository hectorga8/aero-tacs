import { prisma } from '../lib/prisma.js';
import type { UserRecord, UserRepository } from './userRepository.js';

export class PrismaUserRepository implements UserRepository {
  async findByServiceNumber(serviceNumber: string): Promise<UserRecord | null> {
    return prisma.user.findUnique({
      where: { serviceNumber },
      select: {
        id: true,
        serviceNumber: true,
        fullName: true,
        passwordHash: true,
        role: true,
        unit: true,
      },
    });
  }

  async findById(id: number): Promise<UserRecord | null> {
    return prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        serviceNumber: true,
        fullName: true,
        passwordHash: true,
        role: true,
        unit: true,
      },
    });
  }
}
