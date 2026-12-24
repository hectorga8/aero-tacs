import type { PublicUser } from '../types/auth';
import { apiRequest } from './client';

interface UserResponse {
  user: PublicUser;
}

export async function login(
  serviceNumber: string,
  password: string
): Promise<PublicUser> {
  const data = await apiRequest<UserResponse>('/auth/login', {
    method: 'POST',
    body: {
      service_number: serviceNumber,
      password,
    },
  });
  return data.user;
}

export async function logout(): Promise<void> {
  await apiRequest<void>('/auth/logout', {
    method: 'POST',
  });
}

export async function getCurrentUser(): Promise<PublicUser> {
  const data = await apiRequest<UserResponse>('/auth/me', {
    method: 'GET',
  });
  return data.user;
}
