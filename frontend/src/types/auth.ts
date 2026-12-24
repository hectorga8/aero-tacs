export type UserRole = 'PILOT' | 'MECHANIC';

export interface PublicUser {
  id: number;
  service_number: string;
  full_name: string;
  role: UserRole;
  unit: string | null;
}

export interface ApiErrorPayload {
  error?: {
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };
}
