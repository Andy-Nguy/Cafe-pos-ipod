import { StrictMode, type ReactNode } from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AccountStatusEnum,
  PermissionCodeEnum,
  RoleCodeEnum,
  type IUserProfile,
} from '@ipos/shared';
import { tokenStore } from '../../lib/token-store';
import {
  apiClient,
  refreshClient,
  setOnUnauthorizedSession,
} from '../../services/api.service';
import { authApi } from '../../services/auth.service';
import { AuthProvider, useAuth } from '../../contexts/AuthContext';
import { ProtectedRoute } from './ProtectedRoute';
import { PermissionProtectedRoute } from './PermissionProtectedRoute';
import { PermissionGuard } from './PermissionGuard';
import { HandleRedirect } from './HandleRedirect';

function makeUser(overrides: Partial<IUserProfile> = {}): IUserProfile {
  return {
    id: 'user-1',
    email: 'staff@cafepos.vn',
    fullName: 'Nhân viên Cafe',
    phone: null,
    accountStatus: AccountStatusEnum.ACTIVE,
    mustChangePassword: false,
    roles: [
      {
        id: 1,
        code: RoleCodeEnum.CASHIER,
        displayName: 'Thu ngân',
        isSystem: true,
      },
    ],
    permissions: [],
    ...overrides,
  };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function AuthConsumerProbe() {
  const {
    user,
    isAuthenticated,
    isLoading,
    hasPermission,
    login,
    logout,
    refreshProfile,
    setSession,
  } = useAuth();

  return (
    <div>
      <div data-testid="loading">{String(isLoading)}</div>
      <div data-testid="authenticated">{String(isAuthenticated)}</div>
      <div data-testid="user-email">{user?.email ?? 'none'}</div>
      <div data-testid="user-name">{user?.fullName ?? 'none'}</div>
      <div data-testid="can-view-users">
        {String(hasPermission([PermissionCodeEnum.VIEW_USER_LIST]))}
      </div>
      <button
        type="button"
        onClick={() => {
          void login('owner@cafepos.vn', 'Secret123!');
        }}
      >
        login
      </button>
      <button
        type="button"
        onClick={() => {
          void logout().catch(() => undefined);
        }}
      >
        logout
      </button>
      <button
        type="button"
        onClick={() => {
          void refreshProfile();
        }}
      >
        refresh-profile
      </button>
      <button
        type="button"
        onClick={() => {
          setSession(
            'manual-token',
            makeUser({ email: 'updated@cafepos.vn', fullName: 'Updated Name' })
          );
        }}
      >
        set-session
      </button>
    </div>
  );
}

function LoginLocationSpy() {
  const location = useLocation();
  const state = location.state as { from?: { pathname?: string; search?: string } } | null;
  return (
    <div>
      <div data-testid="login-page">Login Page</div>
      <div data-testid="from-pathname">{state?.from?.pathname ?? 'none'}</div>
      <div data-testid="from-search">{state?.from?.search ?? 'none'}</div>
    </div>
  );
}

function renderWithAuthRouter(
  ui: ReactNode,
  initialEntries: string[] = ['/']
) {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={initialEntries}>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </StrictMode>
  );
}

describe('AuthContext & 4-Layer RBAC Components', () => {
  const originalApiAdapter = apiClient.defaults.adapter;
  const originalRefreshAdapter = refreshClient.defaults.adapter;

  beforeEach(() => {
    tokenStore.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    setOnUnauthorizedSession(null);
    apiClient.defaults.adapter = originalApiAdapter;
    refreshClient.defaults.adapter = originalRefreshAdapter;
    tokenStore.clear();
  });

  describe('AuthProvider & useAuth', () => {
    it('throws a clear error when useAuth is called outside AuthProvider', () => {
      const consoleErrorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      expect(() => render(<AuthConsumerProbe />)).toThrow(
        /useAuth must be used within an AuthProvider/i
      );

      consoleErrorSpy.mockRestore();
    });

    it('runs silent refresh on mount under StrictMode, ignores stale pass, and sets user & accessToken', async () => {
      const staleDeferred = createDeferred<{ accessToken: string; user: IUserProfile }>();
      const activeDeferred = createDeferred<{ accessToken: string; user: IUserProfile }>();

      const staleUser = makeUser({ email: 'stale@cafepos.vn' });
      const activeUser = makeUser({
        email: 'active@cafepos.vn',
        permissions: [PermissionCodeEnum.VIEW_USER_LIST],
      });

      const refreshSpy = vi
        .spyOn(authApi, 'refresh')
        .mockReturnValueOnce(staleDeferred.promise)
        .mockReturnValueOnce(activeDeferred.promise);

      render(
        <StrictMode>
          <AuthProvider>
            <AuthConsumerProbe />
          </AuthProvider>
        </StrictMode>
      );

      expect(screen.getByTestId('loading')).toHaveTextContent('true');

      // Resolve the active StrictMode pass first, then resolve the stale first pass
      await act(async () => {
        activeDeferred.resolve({
          accessToken: 'active-access-token',
          user: activeUser,
        });
        await activeDeferred.promise;
      });

      await waitFor(() => {
        expect(screen.getByTestId('loading')).toHaveTextContent('false');
      });
      expect(screen.getByTestId('authenticated')).toHaveTextContent('true');
      expect(screen.getByTestId('user-email')).toHaveTextContent('active@cafepos.vn');
      expect(screen.getByTestId('can-view-users')).toHaveTextContent('true');
      expect(tokenStore.getAccessToken()).toBe('active-access-token');

      await act(async () => {
        staleDeferred.resolve({
          accessToken: 'stale-access-token',
          user: staleUser,
        });
        await staleDeferred.promise;
      });

      expect(screen.getByTestId('user-email')).toHaveTextContent('active@cafepos.vn');
      expect(tokenStore.getAccessToken()).toBe('active-access-token');
      expect(refreshSpy).toHaveBeenCalledTimes(2);
    });

    it('handles failed silent refresh cleanly under StrictMode', async () => {
      tokenStore.setAccessToken('old-token');
      vi.spyOn(authApi, 'refresh').mockRejectedValue(new Error('No refresh cookie'));

      render(
        <StrictMode>
          <AuthProvider>
            <AuthConsumerProbe />
          </AuthProvider>
        </StrictMode>
      );

      await waitFor(() => {
        expect(screen.getByTestId('loading')).toHaveTextContent('false');
      });

      expect(screen.getByTestId('authenticated')).toHaveTextContent('false');
      expect(screen.getByTestId('user-email')).toHaveTextContent('none');
      expect(tokenStore.getAccessToken()).toBeNull();
    });

    it('supports login, setSession, refreshProfile, and logout (clearing token even if logout fails)', async () => {
      vi.spyOn(authApi, 'refresh').mockRejectedValue(new Error('Unauthenticated'));
      const loggedInUser = makeUser({
        email: 'owner@cafepos.vn',
        fullName: 'Chủ quán',
        permissions: [PermissionCodeEnum.VIEW_ROLE_LIST],
      });
      const loginSpy = vi.spyOn(authApi, 'login').mockResolvedValue({
        accessToken: 'login-token',
        user: loggedInUser,
      });
      const refreshedProfile = makeUser({
        email: 'owner@cafepos.vn',
        fullName: 'Chủ quán Refreshed',
        permissions: [PermissionCodeEnum.VIEW_USER_LIST],
      });
      const getMeSpy = vi.spyOn(authApi, 'getMe').mockResolvedValue(refreshedProfile);
      const logoutSpy = vi
        .spyOn(authApi, 'logout')
        .mockRejectedValue(new Error('Network down'));

      render(
        <StrictMode>
          <AuthProvider>
            <AuthConsumerProbe />
          </AuthProvider>
        </StrictMode>
      );

      await waitFor(() => {
        expect(screen.getByTestId('loading')).toHaveTextContent('false');
      });

      // Login
      await act(async () => {
        screen.getByRole('button', { name: 'login' }).click();
      });
      expect(loginSpy).toHaveBeenCalledWith({
        email: 'owner@cafepos.vn',
        password: 'Secret123!',
      });
      expect(tokenStore.getAccessToken()).toBe('login-token');
      expect(screen.getByTestId('authenticated')).toHaveTextContent('true');
      expect(screen.getByTestId('user-name')).toHaveTextContent('Chủ quán');

      // Refresh profile
      await act(async () => {
        screen.getByRole('button', { name: 'refresh-profile' }).click();
      });
      expect(getMeSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('user-name')).toHaveTextContent('Chủ quán Refreshed');
      expect(screen.getByTestId('can-view-users')).toHaveTextContent('true');

      // setSession
      await act(async () => {
        screen.getByRole('button', { name: 'set-session' }).click();
      });
      expect(tokenStore.getAccessToken()).toBe('manual-token');
      expect(screen.getByTestId('user-email')).toHaveTextContent('updated@cafepos.vn');

      // Logout (still clears state & tokenStore on API rejection)
      await act(async () => {
        screen.getByRole('button', { name: 'logout' }).click();
      });
      expect(logoutSpy).toHaveBeenCalledTimes(1);
      expect(tokenStore.getAccessToken()).toBeNull();
      expect(screen.getByTestId('authenticated')).toHaveTextContent('false');
      expect(screen.getByTestId('user-email')).toHaveTextContent('none');
    });
  });

  describe('ProtectedRoute', () => {
    it('shows loading spinner while auth is loading', () => {
      const pending = createDeferred<{ accessToken: string; user: IUserProfile }>();
      vi.spyOn(authApi, 'refresh').mockReturnValue(pending.promise);

      renderWithAuthRouter(
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/pos" element={<div>POS Workspace</div>} />
          </Route>
        </Routes>,
        ['/pos']
      );

      expect(screen.getByRole('status')).toBeInTheDocument();
      expect(screen.queryByText('POS Workspace')).not.toBeInTheDocument();
    });

    it('redirects unauthenticated user to /login and preserves location in state.from', async () => {
      vi.spyOn(authApi, 'refresh').mockRejectedValue(new Error('Unauthorized'));

      renderWithAuthRouter(
        <Routes>
          <Route path="/login" element={<LoginLocationSpy />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/admin/users" element={<div>Users Page</div>} />
          </Route>
        </Routes>,
        ['/admin/users?page=2']
      );

      await waitFor(() => {
        expect(screen.getByTestId('login-page')).toBeInTheDocument();
      });
      expect(screen.getByTestId('from-pathname')).toHaveTextContent('/admin/users');
      expect(screen.getByTestId('from-search')).toHaveTextContent('?page=2');
      expect(screen.queryByText('Users Page')).not.toBeInTheDocument();
    });

    it('renders Outlet when authenticated and mustChangePassword is false', async () => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'token-1',
        user: makeUser({ mustChangePassword: false }),
      });

      renderWithAuthRouter(
        <Routes>
          <Route path="/login" element={<LoginLocationSpy />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/pos" element={<div>POS Workspace</div>} />
          </Route>
        </Routes>,
        ['/pos']
      );

      await waitFor(() => {
        expect(screen.getByText('POS Workspace')).toBeInTheDocument();
      });
    });

    it('redirects authenticated user with mustChangePassword true to /login and preserves location in state.from', async () => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'token-1',
        user: makeUser({ mustChangePassword: true }),
      });

      renderWithAuthRouter(
        <Routes>
          <Route path="/login" element={<LoginLocationSpy />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/pos" element={<div>POS Workspace</div>} />
          </Route>
        </Routes>,
        ['/pos']
      );

      await waitFor(() => {
        expect(screen.getByTestId('login-page')).toBeInTheDocument();
      });
      expect(screen.getByTestId('from-pathname')).toHaveTextContent('/pos');
      expect(screen.queryByText('POS Workspace')).not.toBeInTheDocument();
    });

    it('clears AuthProvider user and redirects ProtectedRoute to /login when apiClient invalidates session on unrecoverable 401', async () => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'valid-token',
        user: makeUser({ mustChangePassword: false }),
      });

      apiClient.defaults.adapter = async (config) => {
        throw new AxiosError(
          'Unauthorized',
          AxiosError.ERR_BAD_REQUEST,
          config,
          undefined,
          {
            status: 401,
            statusText: 'Unauthorized',
            headers: new AxiosHeaders(),
            config,
            data: { message: 'Unauthorized' },
          }
        );
      };
      refreshClient.defaults.adapter = async (config) => {
        throw new AxiosError(
          'Refresh failed',
          AxiosError.ERR_BAD_REQUEST,
          config,
          undefined,
          {
            status: 401,
            statusText: 'Unauthorized',
            headers: new AxiosHeaders(),
            config,
            data: { message: 'Refresh token expired' },
          }
        );
      };

      renderWithAuthRouter(
        <Routes>
          <Route path="/login" element={<LoginLocationSpy />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/pos" element={<div>POS Workspace</div>} />
          </Route>
        </Routes>,
        ['/pos']
      );

      await waitFor(() => {
        expect(screen.getByText('POS Workspace')).toBeInTheDocument();
      });

      await act(async () => {
        await apiClient.get('/users').catch(() => undefined);
      });

      await waitFor(() => {
        expect(screen.getByTestId('login-page')).toBeInTheDocument();
      });
      expect(screen.queryByText('POS Workspace')).not.toBeInTheDocument();
      expect(tokenStore.getAccessToken()).toBeNull();
    });
  });

  describe('PermissionProtectedRoute', () => {
    it('allows access using OR-logic on user.permissions regardless of role code', async () => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'token-1',
        user: makeUser({
          roles: [
            {
              id: 4,
              code: RoleCodeEnum.BARISTA,
              displayName: 'Pha chế',
              isSystem: true,
            },
          ],
          permissions: [PermissionCodeEnum.VIEW_ROLE_LIST],
        }),
      });

      renderWithAuthRouter(
        <Routes>
          <Route path="/403" element={<div>Forbidden 403</div>} />
          <Route
            element={
              <PermissionProtectedRoute
                requiredPermissions={[
                  PermissionCodeEnum.VIEW_USER_LIST,
                  PermissionCodeEnum.VIEW_ROLE_LIST,
                ]}
              />
            }
          >
            <Route path="/admin/roles" element={<div>Roles Page</div>} />
          </Route>
        </Routes>,
        ['/admin/roles']
      );

      await waitFor(() => {
        expect(screen.getByText('Roles Page')).toBeInTheDocument();
      });
      expect(screen.queryByText('Forbidden 403')).not.toBeInTheDocument();
    });

    it('redirects to /403 when user lacks all required permissions even if role is SUPER_ADMIN', async () => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'token-1',
        user: makeUser({
          roles: [
            {
              id: 1,
              code: RoleCodeEnum.SUPER_ADMIN,
              displayName: 'Super Admin',
              isSystem: true,
            },
          ],
          permissions: [PermissionCodeEnum.VIEW_AUDIT_LOG],
        }),
      });

      renderWithAuthRouter(
        <Routes>
          <Route path="/403" element={<div>Forbidden 403</div>} />
          <Route
            element={
              <PermissionProtectedRoute
                requiredPermissions={[PermissionCodeEnum.VIEW_USER_LIST]}
              />
            }
          >
            <Route path="/admin/users" element={<div>Users Page</div>} />
          </Route>
        </Routes>,
        ['/admin/users']
      );

      await waitFor(() => {
        expect(screen.getByText('Forbidden 403')).toBeInTheDocument();
      });
      expect(screen.queryByText('Users Page')).not.toBeInTheDocument();
    });
  });

  describe('PermissionGuard', () => {
    it('renders children if user has ANY required permission, otherwise renders fallback (null by default)', async () => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'token-1',
        user: makeUser({
          permissions: [PermissionCodeEnum.CREATE_USER],
        }),
      });

      render(
        <StrictMode>
          <AuthProvider>
            <PermissionGuard
              requiredPermissions={[
                PermissionCodeEnum.UPDATE_USER,
                PermissionCodeEnum.CREATE_USER,
              ]}
            >
              <button type="button">Tạo nhân viên</button>
            </PermissionGuard>
            <PermissionGuard requiredPermissions={[PermissionCodeEnum.DELETE_ROLE]}>
              <button type="button">Xóa vai trò</button>
            </PermissionGuard>
            <PermissionGuard
              requiredPermissions={[PermissionCodeEnum.DISABLE_USER]}
              fallback={<span>Không có quyền</span>}
            >
              <button type="button">Khóa tài khoản</button>
            </PermissionGuard>
          </AuthProvider>
        </StrictMode>
      );

      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: 'Tạo nhân viên' })
        ).toBeInTheDocument();
      });
      expect(
        screen.queryByRole('button', { name: 'Xóa vai trò' })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Khóa tài khoản' })
      ).not.toBeInTheDocument();
      expect(screen.getByText('Không có quyền')).toBeInTheDocument();
    });
  });

  describe('HandleRedirect', () => {
    it('redirects to /login when unauthenticated', async () => {
      vi.spyOn(authApi, 'refresh').mockRejectedValue(new Error('No session'));

      renderWithAuthRouter(
        <Routes>
          <Route path="/" element={<HandleRedirect />} />
          <Route path="/login" element={<div>Login Target</div>} />
        </Routes>,
        ['/']
      );

      await waitFor(() => {
        expect(screen.getByText('Login Target')).toBeInTheDocument();
      });
    });

    it.each([
      {
        label: 'VIEW_USER_LIST has highest priority -> /admin/users',
        permissions: [
          PermissionCodeEnum.VIEW_AUDIT_LOG,
          PermissionCodeEnum.VIEW_ROLE_LIST,
          PermissionCodeEnum.VIEW_USER_LIST,
        ],
        expectedText: 'Users Target',
      },
      {
        label: 'VIEW_ROLE_LIST has second priority -> /admin/roles',
        permissions: [
          PermissionCodeEnum.VIEW_AUDIT_LOG,
          PermissionCodeEnum.VIEW_ROLE_LIST,
        ],
        expectedText: 'Roles Target',
      },
      {
        label: 'VIEW_AUDIT_LOG has third priority -> /admin/audit-logs',
        permissions: [PermissionCodeEnum.VIEW_AUDIT_LOG],
        expectedText: 'Audit Logs Target',
      },
      {
        label: 'falls back to /pos when no admin view permissions exist',
        permissions: [PermissionCodeEnum.CREATE_USER],
        expectedText: 'POS Target',
      },
    ])('$label', async ({ permissions, expectedText }) => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'token-1',
        user: makeUser({ permissions }),
      });

      renderWithAuthRouter(
        <Routes>
          <Route path="/" element={<HandleRedirect />} />
          <Route path="/admin/users" element={<div>Users Target</div>} />
          <Route path="/admin/roles" element={<div>Roles Target</div>} />
          <Route path="/admin/audit-logs" element={<div>Audit Logs Target</div>} />
          <Route path="/pos" element={<div>POS Target</div>} />
        </Routes>,
        ['/']
      );

      await waitFor(() => {
        expect(screen.getByText(expectedText)).toBeInTheDocument();
      });
    });
  });
});
