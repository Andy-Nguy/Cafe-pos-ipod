import { useMemo, useState, type ReactNode } from 'react';
import {
  FileSearchOutlined,
  LogoutOutlined,
  MenuOutlined,
  SafetyCertificateOutlined,
  ShopOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { PermissionCodeEnum } from '@ipos/shared';
import { Button, Drawer } from 'antd';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BrandHeaderMark,
  OnlineStatusBadge,
} from '../components/common/BrandHeaderMark';
import { useAuth } from '../contexts/AuthContext';

interface AdminNavItem {
  path: string;
  label: string;
  requiredPermissions: PermissionCodeEnum[];
  icon: ReactNode;
}

const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    path: '/admin/users',
    label: 'Quản lý nhân viên',
    requiredPermissions: [PermissionCodeEnum.VIEW_USER_LIST],
    icon: <TeamOutlined />,
  },
  {
    path: '/admin/roles',
    label: 'Vai trò & Phân quyền',
    requiredPermissions: [PermissionCodeEnum.VIEW_ROLE_LIST],
    icon: <SafetyCertificateOutlined />,
  },
  {
    path: '/admin/audit-logs',
    label: 'Nhật ký hệ thống',
    requiredPermissions: [PermissionCodeEnum.VIEW_AUDIT_LOG],
    icon: <FileSearchOutlined />,
  },
  {
    path: '/pos',
    label: 'Màn hình POS',
    requiredPermissions: [],
    icon: <ShopOutlined />,
  },
];

/**
 * Stitch admin shell with 240px RBAC-filtered sidebar, top bar, and main workspace Outlet.
 */
export function AdminLayout() {
  const { user, hasPermission, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);

  const visibleNavItems = useMemo(
    () =>
      ADMIN_NAV_ITEMS.filter((item) =>
        hasPermission(item.requiredPermissions)
      ),
    [hasPermission]
  );

  const currentPageTitle = useMemo(() => {
    const matched = ADMIN_NAV_ITEMS.find((item) =>
      location.pathname.startsWith(item.path)
    );
    return matched?.label ?? 'Quản trị hệ thống';
  }, [location.pathname]);

  const primaryRoleDisplay = user?.roles?.[0]?.displayName ?? 'Nhân viên';

  async function handleLogout(): Promise<void> {
    setIsLoggingOut(true);
    try {
      await logout();
    } catch {
      // Logout failure must never block clearing local session and leaving admin shell
    } finally {
      setIsLoggingOut(false);
      navigate('/login', { replace: true });
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        <div className="border-b border-[#EAE6DF] px-5 py-4">
          <BrandHeaderMark subtitle="Quản trị hệ thống" />
        </div>

        <nav
          aria-label="Điều hướng quản trị"
          className="flex flex-col gap-1.5 p-3"
        >
          {visibleNavItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                [
                  'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-[#63432D] text-white shadow-xs'
                    : 'text-[#5C544D] hover:bg-[#FAF8F5] hover:text-[#2B2118]',
                ].join(' ')
              }
            >
              <span className="text-base">{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="border-t border-[#EAE6DF] p-4">
        <div className="mb-3 rounded-xl bg-[#FAF8F5] px-3.5 py-2.5">
          <div className="truncate text-sm font-semibold text-[#2B2118]">
            {user?.fullName ?? 'Nhân viên'}
          </div>
          <div className="truncate text-xs text-[#6E655E]">
            {primaryRoleDisplay}
          </div>
        </div>
        <Button
          type="default"
          block
          icon={<LogoutOutlined />}
          loading={isLoggingOut}
          onClick={handleLogout}
          className="!rounded-xl !border-[#EAE6DF] !text-[#5C544D] hover:!border-[#63432D] hover:!text-[#63432D]"
        >
          Đăng xuất
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex">
      <aside className="hidden w-[240px] shrink-0 border-r border-[#EAE6DF] bg-white md:flex md:flex-col">
        {sidebarContent}
      </aside>

      <Drawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        placement="left"
        size={240}
        styles={{ body: { padding: 0 } }}
        destroyOnHidden
      >
        {sidebarContent}
      </Drawer>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-[#EAE6DF] bg-white px-4 py-3.5 md:px-6">
          <div className="flex items-center gap-3">
            <Button
              type="text"
              icon={<MenuOutlined />}
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              className="md:!hidden"
            />
            <h1 className="m-0 text-lg font-bold text-[#2B2118]">
              {currentPageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <OnlineStatusBadge isOnline />
            <span className="hidden sm:inline-flex items-center rounded-full border border-[#EAE6DF] bg-[#FAF8F5] px-3 py-1 text-xs font-medium text-[#2B2118]">
              {user?.fullName ?? 'Nhân viên'}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
