import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tokenStore } from '../lib/token-store';
import {
  apiClient,
  getApiErrorMessage,
  refreshAccessToken,
  refreshClient,
  setOnUnauthorizedSession,
} from './api.service';

function createAxiosError(
  status: number,
  config: InternalAxiosRequestConfig,
  data: unknown = { message: 'Unauthorized' }
): AxiosError {
  return new AxiosError(
    `Request failed with status code ${status}`,
    status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST',
    config,
    undefined,
    {
      status,
      statusText: status === 401 ? 'Unauthorized' : 'Error',
      headers: new AxiosHeaders(),
      config,
      data,
    }
  );
}

describe('apiClient & tokenStore', () => {
  const originalApiAdapter = apiClient.defaults.adapter;
  const originalRefreshAdapter = refreshClient.defaults.adapter;

  beforeEach(() => {
    tokenStore.clear();
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    setOnUnauthorizedSession(null);
    apiClient.defaults.adapter = originalApiAdapter;
    refreshClient.defaults.adapter = originalRefreshAdapter;
    tokenStore.clear();
  });

  it('attaches Authorization Bearer header from tokenStore and never writes to localStorage or sessionStorage', async () => {
    const localSetSpy = vi.spyOn(localStorage, 'setItem');
    const sessionSetSpy = vi.spyOn(sessionStorage, 'setItem');

    tokenStore.setAccessToken('initial-access-token');

    let capturedAuthHeader: string | undefined;
    apiClient.defaults.adapter = async (config) => {
      capturedAuthHeader =
        (config.headers?.get?.('Authorization') as string | undefined) ??
        (config.headers?.Authorization as string | undefined);

      return {
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    const response = await apiClient.get('/users');

    expect(response.data).toEqual({ ok: true });
    expect(capturedAuthHeader).toBe('Bearer initial-access-token');
    expect(localSetSpy).not.toHaveBeenCalled();
    expect(sessionSetSpy).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('omits Authorization header when tokenStore has no access token', async () => {
    let capturedAuthHeader: unknown = 'unexpected';
    apiClient.defaults.adapter = async (config) => {
      capturedAuthHeader =
        config.headers?.get?.('Authorization') ?? config.headers?.Authorization;
      return {
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    await apiClient.get('/health');

    expect(capturedAuthHeader).toBeUndefined();
  });

  it('uses single-flight refresh on concurrent 401s, updates tokenStore, and replays both requests with the new token', async () => {
    tokenStore.setAccessToken('expired-token');

    const seenHeadersByUrl: Record<string, string[]> = {
      '/users': [],
      '/roles': [],
    };
    let refreshCallCount = 0;

    refreshClient.defaults.adapter = async (config) => {
      refreshCallCount += 1;
      expect(config.url).toBe('/auth/refresh');
      expect(config.withCredentials).toBe(true);

      await new Promise((resolve) => setTimeout(resolve, 15));

      return {
        data: {
          accessToken: 'fresh-access-token',
          user: { id: 'u1' },
        },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    apiClient.defaults.adapter = async (config) => {
      const url = config.url ?? '';
      const authHeader = String(
        config.headers?.get?.('Authorization') ??
          config.headers?.Authorization ??
          ''
      );
      seenHeadersByUrl[url] = [...(seenHeadersByUrl[url] ?? []), authHeader];

      if (authHeader === 'Bearer expired-token') {
        throw createAxiosError(401, config);
      }

      return {
        data: { path: url, tokenUsed: authHeader },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    const [usersRes, rolesRes] = await Promise.all([
      apiClient.get('/users'),
      apiClient.get('/roles'),
    ]);

    expect(refreshCallCount).toBe(1);
    expect(tokenStore.getAccessToken()).toBe('fresh-access-token');
    expect(seenHeadersByUrl['/users']).toEqual([
      'Bearer expired-token',
      'Bearer fresh-access-token',
    ]);
    expect(seenHeadersByUrl['/roles']).toEqual([
      'Bearer expired-token',
      'Bearer fresh-access-token',
    ]);
    expect(usersRes.data).toEqual({
      path: '/users',
      tokenUsed: 'Bearer fresh-access-token',
    });
    expect(rolesRes.data).toEqual({
      path: '/roles',
      tokenUsed: 'Bearer fresh-access-token',
    });
  });

  it('clears tokenStore, invokes onUnauthorizedSession once, and does not loop when /auth/refresh fails', async () => {
    tokenStore.setAccessToken('expired-token');
    const onUnauthorized = vi.fn();
    setOnUnauthorizedSession(onUnauthorized);
    let refreshCallCount = 0;

    refreshClient.defaults.adapter = async (config) => {
      refreshCallCount += 1;
      throw createAxiosError(401, config, { message: 'Refresh token expired' });
    };

    apiClient.defaults.adapter = async (config) => {
      throw createAxiosError(401, config);
    };

    const results = await Promise.allSettled([
      apiClient.get('/users'),
      apiClient.get('/audit-logs'),
    ]);

    expect(refreshCallCount).toBe(1);
    expect(tokenStore.getAccessToken()).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(results[0].status).toBe('rejected');
    expect(results[1].status).toBe('rejected');
  });

  it('does not invoke onUnauthorizedSession when standalone refreshAccessToken fails on boot', async () => {
    tokenStore.setAccessToken('stale-token');
    const onUnauthorized = vi.fn();
    setOnUnauthorizedSession(onUnauthorized);

    refreshClient.defaults.adapter = async (config) => {
      throw createAxiosError(401, config, { message: 'No refresh cookie' });
    };

    await expect(refreshAccessToken()).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(tokenStore.getAccessToken()).toBeNull();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('skips refresh and clears tokenStore without invoking onUnauthorizedSession when /auth/login or /auth/refresh returns 401', async () => {
    tokenStore.setAccessToken('stale-token');
    const onUnauthorized = vi.fn();
    setOnUnauthorizedSession(onUnauthorized);
    let refreshCallCount = 0;

    refreshClient.defaults.adapter = async (config) => {
      refreshCallCount += 1;
      return {
        data: { accessToken: 'should-not-happen' },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    apiClient.defaults.adapter = async (config) => {
      throw createAxiosError(401, config, {
        message: 'Email hoặc mật khẩu không đúng',
      });
    };

    await expect(
      apiClient.post('/auth/login', { email: 'a@b.com', password: 'wrong' })
    ).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(refreshCallCount).toBe(0);
    expect(tokenStore.getAccessToken()).toBeNull();
    expect(onUnauthorized).not.toHaveBeenCalled();

    tokenStore.setAccessToken('stale-token-2');
    await expect(apiClient.post('/auth/refresh')).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(refreshCallCount).toBe(0);
    expect(tokenStore.getAccessToken()).toBeNull();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('skips refresh, preserves tokenStore, and does not invoke onUnauthorizedSession when /auth/change-password returns 401 for wrong current password', async () => {
    tokenStore.setAccessToken('valid-access-token');
    const onUnauthorized = vi.fn();
    setOnUnauthorizedSession(onUnauthorized);
    let refreshCallCount = 0;

    refreshClient.defaults.adapter = async (config) => {
      refreshCallCount += 1;
      return {
        data: { accessToken: 'should-not-happen' },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    apiClient.defaults.adapter = async (config) => {
      throw createAxiosError(401, config, {
        message: 'Mật khẩu hiện tại không đúng',
      });
    };

    await expect(
      apiClient.post('/auth/change-password', {
        currentPassword: 'wrong-password',
        newPassword: 'NewStrongPassword123!',
      })
    ).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(refreshCallCount).toBe(0);
    expect(tokenStore.getAccessToken()).toBe('valid-access-token');
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('clears tokenStore and invokes onUnauthorizedSession once without looping when a replayed request still returns 401 after refresh succeeds', async () => {
    tokenStore.setAccessToken('expired-token');
    const onUnauthorized = vi.fn();
    setOnUnauthorizedSession(onUnauthorized);
    let refreshCallCount = 0;
    let requestCallCount = 0;

    refreshClient.defaults.adapter = async (config) => {
      refreshCallCount += 1;
      return {
        data: {
          accessToken: 'fresh-access-token',
          user: { id: 'u1' },
        },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    apiClient.defaults.adapter = async (config) => {
      requestCallCount += 1;
      throw createAxiosError(401, config);
    };

    await expect(apiClient.get('/users')).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(refreshCallCount).toBe(1);
    expect(requestCallCount).toBe(2);
    expect(tokenStore.getAccessToken()).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('extracts NestJS error messages cleanly via getApiErrorMessage', () => {
    const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
    const singleErr = createAxiosError(400, config, {
      message: 'Mật khẩu hiện tại không đúng',
    });
    const arrayErr = createAxiosError(400, config, {
      message: ['Email không hợp lệ', 'Mật khẩu tối thiểu 8 ký tự'],
    });

    expect(getApiErrorMessage(singleErr)).toBe('Mật khẩu hiện tại không đúng');
    expect(getApiErrorMessage(arrayErr)).toBe(
      'Email không hợp lệ, Mật khẩu tối thiểu 8 ký tự'
    );
    expect(getApiErrorMessage(new Error('Network down'))).toBe('Network down');
    expect(getApiErrorMessage(null, 'Fallback error')).toBe('Fallback error');
  });
});
