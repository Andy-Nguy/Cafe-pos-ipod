import { StrictMode, type ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfigProvider } from 'antd';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AccountStatusEnum,
  PermissionCodeEnum,
  RoleCodeEnum,
  type IUserProfile,
} from '@ipos/shared';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';
import { AuthProvider } from '../contexts/AuthContext';
import { AdminLayout } from '../layouts/AdminLayout';
import { PosLayout } from '../layouts/PosLayout';
import { tokenStore } from '../lib/token-store';
import { authApi } from '../services/auth.service';
import { ForbiddenPage } from './ForbiddenPage';
import { LoginPage } from './LoginPage';
import { PosPlaceholderPage } from './PosPlaceholderPage';

function makeUser(overrides: Partial<IUserProfile> = {}): IUserProfile {
  return {
    id: 'user-1',
    email: 'staff@novapos.vn',
    fullName: 'Nguyễn Minh Anh',
    phone: null,
    accountStatus: AccountStatusEnum.ACTIVE,
    mustChangePassword: false,
    roles: [
      {
        id: 1,
        code: RoleCodeEnum.OWNER,
        displayName: 'Chủ quán',
        isSystem: true,
      },
    ],
    permissions: [],
    ...overrides,
  };
}

function makeAxiosHttpError(status: number, message: string): AxiosError {
  const headers = new AxiosHeaders();
  return new AxiosError(
    message,
    AxiosError.ERR_BAD_REQUEST,
    { headers },
    undefined,
    {
      status,
      statusText: status === 401 ? 'Unauthorized' : 'Forbidden',
      headers,
      config: { headers },
      data: { statusCode: status, message },
    }
  );
}

function renderWithAppRouter(
  ui: ReactNode,
  initialEntries: Array<string | { pathname: string; state?: unknown }> = [
    '/login',
  ]
) {
  return render(
    <StrictMode>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <MemoryRouter initialEntries={initialEntries}>
          <AuthProvider>{ui}</AuthProvider>
        </MemoryRouter>
      </ConfigProvider>
    </StrictMode>
  );
}

describe('LoginPage, AdminLayout, PosLayout & ForbiddenPage', () => {
  beforeEach(() => {
    tokenStore.clear();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(authApi, 'getHealth').mockResolvedValue({
      status: 'ok',
      timestamp: '2026-12-05T00:00:00.000Z',
      services: { postgres: 'up', supabaseAuth: 'up' },
    });
  });

  afterEach(() => {
    tokenStore.clear();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  describe('LoginPage', () => {
    it('renders SCR-00 split-screen login form and submits email credentials via login(), redirecting to state.from', async () => {
      const user = userEvent.setup();
      vi.spyOn(authApi, 'refresh').mockRejectedValue(new Error('No session'));
      const loginSpy = vi.spyOn(authApi, 'login').mockResolvedValue({
        accessToken: 'access-token-1',
        user: makeUser({
          email: 'owner@novapos.vn',
          mustChangePassword: false,
        }),
      });

      renderWithAppRouter(
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/admin/users" element={<div>Users Destination</div>} />
          <Route path="/" element={<div>Root Destination</div>} />
        </Routes>,
        [
          {
            pathname: '/login',
            state: { from: { pathname: '/admin/users', search: '?page=2' } },
          },
        ]
      );

      await waitFor(() => {
        expect(
          screen.getByRole('heading', { name: /welcome back/i })
        ).toBeInTheDocument();
      });

      expect(screen.getByText('NOVA POS')).toBeInTheDocument();
      expect(screen.getByText(/Online/i)).toBeInTheDocument();
      expect(
        screen.getByText(/Quầy 01 · Chi nhánh Lê Lợi/i)
      ).toBeInTheDocument();
      expect(screen.getByText('SCR-00')).toBeInTheDocument();

      await user.type(screen.getByLabelText(/employee id/i), 'owner@novapos.vn');
      await user.type(screen.getByLabelText(/^password$/i), 'Secret123!');
      await user.click(screen.getByRole('button', { name: /^sign in$/i }));

      await waitFor(() => {
        expect(loginSpy).toHaveBeenCalledWith({
          email: 'owner@novapos.vn',
          password: 'Secret123!',
        });
      });

      await waitFor(() => {
        expect(screen.getByText('Users Destination')).toBeInTheDocument();
      });
      expect(tokenStore.getAccessToken()).toBe('access-token-1');
      expect(window.localStorage.getItem('nova_pos_employee_id')).toBe(
        'owner@novapos.vn'
      );
    });

    it('displays API error message on 401/403 without writing to localStorage or sessionStorage', async () => {
      const user = userEvent.setup();
      vi.spyOn(authApi, 'refresh').mockRejectedValue(new Error('No session'));
      vi.spyOn(authApi, 'login').mockRejectedValue(
        makeAxiosHttpError(401, 'Email hoặc mật khẩu không đúng')
      );
      vi.spyOn(authApi, 'getHealth').mockRejectedValue(
        new Error('Health check unavailable')
      );

      renderWithAppRouter(
        <Routes>
          <Route path="/login" element={<LoginPage />} />
        </Routes>,
        ['/login']
      );

      await waitFor(() => {
        expect(
          screen.getByRole('heading', { name: /welcome back/i })
        ).toBeInTheDocument();
      });

      await user.type(screen.getByLabelText(/employee id/i), 'wrong@novapos.vn');
      await user.type(screen.getByLabelText(/^password$/i), 'WrongPass1!');
      await user.click(screen.getByRole('button', { name: /^sign in$/i }));

      await waitFor(() => {
        expect(
          screen.getByText('Email hoặc mật khẩu không đúng')
        ).toBeInTheDocument();
      });

      expect(window.localStorage.length).toBe(0);
      expect(window.sessionStorage.length).toBe(0);
      expect(tokenStore.getAccessToken()).toBeNull();
    });

    it('supports Demo RBAC presets, show/hide password toggle, forgot password notice, and inline validation', async () => {
      const user = userEvent.setup();
      vi.spyOn(authApi, 'refresh').mockRejectedValue(new Error('No session'));

      renderWithAppRouter(
        <Routes>
          <Route path="/login" element={<LoginPage />} />
        </Routes>,
        ['/login']
      );

      await waitFor(() => {
        expect(
          screen.getByRole('heading', { name: /welcome back/i })
        ).toBeInTheDocument();
      });

      // Empty Employee ID validation
      await user.click(screen.getByRole('button', { name: /^sign in$/i }));
      expect(
        screen.getByText('Please enter your Employee ID.')
      ).toBeInTheDocument();

      // Forgot Password notice
      await user.click(
        screen.getByRole('button', { name: /forgot password\?/i })
      );
      expect(
        screen.getByText(
          /Password reset instructions can be issued by your Store Administrator/i
        )
      ).toBeInTheDocument();

      // Show/Hide password toggle
      const passwordInput = screen.getByLabelText(/^password$/i);
      expect(passwordInput).toHaveAttribute('type', 'password');
      await user.click(
        screen.getByRole('button', { name: /show or hide password/i })
      );
      expect(passwordInput).toHaveAttribute('type', 'text');

      // Demo RBAC preset button fills ID and password, then authenticates demo account
      await user.click(screen.getByRole('button', { name: /^cashier$/i }));
      expect(screen.getByLabelText(/employee id/i)).toHaveValue('NV-0042');
      expect(passwordInput).toHaveValue('ChangeMe123!');

      await user.click(screen.getByRole('button', { name: /^sign in$/i }));

      await waitFor(() => {
        expect(
          screen.getByText(
            /Authenticated as Nguyễn Phương Anh \(Cashier\) — Redirecting to POS Order Screen\./i
          )
        ).toBeInTheDocument();
      });
      expect(passwordInput).toHaveValue('');
      expect(window.localStorage.getItem('nova_pos_employee_id')).toBe(
        'NV-0042'
      );
    });

    it('opens forced Change Password modal when mustChangePassword is true, calls changePassword, updates session, and redirects', async () => {
      const user = userEvent.setup();
      vi.spyOn(authApi, 'refresh').mockRejectedValue(new Error('No session'));

      const firstLoginUser = makeUser({
        email: 'newstaff@novapos.vn',
        mustChangePassword: true,
      });
      const updatedUser = makeUser({
        email: 'newstaff@novapos.vn',
        mustChangePassword: false,
      });

      vi.spyOn(authApi, 'login').mockResolvedValue({
        accessToken: 'temp-token',
        user: firstLoginUser,
      });
      const changePasswordSpy = vi
        .spyOn(authApi, 'changePassword')
        .mockResolvedValue({
          accessToken: 'fresh-token-after-change',
          user: updatedUser,
        });

      renderWithAppRouter(
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div>Home Redirect Target</div>} />
        </Routes>,
        ['/login']
      );

      await waitFor(() => {
        expect(
          screen.getByRole('heading', { name: /welcome back/i })
        ).toBeInTheDocument();
      });

      await user.type(
        screen.getByLabelText(/employee id/i),
        'newstaff@novapos.vn'
      );
      await user.type(screen.getByLabelText(/^password$/i), 'TempPass123!');
      await user.click(screen.getByRole('button', { name: /^sign in$/i }));

      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByText(/đổi mật khẩu lần đầu/i)
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Home Redirect Target')
      ).not.toBeInTheDocument();

      await user.type(
        within(dialog).getByLabelText(/mật khẩu hiện tại/i),
        'TempPass123!'
      );
      await user.type(
        within(dialog).getByLabelText(/^mật khẩu mới$/i),
        'NewStrongPass123!'
      );
      await user.type(
        within(dialog).getByLabelText(/xác nhận mật khẩu/i),
        'NewStrongPass123!'
      );
      await user.click(
        within(dialog).getByRole('button', { name: /cập nhật mật khẩu/i })
      );

      await waitFor(() => {
        expect(changePasswordSpy).toHaveBeenCalledWith({
          currentPassword: 'TempPass123!',
          newPassword: 'NewStrongPass123!',
        });
      });

      await waitFor(() => {
        expect(screen.getByText('Home Redirect Target')).toBeInTheDocument();
      });
      expect(tokenStore.getAccessToken()).toBe('fresh-token-after-change');
    });

    it('redirects already-authenticated users away from /login without redirect loop', async () => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'existing-token',
        user: makeUser({ mustChangePassword: false }),
      });

      renderWithAppRouter(
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div>Root Home</div>} />
        </Routes>,
        [{ pathname: '/login', state: { from: { pathname: '/login' } } }]
      );

      await waitFor(() => {
        expect(screen.getByText('Root Home')).toBeInTheDocument();
      });
    });

    it('keeps Change Password modal open on refresh when hydrated user has mustChangePassword true and allows logging out from modal', async () => {
      const user = userEvent.setup();
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'hydrated-temp-token',
        user: makeUser({ mustChangePassword: true }),
      });
      const logoutSpy = vi
        .spyOn(authApi, 'logout')
        .mockResolvedValue({ message: 'Logged out' });

      renderWithAppRouter(
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div>Should Not Redirect Yet</div>} />
        </Routes>,
        ['/login']
      );

      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByText(/đổi mật khẩu lần đầu/i)
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Should Not Redirect Yet')
      ).not.toBeInTheDocument();

      await user.click(
        within(dialog).getByRole('button', { name: /đăng xuất/i })
      );

      await waitFor(() => {
        expect(logoutSpy).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(tokenStore.getAccessToken()).toBeNull();
    });

    it('redirects mustChangePassword user from ProtectedRoute /pos to /login and keeps Change Password modal open without redirect loop', async () => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'hydrated-temp-token',
        user: makeUser({ mustChangePassword: true }),
      });

      renderWithAppRouter(
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/pos" element={<div>POS Protected Workspace</div>} />
          </Route>
        </Routes>,
        ['/pos']
      );

      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByText(/đổi mật khẩu lần đầu/i)
      ).toBeInTheDocument();
      expect(
        screen.queryByText('POS Protected Workspace')
      ).not.toBeInTheDocument();
    });

    it('resolves destination to / instead of /403 when location.state.from points to /403', async () => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'existing-token',
        user: makeUser({ mustChangePassword: false }),
      });

      renderWithAppRouter(
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/403" element={<div>Forbidden Destination</div>} />
          <Route path="/" element={<div>Safe Root Home</div>} />
        </Routes>,
        [{ pathname: '/login', state: { from: { pathname: '/403' } } }]
      );

      await waitFor(() => {
        expect(screen.getByText('Safe Root Home')).toBeInTheDocument();
      });
      expect(
        screen.queryByText('Forbidden Destination')
      ).not.toBeInTheDocument();
    });
  });

  describe('AdminLayout', () => {
    it('renders NOVA POS STAFF grouped sidebar (OVERVIEW, MENU & INVENTORY, MANAGEMENT) with RBAC-gated Employees & Permissions link', async () => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'admin-token',
        user: makeUser({
          fullName: 'Trần Thu Hà',
          roles: [
            {
              id: 2,
              code: RoleCodeEnum.MANAGER,
              displayName: 'Quản lý',
              isSystem: true,
            },
          ],
          permissions: [
            PermissionCodeEnum.VIEW_USER_LIST,
            PermissionCodeEnum.VIEW_AUDIT_LOG,
          ],
        }),
      });

      renderWithAppRouter(
        <Routes>
          <Route element={<AdminLayout />}>
            <Route path="/admin/users" element={<div>Users Content</div>} />
            <Route path="/admin/roles" element={<div>Roles Content</div>} />
            <Route
              path="/admin/audit-logs"
              element={<div>Audit Content</div>}
            />
          </Route>
        </Routes>,
        ['/admin/users']
      );

      await waitFor(() => {
        expect(screen.getByText('Users Content')).toBeInTheDocument();
      });

      const nav = screen.getByRole('navigation');
      expect(within(nav).getByText('OVERVIEW')).toBeInTheDocument();
      expect(within(nav).getByText('MENU & INVENTORY')).toBeInTheDocument();
      expect(within(nav).getByText('MANAGEMENT')).toBeInTheDocument();

      expect(
        within(nav).getByRole('link', { name: 'Dashboard' })
      ).toHaveAttribute('href', '/admin/dashboard');
      expect(
        within(nav).getByRole('link', { name: 'Staff Order' })
      ).toHaveAttribute('href', '/pos');
      expect(within(nav).getByRole('link', { name: 'Orders' })).toHaveAttribute(
        'href',
        '/admin/orders'
      );
      expect(
        within(nav).getByRole('link', { name: 'Menu Management' })
      ).toHaveAttribute('href', '/admin/menu');
      expect(
        within(nav).getByRole('link', { name: 'Inventory' })
      ).toHaveAttribute('href', '/admin/inventory');
      expect(
        within(nav).getByRole('link', { name: 'Recipe Management' })
      ).toHaveAttribute('href', '/admin/recipes');
      expect(
        within(nav).getByRole('link', { name: 'Employees & Permissions' })
      ).toHaveAttribute('href', '/admin/users');
      expect(
        within(nav).getByRole('link', { name: 'Shift Management' })
      ).toHaveAttribute('href', '/admin/shifts');
      expect(
        within(nav).getByRole('link', { name: 'Cash Flow' })
      ).toHaveAttribute('href', '/admin/cash-flow');
      expect(
        within(nav).getByRole('link', { name: 'Reports & Analytics' })
      ).toHaveAttribute('href', '/admin/reports');
      expect(
        within(nav).getByRole('link', { name: 'Printers & Devices' })
      ).toHaveAttribute('href', '/admin/printers');
      expect(
        within(nav).getByRole('link', { name: 'Settings' })
      ).toHaveAttribute('href', '/admin/settings');

      expect(screen.getAllByText('Trần Thu Hà').length).toBeGreaterThanOrEqual(
        1
      );
      expect(screen.getAllByText('Quản lý').length).toBeGreaterThanOrEqual(1);
    });

    it('collapses and expands the desktop sidebar while preserving accessible navigation links', async () => {
      const user = userEvent.setup();
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'admin-token',
        user: makeUser({
          permissions: [PermissionCodeEnum.VIEW_USER_LIST],
        }),
      });

      renderWithAppRouter(
        <Routes>
          <Route element={<AdminLayout />}>
            <Route path="/admin/users" element={<div>Users Content</div>} />
          </Route>
        </Routes>,
        ['/admin/users']
      );

      await waitFor(() => {
        expect(screen.getByText('Users Content')).toBeInTheDocument();
      });

      const nav = screen.getByRole('navigation');
      expect(within(nav).getByText('OVERVIEW')).toBeInTheDocument();

      const collapseBtn = screen.getByRole('button', {
        name: /thu gọn sidebar/i,
      });
      await user.click(collapseBtn);

      expect(within(nav).queryByText('OVERVIEW')).not.toBeInTheDocument();
      expect(
        within(nav).getByRole('link', { name: 'Employees & Permissions' })
      ).toHaveAttribute('aria-current', 'page');

      const expandBtn = screen.getByRole('button', {
        name: /mở rộng sidebar/i,
      });
      await user.click(expandBtn);
      expect(within(nav).getByText('OVERVIEW')).toBeInTheDocument();
    });

    it('requires confirmation before logging out and redirects to /login even when authApi.logout rejects', async () => {
      const user = userEvent.setup();
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'admin-token',
        user: makeUser({
          permissions: [PermissionCodeEnum.VIEW_ROLE_LIST],
        }),
      });
      const logoutSpy = vi
        .spyOn(authApi, 'logout')
        .mockRejectedValue(new Error('Network error'));

      renderWithAppRouter(
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route element={<AdminLayout />}>
            <Route path="/admin/roles" element={<div>Roles Content</div>} />
          </Route>
        </Routes>,
        ['/admin/roles']
      );

      await waitFor(() => {
        expect(screen.getByText('Roles Content')).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: /đăng xuất/i }));

      // Confirmation popover must appear before logout is called
      expect(
        await screen.findByText('Đăng xuất khỏi hệ thống?')
      ).toBeInTheDocument();
      expect(logoutSpy).not.toHaveBeenCalled();

      const confirmButtons = screen.getAllByRole('button', {
        name: /đăng xuất/i,
      });
      await user.click(confirmButtons[confirmButtons.length - 1]);

      await waitFor(() => {
        expect(logoutSpy).toHaveBeenCalledTimes(1);
        expect(screen.getByText('Login Screen')).toBeInTheDocument();
      });
      expect(tokenStore.getAccessToken()).toBeNull();
    });
  });

  describe('PosLayout, PosPlaceholderPage & ForbiddenPage', () => {
    it('PosLayout shows Admin shortcut only when user has admin view permissions and renders Sprint 3 placeholder', async () => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'cashier-token',
        user: makeUser({
          fullName: 'Lê Thu Ngân',
          roles: [
            {
              id: 3,
              code: RoleCodeEnum.CASHIER,
              displayName: 'Thu ngân',
              isSystem: true,
            },
          ],
          permissions: [],
        }),
      });

      renderWithAppRouter(
        <Routes>
          <Route element={<PosLayout />}>
            <Route path="/pos" element={<PosPlaceholderPage />} />
          </Route>
        </Routes>,
        ['/pos']
      );

      await waitFor(() => {
        expect(
          screen.getByText(/màn hình bán hàng pos sẽ được mở ở sprint 3/i)
        ).toBeInTheDocument();
      });

      expect(
        screen.queryByRole('button', { name: /trang quản trị/i })
      ).not.toBeInTheDocument();
      expect(screen.getByText(/Thu ngân/)).toBeInTheDocument();
    });

    it('PosLayout renders Trang quản trị button when user holds admin view permissions and navigates to highest-priority route', async () => {
      const user = userEvent.setup();
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'manager-token',
        user: makeUser({
          permissions: [PermissionCodeEnum.VIEW_ROLE_LIST],
        }),
      });

      renderWithAppRouter(
        <Routes>
          <Route element={<PosLayout />}>
            <Route path="/pos" element={<PosPlaceholderPage />} />
          </Route>
          <Route path="/admin/roles" element={<div>Admin Roles Target</div>} />
        </Routes>,
        ['/pos']
      );

      const adminBtn = await screen.findByRole('button', {
        name: /trang quản trị/i,
      });
      await user.click(adminBtn);

      await waitFor(() => {
        expect(screen.getByText('Admin Roles Target')).toBeInTheDocument();
      });
    });

    it('ForbiddenPage renders Vietnamese 403 message and navigates back to /', async () => {
      const user = userEvent.setup();
      vi.spyOn(authApi, 'refresh').mockRejectedValue(new Error('No session'));

      renderWithAppRouter(
        <Routes>
          <Route path="/403" element={<ForbiddenPage />} />
          <Route path="/" element={<div>Redirect Home</div>} />
        </Routes>,
        ['/403']
      );

      expect(
        screen.getByText(/bạn không có quyền truy cập trang này/i)
      ).toBeInTheDocument();

      await user.click(
        screen.getByRole('button', { name: /quay về trang chính/i })
      );

      await waitFor(() => {
        expect(screen.getByText('Redirect Home')).toBeInTheDocument();
      });
    });
  });
});
