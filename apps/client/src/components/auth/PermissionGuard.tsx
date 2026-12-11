import type { ReactNode } from 'react';
import type { PermissionCodeEnum } from '@ipos/shared';
import { useAuth } from '../../contexts/AuthContext';

interface PermissionGuardProps {
  requiredPermissions: PermissionCodeEnum[];
  fallback?: ReactNode;
  children: ReactNode;
}

/**
 * Conditionally renders UI elements when the user holds any required permission.
 */
export function PermissionGuard({
  requiredPermissions,
  fallback = null,
  children,
}: PermissionGuardProps) {
  const { hasPermission } = useAuth();

  if (!hasPermission(requiredPermissions)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
