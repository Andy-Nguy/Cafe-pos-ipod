import { useMemo, type ReactNode } from 'react';
import { PermissionCodeEnum, type IUserProfile } from '@ipos/shared';
import { Popconfirm, Tooltip } from 'antd';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BarChart2Icon,
  BookOpenIcon,
  BoxesIcon,
  ChefHatIcon,
  ClockIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PrinterIcon,
  ReceiptTextIcon,
  SettingsIcon,
  ShoppingCartIcon,
  UsersIcon,
  WalletIcon,
} from '../common/LucideIcons';

interface SidebarNavItem {
  id: string;
  label: string;
  path: string;
  icon: (className: string) => ReactNode;
  activePathPrefixes?: readonly string[];
  requiredAnyPermissions?: readonly PermissionCodeEnum[];
}

interface SidebarNavGroup {
  id: string;
  title: string;
  items: readonly SidebarNavItem[];
}

export interface SidebarProps {
  user: IUserProfile | null;
  hasPermission: (requiredPermissions: PermissionCodeEnum[]) => boolean;
  collapsed: boolean;
  showCollapseToggle?: boolean;
  isLoggingOut: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  onConfirmLogout: () => Promise<void>;
}

export function getUserInitials(fullName: string | undefined): string {
  if (!fullName) {
    return 'NV';
  }
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'NV';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

/**
 * Shared NOVA POS Sidebar — Modern Minimalism + Warm Café.
 * Features deep coffee-brown surface, bright cream typography, terracotta active accents,
 * collapse/expand mode with tooltips, independent scrolling nav, RBAC visibility,
 * and a fixed account footer with logout confirmation.
 */
export function Sidebar({
  user,
  hasPermission,
  collapsed,
  showCollapseToggle = true,
  isLoggingOut,
  onToggleCollapse,
  onNavigate,
  onConfirmLogout,
}: SidebarProps) {
  const location = useLocation();

  const employeesEntryPath = useMemo(() => {
    if (hasPermission([PermissionCodeEnum.VIEW_USER_LIST])) {
      return '/admin/users';
    }
    if (hasPermission([PermissionCodeEnum.VIEW_ROLE_LIST])) {
      return '/admin/roles';
    }
    if (hasPermission([PermissionCodeEnum.VIEW_AUDIT_LOG])) {
      return '/admin/audit-logs';
    }
    return '/admin/users';
  }, [hasPermission]);

  const navGroups = useMemo<readonly SidebarNavGroup[]>(
    () => [
      {
        id: 'overview',
        title: 'OVERVIEW',
        items: [
          {
            id: 'dashboard',
            label: 'Dashboard',
            path: '/admin/dashboard',
            icon: (cls) => (
              <LayoutDashboardIcon className={cls} aria-hidden="true" />
            ),
          },
          {
            id: 'staff-order',
            label: 'Staff Order',
            path: '/pos',
            activePathPrefixes: ['/pos'],
            icon: (cls) => (
              <ShoppingCartIcon className={cls} aria-hidden="true" />
            ),
          },
          {
            id: 'orders',
            label: 'Orders',
            path: '/admin/orders',
            icon: (cls) => (
              <ReceiptTextIcon className={cls} aria-hidden="true" />
            ),
          },
        ],
      },
      {
        id: 'menu-inventory',
        title: 'MENU & INVENTORY',
        items: [
          {
            id: 'menu-management',
            label: 'Menu Management',
            path: '/admin/menu',
            icon: (cls) => <BookOpenIcon className={cls} aria-hidden="true" />,
          },
          {
            id: 'inventory',
            label: 'Inventory',
            path: '/admin/inventory',
            icon: (cls) => <BoxesIcon className={cls} aria-hidden="true" />,
          },
          {
            id: 'recipe-management',
            label: 'Recipe Management',
            path: '/admin/recipes',
            icon: (cls) => <ChefHatIcon className={cls} aria-hidden="true" />,
          },
        ],
      },
      {
        id: 'management',
        title: 'MANAGEMENT',
        items: [
          {
            id: 'employees-permissions',
            label: 'Employees & Permissions',
            path: employeesEntryPath,
            activePathPrefixes: [
              '/admin/users',
              '/admin/roles',
              '/admin/audit-logs',
            ],
            requiredAnyPermissions: [
              PermissionCodeEnum.VIEW_USER_LIST,
              PermissionCodeEnum.VIEW_ROLE_LIST,
              PermissionCodeEnum.VIEW_AUDIT_LOG,
            ],
            icon: (cls) => <UsersIcon className={cls} aria-hidden="true" />,
          },
          {
            id: 'shift-management',
            label: 'Shift Management',
            path: '/admin/shifts',
            icon: (cls) => <ClockIcon className={cls} aria-hidden="true" />,
          },
          {
            id: 'cash-flow',
            label: 'Cash Flow',
            path: '/admin/cash-flow',
            icon: (cls) => <WalletIcon className={cls} aria-hidden="true" />,
          },
          {
            id: 'reports-analytics',
            label: 'Reports & Analytics',
            path: '/admin/reports',
            icon: (cls) => <BarChart2Icon className={cls} aria-hidden="true" />,
          },
          {
            id: 'printers-devices',
            label: 'Printers & Devices',
            path: '/admin/printers',
            icon: (cls) => <PrinterIcon className={cls} aria-hidden="true" />,
          },
          {
            id: 'settings',
            label: 'Settings',
            path: '/admin/settings',
            icon: (cls) => <SettingsIcon className={cls} aria-hidden="true" />,
          },
        ],
      },
    ],
    [employeesEntryPath]
  );

  const visibleNavGroups = useMemo(
    () =>
      navGroups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => {
            if (
              !item.requiredAnyPermissions ||
              item.requiredAnyPermissions.length === 0
            ) {
              return true;
            }
            return hasPermission([...item.requiredAnyPermissions]);
          }),
        }))
        .filter((group) => group.items.length > 0),
    [navGroups, hasPermission]
  );

  const primaryRoleDisplay = user?.roles?.[0]?.displayName ?? 'Nhân viên';
  const userInitials = getUserInitials(user?.fullName);

  function isNavItemActive(item: SidebarNavItem): boolean {
    if (item.activePathPrefixes && item.activePathPrefixes.length > 0) {
      return item.activePathPrefixes.some((prefix) =>
        location.pathname.startsWith(prefix)
      );
    }
    return location.pathname === item.path;
  }

  return (
    <div className="flex h-full w-full flex-col bg-sidebar-bg text-sidebar-cream select-none">
      {/* Top Fixed Brand Header + Collapse Toggle */}
      <div
        className={[
          'shrink-0 border-b border-sidebar-border',
          collapsed
            ? 'flex flex-col items-center gap-3 px-3 py-4'
            : 'flex items-center justify-between gap-2 px-5 py-4',
        ].join(' ')}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-[10px] bg-terracotta text-sidebar-cream flex items-center justify-center shrink-0">
            <span className="font-page text-section-heading leading-none">
              N
            </span>
          </div>

          {!collapsed && (
            <div className="flex flex-col min-w-0">
              <span className="font-label text-[15px] font-bold tracking-wide text-sidebar-cream leading-tight truncate">
                NOVA POS
              </span>
              <span className="font-label text-[11px] font-semibold uppercase tracking-[0.14em] text-terracotta-bright leading-tight mt-0.5">
                STAFF
              </span>
            </div>
          )}
        </div>

        {showCollapseToggle && onToggleCollapse && (
          <Tooltip
            title={collapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
            placement="right"
          >
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
              aria-expanded={!collapsed}
              className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-sidebar-border bg-sidebar-surface/60 text-sidebar-muted hover:bg-sidebar-surface hover:text-sidebar-cream transition-colors duration-state-change cursor-pointer shrink-0"
            >
              {collapsed ? (
                <PanelLeftOpenIcon className="w-4 h-4" aria-hidden="true" />
              ) : (
                <PanelLeftCloseIcon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </Tooltip>
        )}
      </div>

      {/* Independent Scrollable Navigation */}
      <nav
        aria-label="Điều hướng chính"
        className={[
          'flex-1 min-h-0 overflow-y-auto sidebar-scroll py-4 flex flex-col',
          collapsed ? 'gap-3 px-2.5' : 'gap-5 px-3.5',
        ].join(' ')}
      >
        {visibleNavGroups.map((group, groupIndex) => (
          <div key={group.id} className="flex flex-col gap-1">
            {collapsed ? (
              groupIndex > 0 && (
                <div
                  className="mx-2 mb-1.5 border-t border-sidebar-border"
                  aria-hidden="true"
                />
              )
            ) : (
              <div className="px-3 pb-1 font-label text-[11px] font-semibold uppercase tracking-[0.12em] text-sidebar-muted">
                {group.title}
              </div>
            )}

            <div className="flex flex-col gap-1">
              {group.items.map((item) => {
                const active = isNavItemActive(item);
                const iconClassName = [
                  'w-[18px] h-[18px] shrink-0 transition-colors duration-state-change',
                  active
                    ? 'text-terracotta-bright'
                    : 'text-sidebar-muted group-hover:text-sidebar-cream',
                ].join(' ');

                const linkElement = (
                  <NavLink
                    key={item.id}
                    to={item.path}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    className={[
                      'group relative flex items-center rounded-[10px] transition-colors duration-state-change',
                      collapsed
                        ? 'justify-center px-0 py-2.5'
                        : 'gap-3 px-3 py-2.5',
                      active
                        ? 'bg-terracotta/25 text-sidebar-cream font-semibold border border-terracotta/40'
                        : 'text-sidebar-cream/85 hover:bg-sidebar-surface hover:text-sidebar-cream font-medium border border-transparent',
                    ].join(' ')}
                  >
                    {active && !collapsed && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-terracotta-bright"
                      />
                    )}
                    {item.icon(iconClassName)}
                    {!collapsed && (
                      <span className="truncate text-[13.5px] leading-5">
                        {item.label}
                      </span>
                    )}
                  </NavLink>
                );

                if (collapsed) {
                  return (
                    <Tooltip
                      key={item.id}
                      title={item.label}
                      placement="right"
                      mouseEnterDelay={0.1}
                    >
                      {linkElement}
                    </Tooltip>
                  );
                }

                return linkElement;
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Fixed Account & Logout Footer */}
      <div
        className={[
          'shrink-0 border-t border-sidebar-border bg-sidebar-bg',
          collapsed
            ? 'flex flex-col items-center gap-2.5 px-2.5 py-3.5'
            : 'flex flex-col gap-3 px-4 py-4',
        ].join(' ')}
      >
        {collapsed ? (
          <Tooltip
            title={`${user?.fullName ?? 'Nhân viên'} · ${primaryRoleDisplay}`}
            placement="right"
          >
            <div className="w-9 h-9 rounded-full bg-terracotta/20 text-terracotta-bright border border-terracotta/40 flex items-center justify-center font-label text-caption shrink-0">
              {userInitials}
            </div>
          </Tooltip>
        ) : (
          <div className="flex items-center gap-3 rounded-[10px] bg-sidebar-surface/75 border border-sidebar-border px-3 py-2.5 min-w-0">
            <div
              aria-hidden="true"
              className="w-9 h-9 rounded-full bg-terracotta/20 text-terracotta-bright border border-terracotta/40 flex items-center justify-center font-label text-caption shrink-0"
            >
              {userInitials}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="truncate font-label text-[13px] font-semibold text-sidebar-cream leading-tight">
                {user?.fullName ?? 'Nhân viên'}
              </span>
              <span className="truncate font-caption text-[11.5px] text-sidebar-muted leading-tight mt-0.5">
                {primaryRoleDisplay}
              </span>
            </div>
          </div>
        )}

        <Popconfirm
          title="Đăng xuất khỏi hệ thống?"
          description="Bạn có chắc chắn muốn kết thúc phiên làm việc hiện tại?"
          okText="Đăng xuất"
          cancelText="Hủy"
          placement={collapsed ? 'rightBottom' : 'topRight'}
          okButtonProps={{ danger: true, loading: isLoggingOut }}
          onConfirm={onConfirmLogout}
        >
          {collapsed ? (
            <Tooltip title="Đăng xuất" placement="right">
              <button
                type="button"
                disabled={isLoggingOut}
                aria-label="Đăng xuất"
                className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-sidebar-border bg-sidebar-surface text-sidebar-cream/90 hover:bg-terracotta/25 hover:border-terracotta/40 hover:text-sidebar-cream transition-colors duration-state-change disabled:opacity-60 cursor-pointer"
              >
                <LogOutIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </Tooltip>
          ) : (
            <button
              type="button"
              disabled={isLoggingOut}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-[8px] border border-sidebar-border bg-sidebar-surface text-sidebar-cream/90 hover:bg-terracotta/25 hover:border-terracotta/40 hover:text-sidebar-cream font-label text-[13px] transition-colors duration-state-change disabled:opacity-60 cursor-pointer"
            >
              <LogOutIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isLoggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
            </button>
          )}
        </Popconfirm>
      </div>
    </div>
  );
}
