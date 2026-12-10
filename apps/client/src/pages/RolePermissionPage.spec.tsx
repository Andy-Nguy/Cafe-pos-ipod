import { StrictMode, type ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp, ConfigProvider } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AccountStatusEnum,
  PermissionCodeEnum,
  RoleCodeEnum,
  type IAuditLogItem,
  type IPermissionInfo,
  type IRoleDetail,
  type IUserProfile,
} from '@ipos/shared';
import { AppRoutes } from '../App';
import { AuthProvider } from '../contexts/AuthContext';
import { tokenStore } from '../lib/token-store';
import { auditLogsApi } from '../services/audit-logs.service';
import { authApi } from '../services/auth.service';
import { rolesApi } from '../services/roles.service';
import { usersApi } from '../services/users.service';
import { AuditLogsPage } from './AuditLogsPage';
import { RolePermissionPage } from './RolePermissionPage';
import { UsersPage } from './UsersPage';

const MOCK_PERMISSIONS: IPermissionInfo[] = [
  {
    id: 1,
    code: PermissionCodeEnum.VIEW_USER_LIST,
    displayName: 'Xem danh sách nhân viên',
    category: 'Quản lý nhân viên',
    description: 'Cho phép xem danh sách tài khoản nhân viên',
  },
  {
    id: 2,
    code: PermissionCodeEnum.CREATE_USER,
    displayName: 'Tạo nhân viên mới',
    category: 'Quản lý nhân viên',
    description: 'Cho phép tạo tài khoản nhân viên',
  },
  {
    id: 3,
    code: PermissionCodeEnum.VIEW_ROLE_LIST,
    displayName: 'Xem danh sách vai trò',
    category: 'Vai trò & Phân quyền',
    description: 'Cho phép xem các vai trò và quyền hạn',
  },
  {
    id: 4,
    code: PermissionCodeEnum.ASSIGN_ROLE_PERMISSIONS,
    displayName: 'Phân quyền vai trò',
    category: 'Vai trò & Phân quyền',
    description: 'Cho phép bật tắt quyền cho vai trò',
  },
];

const MOCK_ROLES: IRoleDetail[] = [
  {
    id: 1,
    code: RoleCodeEnum.OWNER,
    displayName: 'Chủ quán',
    description: 'Toàn quyền vận hành quán',
    isSystem: true,
    memberCount: 1,
    permissions: [
      PermissionCodeEnum.VIEW_USER_LIST,
      PermissionCodeEnum.CREATE_USER,
      PermissionCodeEnum.VIEW_ROLE_LIST,
      PermissionCodeEnum.ASSIGN_ROLE_PERMISSIONS,
    ],
  },
  {
    id: 2,
    code: 'shift_lead',
    displayName: 'Trưởng ca',
    description: 'Quản lý ca làm việc',
    isSystem: false,
    memberCount: 2,
    permissions: [PermissionCodeEnum.VIEW_USER_LIST],
  },
];

function makeCurrentUser(
  permissions: PermissionCodeEnum[] = Object.values(PermissionCodeEnum)
): IUserProfile {
  return {
    id: 'user-owner-1',
    email: 'owner@novapos.vn',
    fullName: 'Nguyễn Minh Anh',
    phone: '0901234567',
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
    permissions,
  };
}

function renderWithProviders(
  ui: ReactNode,
  initialEntries: string[] = ['/admin/roles']
) {
  return render(
    <StrictMode>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <AntdApp>
          <MemoryRouter initialEntries={initialEntries}>
            <AuthProvider>{ui}</AuthProvider>
          </MemoryRouter>
        </AntdApp>
      </ConfigProvider>
    </StrictMode>
  );
}

describe('RolePermissionPage, UsersPage, AuditLogsPage & AppRoutes', () => {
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

  describe('RolePermissionPage', () => {
    it('renders roles in left panel, selects first role by default, groups permissions by category with X/Y counters, and hides Delete for system roles while showing it for custom roles', async () => {
      const user = userEvent.setup();
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'token-1',
        user: makeCurrentUser(),
      });
      vi.spyOn(rolesApi, 'findAll').mockResolvedValue(MOCK_ROLES);
      vi.spyOn(rolesApi, 'getPermissions').mockResolvedValue(MOCK_PERMISSIONS);

      renderWithProviders(<RolePermissionPage />);

      expect(await screen.findByText('VAI TRÒ — 2')).toBeInTheDocument();
      const rolePanel = screen.getByLabelText('Danh sách vai trò');
      expect(within(rolePanel).getByText('Chủ quán')).toBeInTheDocument();
      expect(within(rolePanel).getByText('Trưởng ca')).toBeInTheDocument();
      expect(within(rolePanel).getByText('Hệ thống')).toBeInTheDocument();

      // First role (system role) is selected by default
      expect(screen.getByText('Vai trò hệ thống')).toBeInTheDocument();
      expect(screen.getByText('4/4 đã bật')).toBeInTheDocument();
      expect(screen.getAllByText('2/2')).toHaveLength(2);
      expect(
        screen.getByRole('button', { name: /Thành viên \(1\)/i })
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /\bXóa$/i })
      ).not.toBeInTheDocument();

      // Switch to custom role "Trưởng ca"
      await user.click(within(rolePanel).getByRole('button', { name: /Trưởng ca/i }));

      expect(screen.getByText('Vai trò tùy chỉnh')).toBeInTheDocument();
      expect(screen.getByText('1/4 đã bật')).toBeInTheDocument();
      expect(screen.getByText('1/2')).toBeInTheDocument();
      expect(screen.getByText('0/2')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /\bXóa$/i })).toBeInTheDocument();
    });

    it('preserves pending toggle changes across search filtering, enables Lưu only when dirty, and calls rolesApi.assignPermissions on save', async () => {
      const user = userEvent.setup();
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'token-1',
        user: makeCurrentUser(),
      });
      vi.spyOn(rolesApi, 'findAll').mockResolvedValue(MOCK_ROLES);
      vi.spyOn(rolesApi, 'getPermissions').mockResolvedValue(MOCK_PERMISSIONS);
      const assignPermissionsSpy = vi
        .spyOn(rolesApi, 'assignPermissions')
        .mockResolvedValue({
          ...MOCK_ROLES[1],
          permissions: [
            PermissionCodeEnum.VIEW_USER_LIST,
            PermissionCodeEnum.CREATE_USER,
            PermissionCodeEnum.VIEW_ROLE_LIST,
          ],
        });

      renderWithProviders(<RolePermissionPage />);

      const rolePanel = await screen.findByLabelText('Danh sách vai trò');
      await user.click(within(rolePanel).getByRole('button', { name: /Trưởng ca/i }));

      const saveButton = screen.getByRole('button', { name: /\bLưu$/i });
      expect(saveButton).toBeDisabled();

      // Toggle CREATE_USER on
      const createUserSwitch = screen.getByRole('switch', {
        name: 'Tạo nhân viên mới',
      });
      await user.click(createUserSwitch);
      expect(saveButton).toBeEnabled();
      expect(screen.getByText('2/4 đã bật')).toBeInTheDocument();

      // Search for "vai trò" so "Tạo nhân viên mới" is filtered out
      const searchInput = screen.getByPlaceholderText('Tìm kiếm quyền...');
      await user.type(searchInput, 'vai trò');

      expect(
        screen.queryByRole('switch', { name: 'Tạo nhân viên mới' })
      ).not.toBeInTheDocument();
      expect(screen.getByText('2/4 đã bật')).toBeInTheDocument();

      // Toggle VIEW_ROLE_LIST on while filtered
      const viewRoleSwitch = screen.getByRole('switch', {
        name: 'Xem danh sách vai trò',
      });
      await user.click(viewRoleSwitch);
      expect(screen.getByText('3/4 đã bật')).toBeInTheDocument();

      // Clear search -> previously toggled CREATE_USER is still checked
      await user.clear(searchInput);
      expect(
        screen.getByRole('switch', { name: 'Tạo nhân viên mới' })
      ).toHaveAttribute('aria-checked', 'true');

      // Save -> sends all 3 permissions including the one toggled before filtering
      await user.click(saveButton);

      await waitFor(() => {
        expect(assignPermissionsSpy).toHaveBeenCalledTimes(1);
      });
      expect(assignPermissionsSpy).toHaveBeenCalledWith(
        2,
        expect.arrayContaining([
          PermissionCodeEnum.VIEW_USER_LIST,
          PermissionCodeEnum.CREATE_USER,
          PermissionCodeEnum.VIEW_ROLE_LIST,
        ])
      );
      expect(assignPermissionsSpy.mock.calls[0]?.[1]).toHaveLength(3);
    });

    it('respects PermissionGuard: hides + Tạo vai trò when lacking CREATE_ROLE and disables switches when lacking ASSIGN_ROLE_PERMISSIONS', async () => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'token-1',
        user: makeCurrentUser([PermissionCodeEnum.VIEW_ROLE_LIST]),
      });
      vi.spyOn(rolesApi, 'findAll').mockResolvedValue(MOCK_ROLES);
      vi.spyOn(rolesApi, 'getPermissions').mockResolvedValue(MOCK_PERMISSIONS);

      renderWithProviders(<RolePermissionPage />);

      expect(await screen.findByText('VAI TRÒ — 2')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /Thành viên/i })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /Tạo vai trò/i })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /\bLưu$/i })
      ).not.toBeInTheDocument();

      const switches = screen.getAllByRole('switch');
      expect(switches.length).toBeGreaterThan(0);
      for (const sw of switches) {
        expect(sw).toBeDisabled();
      }
    });

    it('calls refreshProfile() when saving permissions on a role the current user belongs to', async () => {
      const user = userEvent.setup();
      const currentUser = makeCurrentUser();
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'token-1',
        user: currentUser,
      });
      const getMeSpy = vi.spyOn(authApi, 'getMe').mockResolvedValue({
        ...currentUser,
        permissions: [
          PermissionCodeEnum.VIEW_USER_LIST,
          PermissionCodeEnum.VIEW_ROLE_LIST,
          PermissionCodeEnum.ASSIGN_ROLE_PERMISSIONS,
        ],
      });
      vi.spyOn(rolesApi, 'findAll').mockResolvedValue(MOCK_ROLES);
      vi.spyOn(rolesApi, 'getPermissions').mockResolvedValue(MOCK_PERMISSIONS);
      vi.spyOn(rolesApi, 'assignPermissions').mockResolvedValue({
        ...MOCK_ROLES[0],
        permissions: [
          PermissionCodeEnum.VIEW_USER_LIST,
          PermissionCodeEnum.VIEW_ROLE_LIST,
          PermissionCodeEnum.ASSIGN_ROLE_PERMISSIONS,
        ],
      });

      renderWithProviders(<RolePermissionPage />);

      expect(await screen.findByText('VAI TRÒ — 2')).toBeInTheDocument();
      // Current user belongs to role 1 ("Chủ quán"), selected by default
      await user.click(
        screen.getByRole('switch', { name: 'Tạo nhân viên mới' })
      );
      await user.click(screen.getByRole('button', { name: /\bLưu$/i }));

      await waitFor(() => {
        expect(getMeSpy).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('UsersPage & AuditLogsPage smoke tests', () => {
    it('renders UsersPage Warm Café table, supports role filter and employee detail drawer, and respects self-disable prevention', async () => {
      const user = userEvent.setup();
      const ownerUser = makeCurrentUser();
      const baristaUser: IUserProfile = {
        id: 'user-barista-2',
        email: 'barista@novapos.vn',
        fullName: 'Trần Văn Pha Chế',
        phone: '0987654321',
        accountStatus: AccountStatusEnum.ACTIVE,
        mustChangePassword: true,
        roles: [
          {
            id: 4,
            code: RoleCodeEnum.BARISTA,
            displayName: 'Pha chế',
            isSystem: true,
          },
        ],
        permissions: [PermissionCodeEnum.VIEW_USER_LIST],
      };

      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'token-1',
        user: ownerUser,
      });
      const findAllSpy = vi.spyOn(usersApi, 'findAll').mockResolvedValue({
        items: [ownerUser, baristaUser],
        total: 2,
        page: 1,
        limit: 10,
        totalPages: 1,
      });
      const findOneSpy = vi
        .spyOn(usersApi, 'findOne')
        .mockResolvedValue(baristaUser);
      vi.spyOn(rolesApi, 'findAll').mockResolvedValue(MOCK_ROLES);
      vi.spyOn(rolesApi, 'getPermissions').mockResolvedValue(MOCK_PERMISSIONS);

      renderWithProviders(<UsersPage />, ['/admin/users']);

      expect(await screen.findByText('barista@novapos.vn')).toBeInTheDocument();
      expect(screen.getByText('Trần Văn Pha Chế')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /Thêm nhân viên/i })
      ).toBeInTheDocument();

      // Only 1 "Khóa" button because self-disable on user-owner-1 is omitted
      const lockButtons = screen.getAllByRole('button', { name: /\bKhóa$/i });
      expect(lockButtons).toHaveLength(1);

      // Filter by role sends roleId to GET /api/v1/users
      const roleFilter = screen.getByLabelText('Lọc theo vai trò');
      await within(roleFilter).findByRole('option', { name: 'Trưởng ca' });
      await user.selectOptions(roleFilter, '2');
      await waitFor(() => {
        expect(findAllSpy).toHaveBeenCalledWith(
          expect.objectContaining({ roleId: 2, page: 1 })
        );
      });

      // Click Chi tiết on barista row -> calls usersApi.findOne and renders permissions
      const detailButtons = screen.getAllByRole('button', {
        name: /Chi tiết/i,
      });
      await user.click(detailButtons[1]);

      await waitFor(() => {
        expect(findOneSpy).toHaveBeenCalledWith('user-barista-2');
      });
      expect(
        await screen.findByText('Chi tiết hồ sơ nhân viên')
      ).toBeInTheDocument();
      expect(
        await screen.findByText('Xem danh sách nhân viên')
      ).toBeInTheDocument();
    });

    it('renders AuditLogsPage table and opens detail modal with formatted JSON', async () => {
      const user = userEvent.setup();
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'token-1',
        user: makeCurrentUser(),
      });
      const mockLog: IAuditLogItem = {
        id: 10,
        actorUserId: 'user-owner-1',
        actor: {
          id: 'user-owner-1',
          email: 'owner@novapos.vn',
          fullName: 'Nguyễn Minh Anh',
        },
        action: 'ROLE_PERMISSION_UPDATE',
        summary: 'Cập nhật quyền cho vai trò Trưởng ca',
        entityType: 'role',
        entityId: '2',
        beforeJson: { permissionCodes: ['VIEW_USER_LIST'] },
        afterJson: { permissionCodes: ['VIEW_USER_LIST', 'CREATE_USER'] },
        ipAddress: '127.0.0.1',
        createdAt: '2026-12-05T10:30:00.000Z',
      };
      vi.spyOn(auditLogsApi, 'findAll').mockResolvedValue({
        items: [mockLog],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      });

      renderWithProviders(<AuditLogsPage />, ['/admin/audit-logs']);

      expect(
        await screen.findByText('Cập nhật quyền cho vai trò Trưởng ca')
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Chi tiết/i }));

      expect(
        await screen.findByText('Chi tiết nhật ký #10')
      ).toBeInTheDocument();
      expect(screen.getByText(/"CREATE_USER"/)).toBeInTheDocument();
    });

    it('AppRoutes enforces ProtectedRoute & PermissionProtectedRoute for /admin/roles and /403', async () => {
      vi.spyOn(authApi, 'refresh').mockResolvedValue({
        accessToken: 'token-1',
        user: makeCurrentUser([PermissionCodeEnum.VIEW_USER_LIST]),
      });

      render(
        <StrictMode>
          <ConfigProvider theme={{ token: { motion: false } }}>
            <AntdApp>
              <MemoryRouter initialEntries={['/admin/roles']}>
                <AppRoutes />
              </MemoryRouter>
            </AntdApp>
          </ConfigProvider>
        </StrictMode>
      );

      expect(
        await screen.findByText('Bạn không có quyền truy cập trang này')
      ).toBeInTheDocument();
    });
  });
});
