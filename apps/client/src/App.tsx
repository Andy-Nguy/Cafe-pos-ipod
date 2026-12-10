import { PermissionCodeEnum } from '@ipos/shared';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { HandleRedirect } from './components/auth/HandleRedirect';
import { PermissionProtectedRoute } from './components/auth/PermissionProtectedRoute';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AuthProvider } from './contexts/AuthContext';
import { AdminLayout } from './layouts/AdminLayout';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { DeliveryInfoPage } from './pages/DeliveryInfoPage';
import { ForbiddenPage } from './pages/ForbiddenPage';
import { LoginPage } from './pages/LoginPage';
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage';
import { OrderTypeSelectionPage } from './pages/OrderTypeSelectionPage';
import { PosOrderPage } from './pages/PosOrderPage';
import { RolePermissionPage } from './pages/RolePermissionPage';
import { TableSelectionPage } from './pages/TableSelectionPage';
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

          <Route element={<AdminLayout />}>
            <Route path="/pos" element={<OrderTypeSelectionPage />} />
            <Route path="/pos/tables" element={<TableSelectionPage />} />
            <Route path="/pos/delivery" element={<DeliveryInfoPage />} />
            <Route path="/pos/order" element={<PosOrderPage />} />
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

            {/* Planned Sprint 2+ workspace routes wired cleanly into the shared sidebar */}
            <Route
              path="/admin/dashboard"
              element={
                <ModulePlaceholderPage
                  section="OVERVIEW"
                  title="Dashboard"
                  description="Tổng quan doanh thu, đơn hàng và hiệu suất quán sẽ được mở ở các Sprint tiếp theo."
                />
              }
            />
            <Route
              path="/admin/orders"
              element={
                <ModulePlaceholderPage
                  section="OVERVIEW"
                  title="Orders"
                  description="Quản lý danh sách đơn hàng và lịch sử thanh toán sẽ được triển khai ở Sprint tiếp theo."
                />
              }
            />
            <Route
              path="/admin/menu"
              element={
                <ModulePlaceholderPage
                  section="MENU & INVENTORY"
                  title="Menu Management"
                  description="Quản lý danh mục, món uống, kích cỡ và topping sẽ được triển khai ở Sprint 2."
                />
              }
            />
            <Route
              path="/admin/inventory"
              element={
                <ModulePlaceholderPage
                  section="MENU & INVENTORY"
                  title="Inventory"
                  description="Quản lý tồn kho nguyên liệu và nhập xuất kho sẽ được triển khai ở các Sprint tiếp theo."
                />
              }
            />
            <Route
              path="/admin/recipes"
              element={
                <ModulePlaceholderPage
                  section="MENU & INVENTORY"
                  title="Recipe Management"
                  description="Quản lý định lượng pha chế và trừ kho tự động sẽ được triển khai ở các Sprint tiếp theo."
                />
              }
            />
            <Route
              path="/admin/shifts"
              element={
                <ModulePlaceholderPage
                  section="MANAGEMENT"
                  title="Shift Management"
                  description="Quản lý mở/đóng ca và bàn giao tiền quầy sẽ được triển khai ở các Sprint tiếp theo."
                />
              }
            />
            <Route
              path="/admin/cash-flow"
              element={
                <ModulePlaceholderPage
                  section="MANAGEMENT"
                  title="Cash Flow"
                  description="Theo dõi dòng tiền thu chi cửa hàng sẽ được triển khai ở các Sprint tiếp theo."
                />
              }
            />
            <Route
              path="/admin/reports"
              element={
                <ModulePlaceholderPage
                  section="MANAGEMENT"
                  title="Reports & Analytics"
                  description="Báo cáo doanh thu và phân tích bán hàng sẽ được triển khai ở các Sprint tiếp theo."
                />
              }
            />
            <Route
              path="/admin/printers"
              element={
                <ModulePlaceholderPage
                  section="MANAGEMENT"
                  title="Printers & Devices"
                  description="Cấu hình máy in hóa đơn, máy in tem Bar và thiết bị POS sẽ được triển khai ở các Sprint tiếp theo."
                />
              }
            />
            <Route
              path="/admin/settings"
              element={
                <ModulePlaceholderPage
                  section="MANAGEMENT"
                  title="Settings"
                  description="Cấu hình thông tin cửa hàng và tham số vận hành sẽ được triển khai ở các Sprint tiếp theo."
                />
              }
            />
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
