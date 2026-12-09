import { PermissionCodeEnum } from '@ipos/shared';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

interface SectionTab {
  path: string;
  label: string;
  requiredPermissions: PermissionCodeEnum[];
}

const SECTION_TABS: readonly SectionTab[] = [
  {
    path: '/admin/users',
    label: 'Danh sách nhân viên',
    requiredPermissions: [PermissionCodeEnum.VIEW_USER_LIST],
  },
  {
    path: '/admin/roles',
    label: 'Vai trò & Phân quyền',
    requiredPermissions: [PermissionCodeEnum.VIEW_ROLE_LIST],
  },
  {
    path: '/admin/audit-logs',
    label: 'Nhật ký hệ thống',
    requiredPermissions: [PermissionCodeEnum.VIEW_AUDIT_LOG],
  },
];

/**
 * Shared Warm Café sub-navigation bar for switching between Users, Roles & Permissions,
 * and Audit Logs inside the Employees & Permissions section.
 */
export function EmployeesSectionTabs() {
  const { hasPermission } = useAuth();

  const visibleTabs = SECTION_TABS.filter((tab) =>
    hasPermission(tab.requiredPermissions)
  );

  if (visibleTabs.length <= 1) {
    return null;
  }

  return (
    <div
      role="tablist"
      aria-label="Phân mục nhân sự và phân quyền"
      className="inline-flex flex-wrap items-center gap-1 rounded-[8px] border border-border-default bg-secondary-surface p-1"
    >
      {visibleTabs.map((tab) => (
        <NavLink
          key={tab.path}
          to={tab.path}
          className={({ isActive }) =>
            [
              'rounded-[6px] px-3 py-1.5 font-label text-caption transition-colors duration-state-change whitespace-nowrap',
              isActive
                ? 'bg-surface text-primary shadow-xs border border-border-default'
                : 'text-secondary-text hover:text-on-surface',
            ].join(' ')
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </div>
  );
}
