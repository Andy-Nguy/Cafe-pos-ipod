import { PermissionCodeEnum } from '@ipos/shared';
import { Link } from 'react-router-dom';
import { CoffeeIcon } from '../components/common/LucideIcons';
import { useAuth } from '../contexts/AuthContext';

export interface ModulePlaceholderPageProps {
  title: string;
  section: string;
  description: string;
}

/**
 * Clean Warm Café placeholder view for upcoming Sprint 2+ sidebar modules.
 * Displays zero mock business data and links back to currently active screens.
 */
export function ModulePlaceholderPage({
  title,
  section,
  description,
}: ModulePlaceholderPageProps) {
  const { hasPermission } = useAuth();

  const canViewUsers = hasPermission([PermissionCodeEnum.VIEW_USER_LIST]);
  const canViewRoles = hasPermission([PermissionCodeEnum.VIEW_ROLE_LIST]);
  const canViewAuditLogs = hasPermission([PermissionCodeEnum.VIEW_AUDIT_LOG]);

  return (
    <div className="flex flex-1 items-center justify-center py-10">
      <div className="w-full max-w-lg rounded-md border border-border-default bg-surface p-section text-center shadow-xs">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-md bg-primary-95 text-primary border border-primary/20">
          <CoffeeIcon className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="font-label text-label-sm uppercase tracking-wider text-primary">
          {section}
        </div>
        <h2 className="mt-1 font-page text-page-heading text-on-surface">
          {title}
        </h2>
        <p className="mt-2 font-body text-body-md text-secondary-text">
          {description}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-gutter-sm">
          {canViewUsers && (
            <Link
              to="/admin/users"
              className="rounded-[8px] bg-primary px-gutter-lg py-2 font-label text-caption text-on-primary hover:bg-sidebar-active transition-colors duration-state-change"
            >
              Employees &amp; Permissions
            </Link>
          )}
          {canViewRoles && (
            <Link
              to="/admin/roles"
              className="rounded-[8px] border border-border-default bg-surface-bg px-gutter-lg py-2 font-label text-caption text-on-surface hover:bg-secondary-surface transition-colors duration-state-change"
            >
              Vai trò &amp; Phân quyền
            </Link>
          )}
          {canViewAuditLogs && (
            <Link
              to="/admin/audit-logs"
              className="rounded-[8px] border border-border-default bg-surface-bg px-gutter-lg py-2 font-label text-caption text-on-surface hover:bg-secondary-surface transition-colors duration-state-change"
            >
              Nhật ký hệ thống
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
