import { PermissionCodeEnum } from '@ipos/shared';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { HandleRedirect } from './components/auth/HandleRedirect';
import { PermissionProtectedRoute } from './components/auth/PermissionProtectedRoute';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AuthProvider } from './contexts/AuthContext';
import { AdminLayout } from './layouts/AdminLayout';
import { PosLayout } from './layouts/PosLayout';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { ForbiddenPage } from './pages/ForbiddenPage';
import { LoginPage } from './pages/LoginPage';
import { PosPlaceholderPage } from './pages/PosPlaceholderPage';
import { RolePermissionPage } from './pages/RolePermissionPage';
import { UsersPage } from './pages/UsersPage';

/**
 * Router tree wrapped in AuthProvider, usable with BrowserRouter in prod and MemoryRouter in tests.
 */
export function AppRoutes() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/403" element={<ForbiddenPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<HandleRedirect />} />

          <Route element={<PosLayout />}>
            <Route path="/pos" element={<PosPlaceholderPage />} />
          </Route>

          <Route element={<AdminLayout />}>
            <Route
              element={
                <PermissionProtectedRoute
                  requiredPermissions={[PermissionCodeEnum.VIEW_USER_LIST]}
                />
              }
            >
              <Route path="/admin/users" element={<UsersPage />} />
            </Route>

            <Route
              element={
                <PermissionProtectedRoute
                  requiredPermissions={[PermissionCodeEnum.VIEW_ROLE_LIST]}
                />
              }
            >
              <Route path="/admin/roles" element={<RolePermissionPage />} />
            </Route>

            <Route
              element={
                <PermissionProtectedRoute
                  requiredPermissions={[PermissionCodeEnum.VIEW_AUDIT_LOG]}
                />
              }
            >
              <Route path="/admin/audit-logs" element={<AuditLogsPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}

/**
 * Root application component mounting BrowserRouter.
 */
export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
