import bcrypt from 'bcrypt';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import { AppError } from '../errors/AppError.js';
import type {
  UserRecord,
  UserRepository,
  UserRole,
} from '../repositories/userRepository.js';

/**
 * Hash bcrypt precalculado (coste 10) usado cuando el usuario no existe,
 * para igualar el tiempo de respuesta y evitar enumeración de usuarios.
 */
const DUMMY_PASSWORD_HASH =
  '$2b$10$QsKAty5PIurRxmdhMnf/huWUDQpO6tuelWJ7IxEvTgliwjuwSvD3i';

const tokenPayloadSchema = z.object({
  sub: z.string().regex(/^\d+$/, 'Identificador de usuario inválido'),
  role: z.enum(['PILOT', 'MECHANIC']),
  unit: z.string().nullable(),
});

export interface AuthenticatedUser {
  id: number;
  role: UserRole;
  unit: string | null;
}

export interface PublicUser {
  id: number;
  service_number: string;
  full_name: string;
  role: UserRole;
  unit: string | null;
}

export interface AuthService {
  login(serviceNumber: string, password: string): Promise<UserRecord>;
  signToken(user: UserRecord): string;
  verifyToken(token: string): AuthenticatedUser;
  toPublicUser(user: UserRecord): PublicUser;
  getUserById(id: number): Promise<UserRecord | null>;
}

export interface AuthServiceDeps {
  userRepository: UserRepository;
  jwtSecret: string;
  jwtExpiresIn: string;
}

export function createAuthService(deps: AuthServiceDeps): AuthService {
  const { userRepository, jwtSecret, jwtExpiresIn } = deps;

  return {
    async login(serviceNumber: string, password: string): Promise<UserRecord> {
      const user = await userRepository.findByServiceNumber(serviceNumber);
      const hashToCompare = user ? user.passwordHash : DUMMY_PASSWORD_HASH;
      const passwordMatches = await bcrypt.compare(password, hashToCompare);

      if (!user || !passwordMatches) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Credenciales incorrectas');
      }

      return user;
    },

    signToken(user: UserRecord): string {
      const payload = {
        sub: String(user.id),
        role: user.role,
        unit: user.unit,
      };
      const options: SignOptions = {
        algorithm: 'HS256',
        expiresIn: jwtExpiresIn as SignOptions['expiresIn'],
      };
      return jwt.sign(payload, jwtSecret, options);
    },

    verifyToken(token: string): AuthenticatedUser {
      try {
        const decoded: unknown = jwt.verify(token, jwtSecret, {
          algorithms: ['HS256'],
        });
        const parsed = tokenPayloadSchema.safeParse(decoded);
        if (!parsed.success) {
          throw new AppError(401, 'INVALID_TOKEN', 'Token de autenticación inválido');
        }

        const userId = Number.parseInt(parsed.data.sub, 10);
        if (!Number.isSafeInteger(userId) || userId <= 0) {
          throw new AppError(401, 'INVALID_TOKEN', 'Token de autenticación inválido');
        }

        return {
          id: userId,
          role: parsed.data.role,
          unit: parsed.data.unit,
        };
      } catch (err: unknown) {
        if (err instanceof AppError) {
          throw err;
        }
        throw new AppError(
          401,
          'INVALID_TOKEN',
          'Token de autenticación inválido o caducado'
        );
      }
    },

    toPublicUser(user: UserRecord): PublicUser {
      return {
        id: user.id,
        service_number: user.serviceNumber,
        full_name: user.fullName,
        role: user.role,
        unit: user.unit,
      };
    },

    async getUserById(id: number): Promise<UserRecord | null> {
      return userRepository.findById(id);
    },
  };
}
