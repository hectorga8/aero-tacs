export type UserRole = 'PILOT' | 'MECHANIC';

export interface UserRecord {
  id: number;
  serviceNumber: string;
  fullName: string;
  passwordHash: string;
  role: UserRole;
  unit: string | null;
}

/**
 * Contrato de acceso a usuarios desacoplado de Prisma para facilitar tests sin BD.
 */
export interface UserRepository {
  findByServiceNumber(serviceNumber: string): Promise<UserRecord | null>;
  findById(id: number): Promise<UserRecord | null>;
}
