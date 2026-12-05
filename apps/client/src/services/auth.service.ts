import type { IUserProfile } from '@ipos/shared';
import {
  apiClient,
  refreshAccessToken,
  type IAuthSessionResponse,
} from './api.service';

export interface ILoginPayload {
  email: string;
  password: string;
}

export interface IChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface IHealthResponse {
  status: string;
  timestamp: string;
  services: {
    postgres: string;
    supabaseAuth: string;
  };
}

export const authApi = {
  async login(payload: ILoginPayload): Promise<IAuthSessionResponse> {
    const { data } = await apiClient.post<IAuthSessionResponse>(
      '/auth/login',
      payload
    );
    return data;
  },

  refresh(): Promise<IAuthSessionResponse> {
    return refreshAccessToken();
  },

  async logout(): Promise<{ message: string }> {
    const { data } = await apiClient.post<{ message: string }>(
      '/auth/logout',
      {}
    );
    return data;
  },

  async getMe(): Promise<IUserProfile> {
    const { data } = await apiClient.get<IUserProfile>('/auth/me');
    return data;
  },

  async changePassword(
    payload: IChangePasswordPayload
  ): Promise<IAuthSessionResponse> {
    const { data } = await apiClient.post<IAuthSessionResponse>(
      '/auth/change-password',
      payload
    );
    return data;
  },

  async getHealth(): Promise<IHealthResponse> {
    const { data } = await apiClient.get<IHealthResponse>('/health');
    return data;
  },
};
