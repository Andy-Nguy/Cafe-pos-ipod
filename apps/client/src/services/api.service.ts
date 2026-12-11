import axios, {
  AxiosHeaders,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { IUserProfile } from '@ipos/shared';
import { tokenStore } from '../lib/token-store';

export interface IAuthSessionResponse {
  accessToken: string;
  user: IUserProfile;
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const AUTH_BYPASS_CLEAR_URLS = ['/auth/login', '/auth/refresh'];
const AUTH_BYPASS_PRESERVE_URLS = ['/auth/change-password'];

export const apiClient = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
});

/**
 * Dedicated client without 401 interceptors so token refresh never recurses.
 */
export const refreshClient = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
});

let refreshPromise: Promise<IAuthSessionResponse> | null = null;
let refreshFailureNotified = false;
let onUnauthorizedSessionHandler: (() => void) | null = null;

/**
 * Registers a callback invoked when apiClient invalidates an active session after an unrecoverable 401.
 */
export function setOnUnauthorizedSession(
  handler: (() => void) | null
): void {
  onUnauthorizedSessionHandler = handler;
}

function setAuthorizationHeader(
  config: InternalAxiosRequestConfig,
  token: string
): void {
  if (typeof config.headers?.set === 'function') {
    config.headers.set('Authorization', `Bearer ${token}`);
    return;
  }
  config.headers = AxiosHeaders.from(config.headers);
  config.headers.set('Authorization', `Bearer ${token}`);
}

function matchesUrlPrefix(url: string | undefined, paths: string[]): boolean {
  if (!url) {
    return false;
  }
  return paths.some((path) => url.includes(path));
}

/**
 * Single-flight refresh call shared across concurrent 401 responses and boot hydration.
 */
export function refreshAccessToken(): Promise<IAuthSessionResponse> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshFailureNotified = false;
  refreshPromise = refreshClient
    .post<IAuthSessionResponse>('/auth/refresh', {})
    .then(({ data }) => {
      if (!data?.accessToken) {
        throw new Error('Refresh response missing accessToken');
      }
      tokenStore.setAccessToken(data.accessToken);
      return data;
    })
    .catch((error: unknown) => {
      tokenStore.clear();
      throw error;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

apiClient.interceptors.request.use((config) => {
  const token = tokenStore.getAccessToken();
  if (token) {
    setAuthorizationHeader(config, token);
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || !error.config) {
      return Promise.reject(error);
    }

    const originalRequest = error.config as RetryableRequestConfig;
    const status = error.response?.status;

    if (status !== 401) {
      return Promise.reject(error);
    }

    if (matchesUrlPrefix(originalRequest.url, AUTH_BYPASS_PRESERVE_URLS)) {
      return Promise.reject(error);
    }

    if (matchesUrlPrefix(originalRequest.url, AUTH_BYPASS_CLEAR_URLS)) {
      tokenStore.clear();
      return Promise.reject(error);
    }

    if (originalRequest._retry) {
      tokenStore.clear();
      onUnauthorizedSessionHandler?.();
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      const { accessToken } = await refreshAccessToken();
      setAuthorizationHeader(originalRequest, accessToken);
      return apiClient(originalRequest);
    } catch (refreshError) {
      tokenStore.clear();
      if (!refreshFailureNotified) {
        refreshFailureNotified = true;
        onUnauthorizedSessionHandler?.();
      }
      return Promise.reject(refreshError);
    }
  }
);

/**
 * Extracts a human-readable error message from NestJS or Axios error responses.
 */
export function getApiErrorMessage(
  error: unknown,
  fallback = 'Đã xảy ra lỗi, vui lòng thử lại'
): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: string | string[]; error?: string }
      | undefined;

    if (Array.isArray(data?.message) && data.message.length > 0) {
      return data.message.join(', ');
    }
    if (typeof data?.message === 'string' && data.message.trim().length > 0) {
      return data.message;
    }
    if (typeof data?.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
    if (error.message && error.message.trim().length > 0) {
      return error.message;
    }
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  return fallback;
}
