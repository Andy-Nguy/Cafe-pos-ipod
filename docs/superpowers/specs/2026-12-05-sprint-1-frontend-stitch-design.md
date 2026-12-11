# Thiết kế Frontend Sprint 1 — Phong cách Stitch (NOVA POS / Cafe POS)

**Ngày:** 2026-12-05  
**Tham chiếu gốc:** `docs/superpowers/specs/2026-12-04-foundation-auth-rbac-design.md` & 2 màn hình thiết kế từ Stitch (*Đăng nhập nhân viên*, *Phân quyền RBAC*).

---

## 1. Kiến trúc Styling: Ant Design + TailwindCSS (Phân vai rõ ràng)

Không ép Tailwind đè CSS phức tạp lên AntD, cũng không lạm dụng component layout nặng của AntD. Hai thư viện chia việc rành mạch:

- **Ant Design (`antd` + `ConfigProvider` theme token):**
  - Đảm nhận **toàn bộ control tương tác & form nghiệp vụ**: `Form`, `Input`, `Input.Password`, `Button`, `Switch`, `Table`, `Modal`, `Select`, `Tag`, `Badge`, `Popconfirm`, `Tooltip`, `Spin`, `Empty`, `App` (`message`/`notification`).
  - Cấu hình `ConfigProvider` (`locale={viVN}`) với bảng màu Stitch ngay tại gốc (`main.tsx`):
    - `colorPrimary`: `#63432D` (nâu espresso chủ đạo)
    - `colorBgLayout`: `#FAF8F5` (nền kem ấm)
    - `colorBgContainer`: `#FFFFFF`
    - `colorBorder`: `#EAE6DF`
    - `borderRadius`: `10`
- **TailwindCSS v4 (`@import "tailwindcss";`):**
  - Đảm nhận **toàn bộ khung bố cục, spacing, typography, shell & visual polish** theo Stitch:
    - Màn hình Login toàn trang (header brand + badge `● Online`, card đăng nhập bo góc, footer).
    - Khung `AdminLayout` (sidebar trắng 240px, active item pill `#63432D` chữ trắng, user card ở đáy sidebar, header topbar với pill `● Online` + badge nhân viên).
    - Khung 2 cột của trang `Vai trò & Quyền hạn` (cột trái danh sách role tint `#FCEEE8` + pill `Hệ thống`; cột phải thanh công cụ + nhóm card quyền bo góc).
    - Khung `PosLayout` tối giản cho Sprint 1 (`PosPlaceholderPage`).

---

## 2. Chuẩn Code Sạch Theo Tài liệu Chính thức React 19 & React Router v7

1. **React 19 Context (`AuthContext`):**
   - Dùng trực tiếp `<AuthContext value={value}>` (chuẩn React 19 thay `<AuthContext.Provider>`).
   - Khởi tạo `createContext<AuthContextValue | null>(null)` và bọc qua custom hook `useAuth()` ném lỗi rõ ràng nếu dùng ngoài Provider.
2. **Quản lý Effect an toàn (You Might Not Need an Effect):**
   - Mọi state dẫn xuất (như danh sách quyền đã lọc theo ô tìm kiếm, số lượng quyền đang bật `X/Y`, nhóm quyền theo `category`, `hasUnsavedChanges`) **tính trực tiếp lúc render hoặc dùng `useMemo`**, tuyệt đối không dùng `useEffect` + `setState` đồng bộ lại state.
   - Mọi `useEffect` fetch dữ liệu (silent refresh khi F5, load users/roles/audit logs) phải dùng biến cleanup `let ignore = false` (hoặc `AbortController`) để tránh race condition và hoạt động an toàn dưới `<StrictMode>`.
3. **React Router v7 (`BrowserRouter`, `Routes`, `Outlet`, `Navigate`, `useLocation`):**
   - `<ProtectedRoute />` bảo vệ bằng `<Outlet />`, lưu `state={{ from: location }}` khi chuyển về `/login`.
   - `<PermissionProtectedRoute requiredPermissions={[...]} />` kiểm tra duy nhất `user?.permissions ?? []` (OR-logic), thiếu quyền hiển thị `ForbiddenPage` (`/403`). Bỏ hẳn `RoleProtectedRoute`.
   - `<HandleRedirect />` tại `/`: tự điều hướng theo quyền hiệu lực đầu tiên (`/admin/users` → `/admin/roles` → `/admin/audit-logs` → `/pos`).

---

## 3. Phạm vi Màn hình (Bám sát Sprint 1 — Không thêm tính năng giả)

Mockup Stitch minh họa nhiều module tương lai (`Table Management`, `Orders`, `Payments`, `Kho`, `Báo cáo`), nhưng Sprint 1 **chỉ hiển thị các màn hình thật của Sprint 1**:

1. **Đăng nhập (`/login` — theo Stitch Ảnh 1):**
   - Header: Logo `NOVA POS · Cafe POS` + trạng thái `● Online` (lấy live từ `/api/v1/health` hoặc trạng thái kết nối).
   - Card giữa trang: Email + Mật khẩu + nút `Đăng nhập` màu `#63432D`.
   - Nếu đăng nhập thành công mà `user.mustChangePassword === true`: mở Modal bắt buộc đổi mật khẩu ngay (gọi `POST /api/v1/auth/change-password`) trước khi vào trang chính.
2. **Phân quyền RBAC (`/admin/roles` — theo Stitch Ảnh 2):**
   - Giao diện 2 cột: Cột trái `VAI TRÒ — N` (hiển thị role, tag `Hệ thống` cho `isSystem === true`); Cột phải chi tiết role đang chọn (`Thành viên (N)`, `+ Tạo vai trò`, `Tìm kiếm quyền...`, nút `Lưu`), các card nhóm quyền (`Quản lý nhân viên`, `Vai trò & Phân quyền`, `Nhật ký hệ thống`) với `Switch` bật/tắt của AntD.
   - Modal tạo/sửa vai trò, nút Xóa chỉ hiện với role không phải `isSystem`, Modal xem/gán thành viên của role.
3. **Quản lý nhân viên (`/admin/users`):**
   - Đồng bộ theme kem ấm / nâu espresso: bảng AntD danh sách nhân viên, tìm kiếm/lọc, Modal tạo tài khoản (gán role mặc định), khóa/mở khóa tài khoản, reset mật khẩu, gán vai trò.
4. **Nhật ký hệ thống (`/admin/audit-logs`):**
   - Bảng AntD phân trang, lọc theo `action`/`entityType`, xem chi tiết `beforeJson`/`afterJson`.
5. **Màn hình POS tạm (`/pos`) & Trang `/403`:**
   - `/pos` hiển thị trạng thái chờ *"Màn hình bán hàng POS sẽ được mở ở Sprint 3"* kèm nút đăng xuất / chuyển trang quản trị (nếu có quyền).

---

## 4. Lưu ý đồng bộ với Backend hiện tại

- Các API `/api/v1/auth/*`, `/api/v1/audit-logs`, `/api/v1/health` đã chạy thật ở Backend (`feature/implement-authetiation`).
- Các API `/api/v1/users/*`, `/api/v1/roles/*`, `/api/v1/permissions` thuộc **Tasks 6–7** của Backend (chưa implement). Frontend sẽ viết sẵn `users.service.ts` và `roles.service.ts` đúng contract `@ipos/shared`, kèm xử lý trạng thái lỗi thân thiện trên UI (và unit/component tests mock service tầng HTTP/Axios để kiểm chứng đầy đủ).
