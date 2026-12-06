# Thiết kế Nền tảng Dự án & Sprint 1: Authentication, Authorization & RBAC (Cafe POS)

**Ngày:** 2026-12-04  
**Phạm vi:** Dựng khung Nx Monorepo (`ProjectIpod`) + Thiết kế Database, Backend (NestJS), Frontend (React) cho Sprint 0 (Foundation) & Sprint 1 (Auth & RBAC).

---

## 1. Mục tiêu & Bối cảnh (Intent & Why)

Xây dựng hệ thống **Cafe POS** (lấy cảm hứng từ máy iPOS) cho **1 cửa hàng cafe/trà sữa** (bán mang đi & tại quán, thanh toán Tiền mặt/QR, phát hành phiếu Bar & trừ kho định lượng sau khi `PAID`).

Dự án áp dụng chiến lược **Incremental Schema Evolution ("làm tới đâu, cập nhật schema tới đó")**:
- Khởi đầu từ **Sprint 0 (Foundation)** và **Sprint 1 (Authentication, Authorization & RBAC)**.
- Mỗi Sprint tiếp theo (Menu, Order, Payment, Bar/Print, Inventory, Shift, Reports) sẽ bổ sung Entity + TypeORM Migration + Permission enum tương ứng mà không phải thiết kế cứng toàn bộ schema ngay từ đầu.

---

## 2. Mục tiêu, Phi mục tiêu & Anti-goals

### Goals (Mục tiêu)
1. Dựng **Nx Monorepo** chuẩn hóa với TypeScript dùng chung giữa Backend (`apps/service`), Frontend (`apps/client`) và Shared Library (`libs/shared`).
2. Kết hợp **Supabase (Auth + PostgreSQL)** với **Custom NestJS JWT + Stateless Refresh Cookie** (tái sử dụng kiến trúc đã kiểm chứng từ hệ thống HR).
3. Xây dựng **Dynamic Permission-based RBAC** với dữ liệu hiển thị Tiếng Việt thân thiện cho nhân sự Việt Nam, nhưng giữ mã định danh kỹ thuật bằng tiếng Anh không dấu.
4. Đảm bảo toàn bộ các rule bảo mật cốt lõi (`BR-AUTH-01` đến `BR-AUTH-07`): kiểm tra quyền ở Backend, chặn user bị khóa ngay lập tức, chống tự nâng quyền, và ghi `audit_logs`.

### Non-goals (Chưa làm ở giai đoạn này)
- Chưa implement các module nghiệp vụ POS (Menu, Order, Payment, Print Agent, Inventory, Shift) — sẽ làm ở Sprint 2–9.
- Chưa làm đăng nhập nhanh bằng mã PIN tại quầy hay OAuth (Azure/Google); nhân viên đăng nhập bằng Email + Mật khẩu do Admin/Owner cấp.
- Chưa làm đa cửa hàng (multi-tenant / multi-store).

### Anti-goals (Tránh tuyệt đối)
- Không lưu mật khẩu dạng rõ hoặc bảng `hash_password` riêng ở `public.profiles` (ủy quyền hoàn toàn cho Supabase `auth.users`).
- Không lưu `accessToken` trong `localStorage`/`sessionStorage` (chỉ giữ in-memory để chống XSS).
- Không dùng chung 1 `SupabaseClient` cho cả Admin API và `signInWithPassword` (tránh ghi đè session làm mất quyền `service_role`).
- Không dùng tiếng Việt có dấu làm `code` của Role/Permission hoặc tên bảng/cột SQL (tránh lỗi Unicode NFC/NFD và gãy logic khi đổi tên hiển thị).

---

## 3. Ràng buộc & Quyết định Công nghệ

| Hạng mục | Lựa chọn đã chốt | Ghi chú |
|---|---|---|
| Monorepo | **Nx Monorepo** | Cấu trúc `apps/service`, `apps/client`, `libs/shared` |
| Package Manager | **pnpm** | Nhanh, tiết kiệm dung lượng |
| Backend | **NestJS + TypeORM + PostgreSQL (Supabase)** | Quản lý schema theo từng sprint bằng TypeORM Migrations |
| Auth Provider | **Supabase Auth (Admin-Provisioned)** | Admin tạo user qua Admin API; BE tự ký Custom JWT + HttpOnly Refresh Cookie |
| Frontend | **React (Vite) + TypeScript + Ant Design + TailwindCSS** | AntD cho Admin/RBAC/Báo cáo; Tailwind cho màn hình POS cảm ứng (từ Sprint 3) |
| Timezone | Lưu **UTC** ở DB (`timestamptz`), hiển thị **Asia/Ho_Chi_Minh** | Đáp ứng `BR-SYS-01` |

---

## 4. Các Phương án Kiến trúc đã Cân nhắc (Approaches)

1. **Phương án A — `pnpm workspaces` thuần + 1 App React (2 Layout):** Gọn nhẹ, ít boilerplate, nhưng khác cấu trúc Nx của dự án HR.
2. **Phương án B — Nx Monorepo (`apps/service`, `apps/client`, `libs/shared`) + 1 App React (2 Layout):** Giữ nguyên cấu trúc và cách chia sẻ enum/type của dự án HR giúp team quen tay và tái sử dụng pattern nhanh, chỉ cần 1 đầu CORS/Cookie cho Frontend.
3. **Phương án C — Tách 2 Frontend riêng (`admin-web` và `pos-web`):** Tách bạch bundle POS và Admin nhưng phải duy trì 2 bộ Auth Interceptor/CORS ngay từ Sprint 1.

**Quyết định:** Chọn **Phương án B (Nx Monorepo + 1 App React 2 Layout)** theo lựa chọn của bạn.

---

## 5. Thiết kế Chi tiết Sprint 0 & Sprint 1

### 5.1. Cấu trúc Monorepo (`ProjectIpod/`)
```text
ProjectIpod/
├── apps/
│   ├── service/                 # NestJS Backend API
│   │   └── src/
│   │       ├── auth/            # Login, Refresh Cookie, Logout, /auth/me, JwtStrategy
│   │       ├── supabase/        # @Global() SupabaseModule (ADMIN_CLIENT & AUTH_CLIENT)
│   │       ├── users/           # CRUD nhân viên, khóa/mở khóa, reset password, gán role
│   │       ├── roles/           # CRUD Custom Role, phân quyền Role-Permission
│   │       ├── permissions/     # Danh sách Permissions (nhóm theo category Tiếng Việt)
│   │       ├── audit-logs/      # Ghi & xem lịch sử thao tác nhạy cảm
│   │       ├── guards/          # Global JwtAuthGuard & PermissionsGuard
│   │       ├── decorators/      # @Public(), @CheckPermissions()
│   │       ├── database/
│   │       │   ├── entities/    # TypeORM entities
│   │       │   ├── migrations/  # TypeORM migrations (bao gồm SQL trigger Supabase)
│   │       │   └── seeds/       # Idempotent RBAC & Super Admin/Owner seed
│   │       └── main.ts
│   └── client/                  # React + Vite + AntD + TailwindCSS
│       └── src/
│           ├── lib/             # token-store.ts (in-memory)
│           ├── services/        # api.service.ts (Axios + 401 Queue), auth, user, role, audit
│           ├── contexts/        # AuthContext.tsx (silent refresh khi F5)
│           ├── layouts/         # AdminLayout.tsx (AntD), PosLayout.tsx (Tailwind shell)
│           ├── components/auth/ # ProtectedRoute, PermissionProtectedRoute, ActionGuard, HandleRedirect
│           └── pages/           # Login, Users, RolePermission, AuditLogs, PosPlaceholder, 403
├── libs/
│   └── shared/                  # @ipos/shared (Single Source of Truth cho FE & BE)
│       └── src/lib/
│           ├── enums/           # RoleCodeEnum, PermissionCodeEnum, AccountStatusEnum, TokenTypeEnum
│           └── types/           # IJwtPayload, IUserProfile, Role/Permission/Audit DTOs
├── nx.json
├── package.json
└── tsconfig.base.json
```

---

### 5.2. Quy tắc Song ngữ Kỹ thuật — Tiếng Việt trong Database

- **Mã kỹ thuật (ASCII, không dấu, bất biến):** Tên bảng, tên cột, `roles.code`, `permissions.code`, enum trạng thái (`active`, `inactive`).
- **Dữ liệu hiển thị (Tiếng Việt có dấu):** `roles.display_name`, `roles.description`, `permissions.display_name`, `permissions.category`, `permissions.description`, `profiles.full_name`, `audit_logs.summary`.
- **Tạo Custom Role:** Admin nhập tên Tiếng Việt (VD: `"Thu ngân ca tối"`), Backend chuẩn hóa bỏ dấu tiếng Việt để tự sinh `code` (VD: `"thu_ngan_ca_toi"`), kiểm tra trùng lặp trước khi lưu.

---

### 5.3. Database Schema (Sprint 1)

5 bảng nghiệp vụ tại schema `public`, liên kết 1-1 với `auth.users` của Supabase:

1. **`public.profiles`**
   - `id`: `UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` (dùng chung UUID với Supabase Auth, bỏ `auth_user_id` và `hash_password`).
   - `email`: `VARCHAR(255) UNIQUE NOT NULL`
   - `full_name`: `VARCHAR(255) NOT NULL` (Tiếng Việt)
   - `phone`: `VARCHAR(20) NULL`
   - `account_status`: `VARCHAR(20) NOT NULL DEFAULT 'active'` (`'active' | 'inactive'`)
   - `must_change_password`: `BOOLEAN NOT NULL DEFAULT false`
   - `created_at`, `updated_at`, `deleted_at`: `TIMESTAMPTZ`

2. **`public.roles`**
   - `id`: `BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY`
   - `code`: `VARCHAR(100) UNIQUE NOT NULL` (ASCII, VD: `owner`, `cashier`)
   - `display_name`: `VARCHAR(150) NOT NULL` (Tiếng Việt, VD: `Chủ cửa hàng`, `Thu ngân`)
   - `description`: `TEXT NULL` (Tiếng Việt)
   - `is_system`: `BOOLEAN NOT NULL DEFAULT false`
   - `created_at`, `updated_at`: `TIMESTAMPTZ`

3. **`public.permissions`**
   - `id`: `BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY`
   - `code`: `VARCHAR(100) UNIQUE NOT NULL` (khớp `PermissionCodeEnum`)
   - `display_name`: `VARCHAR(150) NOT NULL` (Tiếng Việt)
   - `category`: `VARCHAR(100) NOT NULL` (Tiếng Việt, VD: `Quản lý nhân viên`, `Phân quyền & Vai trò`)
   - `description`: `TEXT NULL`

4. **`public.user_roles`** & **`public.role_permissions`**
   - `user_roles`: `(user_id UUID FK -> profiles.id ON DELETE CASCADE, role_id BIGINT FK -> roles.id ON DELETE CASCADE)`, PK kép `(user_id, role_id)`.
   - `role_permissions`: `(id BIGINT IDENTITY PK, role_id BIGINT FK -> roles.id ON DELETE CASCADE, permission_id BIGINT FK -> permissions.id ON DELETE CASCADE)`, Unique `(role_id, permission_id)`.

5. **`public.audit_logs`** (Đáp ứng `BR-AUTH-07`)
   - `id`: `BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY`
   - `actor_user_id`: `UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL`
   - `action`: `VARCHAR(100) NOT NULL` (VD: `USER_CREATE`, `USER_STATUS_CHANGE`, `ROLE_PERMISSION_UPDATE`, `USER_ROLE_ASSIGN`)
   - `summary`: `TEXT NOT NULL` (Mô tả Tiếng Việt dễ đọc, VD: `"Khóa tài khoản nhân viên Nguyễn Văn A"`)
   - `entity_type`: `VARCHAR(100) NOT NULL` (`profile`, `role`)
   - `entity_id`: `VARCHAR(100) NOT NULL`
   - `before_json`: `JSONB NULL`
   - `after_json`: `JSONB NULL`
   - `ip_address`: `VARCHAR(64) NULL`
   - `created_at`: `TIMESTAMPTZ NOT NULL DEFAULT now()`

**Database Trigger dự phòng:** Tạo `fn_handle_new_supabase_user()` trên `auth.users` (`AFTER INSERT OR UPDATE`) để nếu Admin tạo user trực tiếp từ Supabase Dashboard, hệ thống vẫn tự đồng bộ sang `public.profiles` (mặc định gán role `cashier` nếu user chưa có role).

---

### 5.4. System Roles & Permission Catalog khởi tạo (Sprint 1)

| Role Code | Tên hiển thị (Tiếng Việt) | Mô tả phạm vi |
|---|---|---|
| `super_admin` | Quản trị hệ thống | Toàn quyền kỹ thuật & phân quyền (bootstrap từ env) |
| `owner` | Chủ cửa hàng | Toàn quyền vận hành quán, nhân sự, tài chính, phân quyền |
| `manager` | Quản lý cửa hàng | Quản lý nhân viên (không sửa quyền `super_admin`/`owner`), vận hành |
| `cashier` | Thu ngân | Tạo đơn, thu tiền tại quầy (màn POS) |
| `barista` | Pha chế | Xem/nhận thông tin pha chế (mở rộng ở Sprint 5/P2) |

**Permission Catalog Sprint 1 (`PermissionCodeEnum`):**
- **Nhân viên:** `VIEW_USER_LIST`, `CREATE_USER`, `UPDATE_USER`, `DISABLE_USER`, `RESET_USER_PASSWORD`, `ASSIGN_USER_ROLE`
- **Vai trò & Phân quyền:** `VIEW_ROLE_LIST`, `CREATE_ROLE`, `UPDATE_ROLE`, `DELETE_ROLE`, `ASSIGN_ROLE_PERMISSIONS` (đơn giản hóa: không tách 2 bộ quyền `SYSTEM_ROLE` vs `CUSTOM_ROLE`; cờ `is_system` chỉ dùng để cấm xóa 5 role mặc định, còn gán nhân viên vào vai trò dùng chung `ASSIGN_USER_ROLE`)
- **Nhật ký hệ thống:** `VIEW_AUDIT_LOG`
- *(Ghi chú: Từ Sprint 2–8, các quyền `CREATE_ORDER`, `CONFIRM_QR_PAYMENT`, `VIEW_INVENTORY`, v.v. sẽ được thêm dần vào `PermissionCodeEnum` và tự động upsert qua `seedPermissions()` khi khởi chạy.)*

---

### 5.5. Luồng Authentication & Bảo mật Backend (NestJS)

1. **Dual Supabase Clients (`SupabaseModule`):**
   - `SUPABASE_ADMIN_CLIENT` (`SUPABASE_SERVICE_KEY`, `persistSession: false`, `autoRefreshToken: false`): dùng để tạo/sửa/khóa user (`auth.admin.*`).
   - `SUPABASE_AUTH_CLIENT` (`SUPABASE_ANON_KEY`, `persistSession: false`, `autoRefreshToken: false`): chỉ dùng gọi `signInWithPassword` để xác thực email/password khi login.
2. **Stateless Refresh Cookie:**
   - `POST /api/v1/auth/login`: Verify qua `SUPABASE_AUTH_CLIENT` -> kiểm tra `profiles` (`account_status === 'active'` & `deleted_at IS NULL`) -> trả `accessToken` (1h) trong body + set `HttpOnly` cookie `refreshToken` (7d, `sameSite: isProd ? 'none' : 'strict'`, `secure: isProd`). Trả thông báo lỗi chung (`401`) khi sai email/mật khẩu để không lộ tài khoản tồn tại (`BR-AUTH-01`).
   - `POST /api/v1/auth/refresh`: Đọc cookie `refreshToken` -> verify `JWT_REFRESH_SECRET` & `tokenType === 'refresh'` -> kiểm tra lại `profiles.account_status === 'active'` trong DB -> cấp cặp token mới (Cookie Rotation).
   - `POST /api/v1/auth/logout`: Xóa cookie `refreshToken`.
   - `GET /api/v1/auth/me`: Trả về thông tin profile + `roles[]` + mảng phẳng `permissions[]`.
3. **Global Guards (`APP_GUARD` đăng ký duy nhất ở `AppModule`):**
   - **Tầng 1 (`JwtAuthGuard`):** Bỏ qua route có `@Public()`. Xác thực JWT -> truy vấn DB lấy profile (`account_status === 'active'`) và roles/permissions hiện tại -> gắn vào `req.user`. Không `console.log` token/permissions.
   - **Tầng 2 (`PermissionsGuard`):** Đọc `@CheckPermissions([...])`, đánh giá theo logic `OR` (`Array.some`), thiếu quyền trả `403`.
   - **Tầng 3 (Service Level):**
     - Không cho user tự sửa trạng thái hoặc tự gán role cho chính mình nếu không có quyền quản trị (`BR-AUTH-06`).
     - Không cho user không phải `super_admin` sửa quyền/thành viên của `super_admin` hoặc gán role `super_admin`/`owner` nếu không được phép.
     - Khóa tài khoản cập nhật `account_status = 'inactive'` đồng thời gọi `supabaseAdmin.auth.admin.updateUserById(id, { ban_duration: '876000h' })` để vô hiệu hóa ngay lập tức.
     - Mọi thao tác tạo/sửa/khóa user, đổi mật khẩu, CRUD role, gán role/permission đều chạy trong Transaction và ghi `audit_logs` (tuyệt đối không ghi password/token).

---

### 5.6. API Scope Sprint 1

- **Auth:** `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password`
- **Users:** `GET /users`, `GET /users/:id`, `POST /users`, `PATCH /users/:id`, `PATCH /users/:id/status`, `PUT /users/:id/roles`, `PUT /users/:id/reset-password`
- **Roles & Permissions:** `GET /roles`, `POST /roles`, `PATCH /roles/:id`, `DELETE /roles/:id`, `PUT /roles/:id/permissions`, `PUT /roles/:id/members`, `GET /permissions`
- **Audit Logs:** `GET /audit-logs`

---

### 5.7. Thiết kế Frontend (React + AntD + TailwindCSS)

- **`tokenStore` + `apiClient` (Axios):** `withCredentials: true`, tự gắn `Bearer accessToken` từ RAM, xử lý `401 Queue Pattern` gọi `/auth/refresh` một lần duy nhất khi có nhiều request 401 đồng thời.
- **`AuthContext`:** Silent refresh khi F5 (`refreshToken` -> `/auth/me`), chỉ đọc duy nhất `user?.permissions ?? []`.
- **4 tầng kiểm soát UI:**
  1. `<ProtectedRoute>` & `<PermissionProtectedRoute requiredPermissions={[...]} />` (bỏ hẳn `RoleProtectedRoute`).
  2. `<HandleRedirect />` tại `/`: tự điều hướng theo quyền (VD: người chỉ có quyền POS vào `/pos`, quản trị vào `/admin/users` hoặc Dashboard).
  3. `AdminLayout` (AntD Sidebar lọc menu động theo `permissions`) & `PosLayout` (Tailwind shell sẵn sàng cho Sprint 3).
  4. `<PermissionGuard requiredPermissions={[...]} />` (bọc nút Tạo/Sửa/Khóa/Phân quyền).
- **Màn hình Sprint 1:** Đăng nhập, Quản lý Nhân viên (danh sách, tạo tài khoản, khóa/mở khóa, reset password, gán vai trò), Quản lý Vai trò & Phân quyền (1 danh sách vai trò thống nhất — gắn nhãn Mặc định để khóa nút xóa với `is_system`, ma trận bật/tắt quyền theo nhóm Tiếng Việt), Nhật ký Hệ thống (`audit_logs`), và Trang 403.

---

## 6. Những phần Để lại cho Builder / Implementation Plan

- Chi tiết cấu hình Nx workspace (`nx.json`, `project.json`, Vite proxy cho dev, ESLint/Prettier).
- Chi tiết DTO validation (`class-validator`), Swagger/OpenAPI setup (nếu cần), và cấu trúc file `.env.example`.
- Chi tiết test cases (Unit + Integration tests cho Auth, Guards, Privilege Escalation, Role/Permission CRUD).
- Cập nhật lại bảng Sprint 0/1 trong `Doc/cafe_pos_business_overview_sprint_tracker.html` cho khớp với stack Nx + NestJS + Supabase + AntD/Tailwind.
