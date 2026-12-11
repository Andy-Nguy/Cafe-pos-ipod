import { Navigate } from 'react-router-dom';
import { PermissionCodeEnum } from '@ipos/shared';
import { useAuth } from '../../contexts/AuthContext';
import { AuthLoadingScreen } from './AuthLoadingScreen';

const LANDING_ROUTE_PRIORITY: ReadonlyArray<
  readonly [PermissionCodeEnum, string]
> = [
  [PermissionCodeEnum.VIEW_USER_LIST, '/admin/users'],
  [PermissionCodeEnum.VIEW_ROLE_LIST, '/admin/roles'],
  [PermissionCodeEnum.VIEW_AUDIT_LOG, '/admin/audit-logs'],
];

/**
 * Redirects authenticated users from "/" to their highest-priority permitted landing route.
 */
export function HandleRedirect() {
  const { isAuthenticated, isLoading, hasPermission } = useAuth();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const matchedRoute = LANDING_ROUTE_PRIORITY.find(([permission]) =>
    hasPermission([permission])
  );
  const targetPath = matchedRoute?.[1] ?? '/pos';

  return <Navigate to={targetPath} replace />;
}
