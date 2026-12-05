import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { AuthLoadingScreen } from './AuthLoadingScreen';

/**
 * Route guard that ensures the user is authenticated before rendering child routes.
 */
export function ProtectedRoute() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated || user?.mustChangePassword) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
