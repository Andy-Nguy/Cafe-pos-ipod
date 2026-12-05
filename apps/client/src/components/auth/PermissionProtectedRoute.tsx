import { Navigate, Outlet } from 'react-router-dom';
import type { PermissionCodeEnum } from '@ipos/shared';
import { useAuth } from '../../contexts/AuthContext';
import { AuthLoadingScreen } from './AuthLoadingScreen';

interface PermissionProtectedRouteProps {
  requiredPermissions: PermissionCodeEnum[];
}

/**
 * Route guard enforcing OR-logic against user.permissions; redirects to /403 when unauthorized.
 */
export function PermissionProtectedRoute({
  requiredPermissions,
}: PermissionProtectedRouteProps) {
  const { isLoading, hasPermission } = useAuth();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (!hasPermission(requiredPermissions)) {
    return <Navigate to="/403" replace />;
  }

  return <Outlet />;
}
