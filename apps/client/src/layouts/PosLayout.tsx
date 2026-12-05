import { useState } from 'react';
import { LogoutOutlined, SettingOutlined } from '@ant-design/icons';
import { PermissionCodeEnum } from '@ipos/shared';
import { Button } from 'antd';
import { Outlet, useNavigate } from 'react-router-dom';
import {
  BrandHeaderMark,
  OnlineStatusBadge,
} from '../components/common/BrandHeaderMark';
import { useAuth } from '../contexts/AuthContext';

const ADMIN_ENTRY_ROUTES: ReadonlyArray<
  readonly [PermissionCodeEnum, string]
> = [
  [PermissionCodeEnum.VIEW_USER_LIST, '/admin/users'],
  [PermissionCodeEnum.VIEW_ROLE_LIST, '/admin/roles'],
  [PermissionCodeEnum.VIEW_AUDIT_LOG, '/admin/audit-logs'],
];

/**
 * Full-screen Stitch POS shell with top brand header, conditional Admin shortcut, and logout.
 */
export function PosLayout() {
  const { user, hasPermission, logout } = useAuth();
  const navigate = useNavigate();
  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);

  const firstAdminRoute = ADMIN_ENTRY_ROUTES.find(([permission]) =>
    hasPermission([permission])
  )?.[1];

  async function handleLogout(): Promise<void> {
    setIsLoggingOut(true);
    try {
      await logout();
    } catch {
      // Logout failure must never block redirect to login
    } finally {
      setIsLoggingOut(false);
      navigate('/login', { replace: true });
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col">
      <header className="border-b border-[#EAE6DF] bg-white px-4 py-3.5 md:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <BrandHeaderMark subtitle="Màn hình bán hàng" />

          <div className="flex items-center gap-2.5 sm:gap-3">
            <OnlineStatusBadge isOnline />
            <span className="hidden sm:inline-flex items-center rounded-full border border-[#EAE6DF] bg-[#FAF8F5] px-3 py-1 text-xs font-medium text-[#2B2118]">
              {user?.fullName ?? 'Nhân viên'}
            </span>

            {firstAdminRoute && (
              <Button
                type="default"
                icon={<SettingOutlined />}
                onClick={() => navigate(firstAdminRoute)}
                className="!rounded-xl !border-[#EAE6DF] !text-[#63432D] hover:!border-[#63432D]"
              >
                Trang quản trị
              </Button>
            )}

            <Button
              type="default"
              icon={<LogoutOutlined />}
              loading={isLoggingOut}
              onClick={handleLogout}
              className="!rounded-xl !border-[#EAE6DF] !text-[#5C544D] hover:!border-[#63432D] hover:!text-[#63432D]"
            >
              Đăng xuất
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 items-center justify-center p-4 md:p-6">
        <Outlet />
      </main>
    </div>
  );
}
