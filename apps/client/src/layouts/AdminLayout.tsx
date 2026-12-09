import { useEffect, useMemo, useState } from 'react';
import { Drawer } from 'antd';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { MenuIcon, StoreIcon } from '../components/common/LucideIcons';
import { getUserInitials, Sidebar } from '../components/layout/Sidebar';
import { useAuth } from '../contexts/AuthContext';
import { authApi } from '../services/auth.service';

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'nova_pos_sidebar_collapsed';

const ROUTE_PAGE_TITLES: ReadonlyArray<readonly [string, string]> = [
  ['/admin/dashboard', 'Dashboard'],
  ['/pos', 'Staff Order'],
  ['/admin/orders', 'Orders'],
  ['/admin/menu', 'Menu Management'],
  ['/admin/inventory', 'Inventory'],
  ['/admin/recipes', 'Recipe Management'],
  ['/admin/users', 'Employees & Permissions'],
  ['/admin/roles', 'Employees & Permissions'],
  ['/admin/audit-logs', 'Employees & Permissions'],
  ['/admin/shifts', 'Shift Management'],
  ['/admin/cash-flow', 'Cash Flow'],
  ['/admin/reports', 'Reports & Analytics'],
  ['/admin/printers', 'Printers & Devices'],
  ['/admin/settings', 'Settings'],
];

function readInitialCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Shared NOVA POS Warm Café admin shell integrating the single reusable Sidebar
 * (collapsible on desktop, drawer on tablet/mobile), top bar, and workspace Outlet.
 */
export function AdminLayout() {
  const { user, hasPermission, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState<boolean>(readInitialCollapsed);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  useEffect(() => {
    let ignore = false;

    async function checkApiHealth(): Promise<void> {
      try {
        const health = await authApi.getHealth();
        if (!ignore) {
          setIsOnline(health.status === 'ok');
        }
      } catch {
        if (!ignore) {
          setIsOnline(false);
        }
      }
    }

    void checkApiHealth();

    return () => {
      ignore = true;
    };
  }, []);

  const currentPageTitle = useMemo(() => {
    const matched = ROUTE_PAGE_TITLES.find(([prefix]) =>
      location.pathname.startsWith(prefix)
    );
    return matched?.[1] ?? 'NOVA POS';
  }, [location.pathname]);

  const primaryRoleDisplay = user?.roles?.[0]?.displayName ?? 'Nhân viên';
  const userInitials = getUserInitials(user?.fullName);

  function handleToggleCollapse(): void {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors in restricted environments
      }
      return next;
    });
  }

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

  return (
    <div className="min-h-screen w-full flex bg-surface-bg text-on-surface font-body antialiased">
      {/* Desktop Sticky Collapsible Sidebar (268px expanded / 76px collapsed) */}
      <aside
        className={[
          'hidden lg:flex shrink-0 sticky top-0 h-screen border-r border-sidebar-border transition-[width] duration-200 ease-out',
          collapsed ? 'w-[76px]' : 'w-[268px]',
        ].join(' ')}
      >
        <Sidebar
          user={user}
          hasPermission={hasPermission}
          collapsed={collapsed}
          showCollapseToggle
          isLoggingOut={isLoggingOut}
          onToggleCollapse={handleToggleCollapse}
          onConfirmLogout={handleLogout}
        />
      </aside>

      {/* Tablet / Mobile Drawer Sidebar */}
      <Drawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        placement="left"
        size={268}
        closable={false}
        styles={{ body: { padding: 0, backgroundColor: '#3A2519' } }}
        destroyOnHidden
      >
        <Sidebar
          user={user}
          hasPermission={hasPermission}
          collapsed={false}
          showCollapseToggle={false}
          isLoggingOut={isLoggingOut}
          onNavigate={() => setMobileMenuOpen(false)}
          onConfirmLogout={handleLogout}
        />
      </Drawer>

      {/* Right Workspace */}
      <div className="flex-1 min-w-0 min-h-screen flex flex-col">
        {/* Topbar */}
        <header className="w-full h-[72px] shrink-0 bg-surface-bg border-b border-border-default px-4 lg:px-gutter-xl flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              className="lg:hidden inline-flex items-center justify-center p-2 rounded-[8px] bg-surface border border-border-default text-on-surface hover:bg-secondary-surface transition-colors duration-state-change cursor-pointer"
            >
              <MenuIcon className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[8px] bg-surface border border-border-default text-on-surface min-w-0">
              <StoreIcon
                className="w-4 h-4 text-primary shrink-0"
                aria-hidden="true"
              />
              <span className="font-label text-caption text-on-surface truncate">
                NOVA POS
              </span>
              <span className="text-muted-text hidden sm:inline">·</span>
              <span className="font-caption text-caption text-secondary-text truncate hidden sm:inline">
                {currentPageTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-gutter-md shrink-0">
            <div className="inline-flex items-center gap-2 px-gutter-md py-1.5 rounded-full bg-secondary-surface border border-border-default">
              <span
                className={
                  isOnline
                    ? 'w-2 h-2 rounded-full bg-success shrink-0'
                    : 'w-2 h-2 rounded-full bg-danger shrink-0'
                }
                aria-hidden="true"
              />
              <span className="font-label text-caption text-on-surface">
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>

            <div className="flex items-center gap-gutter-sm pl-1 pr-3 py-1 rounded-full bg-surface border border-border-default">
              <div
                aria-hidden="true"
                className="w-7 h-7 rounded-full bg-primary-95 text-primary border border-primary/20 flex items-center justify-center font-label text-label-sm shrink-0"
              >
                {userInitials}
              </div>
              <div className="hidden sm:flex flex-col leading-tight">
                <span className="font-label text-caption text-on-surface max-w-[160px] truncate">
                  {user?.fullName ?? 'Nhân viên'}
                </span>
                <span className="font-caption text-label-sm text-secondary-text max-w-[160px] truncate">
                  {primaryRoleDisplay}
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 w-full px-4 py-5 md:px-7 md:py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
