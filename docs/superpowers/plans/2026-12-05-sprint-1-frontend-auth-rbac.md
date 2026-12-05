# Sprint 1 Frontend (Stitch UI + React 19 + AntD + Tailwind) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the clean, Stitch-styled Sprint 1 Frontend (`apps/client`) implementing Authentication, 4-layer RBAC UI, Users, Roles & Permissions, and Audit Logs using React 19, Ant Design 6, and TailwindCSS 4.

**Architecture:** `tokenStore` keeps `accessToken` strictly in RAM; Axios `apiClient` attaches Bearer tokens and handles concurrent `401` responses with a single-flight `POST /api/v1/auth/refresh` queue. `AuthContext` uses React 19 `<AuthContext value={...}>`, `StrictMode`-safe `ignore` cleanup, and derived state during render (no effect-driven state syncing). Ant Design `ConfigProvider` enforces the Stitch warm-espresso palette (`#63432D`, `#FAF8F5`) for interactive controls while Tailwind handles layout shells and responsive grids.

**Tech Stack:** React 19, Vite 8, TypeScript, React Router v7, Ant Design 6, `@ant-design/icons`, TailwindCSS 4, Axios, Vitest + `@testing-library/react` + `@testing-library/jest-dom` + `jsdom`.

**Spec:** `docs/superpowers/specs/2026-12-05-sprint-1-frontend-stitch-design.md` (extending `docs/superpowers/specs/2026-12-04-foundation-auth-rbac-design.md`)

## Global Constraints

- `accessToken` MUST live ONLY in RAM (`tokenStore`), NEVER in `localStorage` or `sessionStorage`; `apiClient` MUST set `withCredentials: true`.
- Frontend MUST read permissions strictly from `user?.permissions ?? []`; NO `RoleProtectedRoute` or role-name hardcoding for authorization.
- NEVER log passwords or tokens in `console.*`.
- Use React 19 `<AuthContext value={...}>` (not `.Provider`), `let ignore = false` cleanup in `useEffect` async loaders, and compute derived values (filtered permissions, counts, `dirty` state) during render rather than syncing via `useEffect`.
- Keep Stitch visual theme (`#FAF8F5` warm cream background, `#63432D` espresso primary, `#FCEEE8` active-role highlight, `#EAE6DF` subtle borders) and Vietnamese UI labels; do NOT add fake Sprint 2+ business screens (Table Management, Orders, Payments, Inventory).
- All DTOs/enums come from `@ipos/shared` (`PermissionCodeEnum`, `RoleCodeEnum`, `AccountStatusEnum`, `IUserProfile`, `IRoleDetail`, `IPermissionInfo`, `IAuditLogItem`, `IPaginatedResponse`, etc.).

## Review Focus

- **401 concurrent refresh queue:** Two parallel requests returning `401` trigger `POST /api/v1/auth/refresh` ONCE, update `tokenStore`, and replay all queued requests; refresh failure clears `tokenStore` and rejects without infinite loop on `/auth/refresh` or `/auth/login`.
- **Silent refresh under StrictMode:** `AuthContext` mounts under `<StrictMode>`, calls `/auth/refresh` cleanly without setting stale state if unmounted (`ignore = true`), and transitions `isLoading` from `true` to `false` even on 401 unauthenticated boot.
- **Permission gate accuracy:** `<PermissionProtectedRoute>` and `<PermissionGuard>` allow when `user.permissions` contains ANY of `requiredPermissions` (OR-logic matching Backend `PermissionsGuard`), reject empty/missing permissions cleanly, and `<HandleRedirect />` routes to the first permitted page.
- **RBAC dirty-state & search filtering without effects:** Searching permissions in `RolePermissionPage` filters visible items without losing pending toggle changes in `selectedCodes`, and `isSystem` roles hide/disable the Delete action while still allowing permission toggles when user holds `ASSIGN_ROLE_PERMISSIONS`.
- **Forced `mustChangePassword` flow:** After login, if `user.mustChangePassword === true`, `LoginPage` opens the Change Password modal before redirecting into the app.

---

### Task 1: Frontend Test Setup, Stitch AntD Theme & Shared Auth Infrastructure (`tokenStore`, `apiClient`, Services)

**Files:**
- Modify: `package.json` (devDependencies: `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`)
- Create: `apps/client/vitest.config.ts`
- Create: `apps/client/src/test/setup.ts`
- Modify: `vitest.config.ts` (add `apps/client/vitest.config.ts` to `test.projects`)
- Modify: `apps/client/project.json` (add `test` target)
- Modify: `apps/client/src/main.tsx` (Stitch `ConfigProvider` theme tokens `#63432D`, `#FAF8F5`, `#EAE6DF`, `App` antd wrapper)
- Modify: `apps/client/src/index.css` (Tailwind v4 + warm cream base body styles)
- Create: `apps/client/src/lib/token-store.ts`
- Create: `apps/client/src/services/api.service.ts`
- Create: `apps/client/src/services/auth.service.ts`
- Create: `apps/client/src/services/users.service.ts`
- Create: `apps/client/src/services/roles.service.ts`
- Create: `apps/client/src/services/audit-logs.service.ts`
- Test: `apps/client/src/services/api.service.spec.ts`

**Interfaces:**
- Consumes: `@ipos/shared` (`IUserProfile`, `ICreateUserDto`, `IUpdateUserDto`, `ICreateRoleDto`, `IUpdateRoleDto`, `IRoleDetail`, `IPermissionInfo`, `IAuditLogItem`, `IPaginatedResponse`, `AccountStatusEnum`).
- Produces: `tokenStore` (`getAccessToken`, `setAccessToken`, `clear`), `apiClient`, `authApi` (`login`, `refresh`, `logout`, `getMe`, `changePassword`), `usersApi`, `rolesApi`, `auditLogsApi`.

- [ ] **Step 1: Install frontend test dependencies and configure `apps/client/vitest.config.ts`, root `vitest.config.ts`, `apps/client/project.json`, and `apps/client/src/test/setup.ts`**

Install `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom` as devDependencies. Configure `jsdom` environment and `@ipos/shared` alias in `apps/client/vitest.config.ts`.

- [ ] **Step 2: Write failing tests in `apps/client/src/services/api.service.spec.ts`**

Cover:
1. Attaches `Authorization: Bearer <token>` from `tokenStore` on outgoing requests.
2. Does NOT store tokens in `localStorage` or `sessionStorage`.
3. When two concurrent requests receive `401`, `POST /api/v1/auth/refresh` is called ONCE, `tokenStore` is updated with the returned `accessToken`, and both queued requests replay with the new `Authorization` header.
4. When `/auth/refresh` fails (or the failing URL is `/auth/refresh` or `/auth/login`), `tokenStore.clear()` is called and does NOT loop.

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run apps/client/src/services/api.service.spec.ts`
Expected: FAIL (modules not found)

- [ ] **Step 4: Implement Stitch theme in `main.tsx`/`index.css`, `token-store.ts`, `api.service.ts`, and all 4 service modules**

Use `axios.create({ baseURL: '/api/v1', withCredentials: true })` for `apiClient`, and call raw `axios.post('/api/v1/auth/refresh', {}, { withCredentials: true })` (or a dedicated refresh helper) inside the 401 interceptor to avoid interceptor recursion.

- [ ] **Step 5: Run tests and typecheck to verify pass**

Run: `npx vitest run apps/client/src/services/api.service.spec.ts && CI=true NX_DAEMON=false NX_ISOLATE_PLUGINS=false npx nx run-many -t typecheck -p shared client --output-style=static`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json vitest.config.ts apps/client/vitest.config.ts apps/client/project.json apps/client/src/test apps/client/src/main.tsx apps/client/src/index.css apps/client/src/lib apps/client/src/services
git commit -m "feat(client): add Stitch AntD theme, Vitest RTL setup, tokenStore, 401 refresh queue, and API services"
```

---

### Task 2: `AuthContext` & 4-Layer RBAC Components (`ProtectedRoute`, `PermissionProtectedRoute`, `PermissionGuard`, `HandleRedirect`)

**Files:**
- Create: `apps/client/src/contexts/AuthContext.tsx`
- Create: `apps/client/src/components/auth/ProtectedRoute.tsx`
- Create: `apps/client/src/components/auth/PermissionProtectedRoute.tsx`
- Create: `apps/client/src/components/auth/PermissionGuard.tsx`
- Create: `apps/client/src/components/auth/HandleRedirect.tsx`
- Test: `apps/client/src/components/auth/auth-guards.spec.tsx`

**Interfaces:**
- Consumes: `tokenStore`, `authApi`, `@ipos/shared` (`IUserProfile`, `PermissionCodeEnum`).
- Produces: `AuthProvider`, `useAuth()` (`user`, `isAuthenticated`, `isLoading`, `hasPermission`, `login`, `logout`, `refreshProfile`, `setSession`), `<ProtectedRoute />`, `<PermissionProtectedRoute requiredPermissions={[...]} />`, `<PermissionGuard requiredPermissions={[...]} fallback={...} />`, `<HandleRedirect />`.

- [ ] **Step 1: Write failing tests in `apps/client/src/components/auth/auth-guards.spec.tsx`**

Cover:
1. `AuthProvider`: runs silent refresh on mount under `<StrictMode>`, updates `user` and `isLoading = false`, and handles failed refresh cleanly (`user = null`, `isLoading = false`).
2. `ProtectedRoute`: shows loading spinner while `isLoading`, redirects to `/login` when unauthenticated (preserving `location`), renders `<Outlet />` when authenticated.
3. `PermissionProtectedRoute`: checks `user?.permissions ?? []` with OR-logic; renders `<Outlet />` when user has at least 1 required permission, navigates/renders `/403` when missing.
4. `PermissionGuard`: renders `children` if user has ANY required permission, otherwise renders `fallback` (`null` by default).
5. `HandleRedirect`: redirects to `/admin/users` if `VIEW_USER_LIST`, else `/admin/roles` if `VIEW_ROLE_LIST`, else `/admin/audit-logs` if `VIEW_AUDIT_LOG`, else `/pos`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/client/src/components/auth/auth-guards.spec.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `AuthContext.tsx` and the 4 RBAC route/UI components**

Use React 19 `<AuthContext value={value}>`, `let ignore = false` cleanup in mount silent-refresh `useEffect`, and `useMemo` for the context value.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run apps/client/src/components/auth/auth-guards.spec.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/client/src/contexts apps/client/src/components/auth
git commit -m "feat(client): add React 19 AuthContext and 4-layer permission guards"
```

---

### Task 3: Stitch Layouts (`AdminLayout`, `PosLayout`) & Auth Pages (`LoginPage`, `ForbiddenPage`, `PosPlaceholderPage`)

**Files:**
- Create: `apps/client/src/components/common/BrandHeaderMark.tsx` (shared coffee icon + `NOVA POS` / `Cafe POS` mark & `● Online` pill)
- Create: `apps/client/src/layouts/AdminLayout.tsx`
- Create: `apps/client/src/layouts/PosLayout.tsx`
- Create: `apps/client/src/pages/LoginPage.tsx`
- Create: `apps/client/src/pages/ForbiddenPage.tsx`
- Create: `apps/client/src/pages/PosPlaceholderPage.tsx`
- Test: `apps/client/src/pages/LoginPage.spec.tsx`

**Interfaces:**
- Consumes: `useAuth()`, `authApi.changePassword`, `BrandHeaderMark`, `@ipos/shared` (`PermissionCodeEnum`).
- Produces: `AdminLayout` (dynamic sidebar filtered strictly by `user.permissions`), `PosLayout`, `LoginPage` (Stitch warm-cream layout + AntD Form + `mustChangePassword` modal), `ForbiddenPage`, `PosPlaceholderPage`.

- [ ] **Step 1: Write failing tests in `apps/client/src/pages/LoginPage.spec.tsx`**

Cover:
1. Renders Stitch login form (`Đăng nhập nhân viên`, Email & Mật khẩu fields, `Đăng nhập` button) and submits credentials via `login()`.
2. Displays API error message gracefully on `401`/`403` without storing tokens in `localStorage`.
3. When `login()` resolves with `user.mustChangePassword === true`, opens the forced Change Password modal instead of redirecting immediately, calls `authApi.changePassword` on submit, and redirects after completion.
4. `AdminLayout` renders only sidebar links matching `user.permissions` (`VIEW_USER_LIST`, `VIEW_ROLE_LIST`, `VIEW_AUDIT_LOG`) plus POS shortcut.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/client/src/pages/LoginPage.spec.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `BrandHeaderMark.tsx`, `AdminLayout.tsx`, `PosLayout.tsx`, `LoginPage.tsx`, `ForbiddenPage.tsx`, and `PosPlaceholderPage.tsx`**

Follow Stitch Ảnh 1 (`#FAF8F5` background, centered white card, `#63432D` primary CTA, top bar with `● Online` pill, footer) and Stitch Ảnh 2 sidebar (`240px` white sidebar, `#63432D` active pill, bottom user summary + logout button).

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run apps/client/src/pages/LoginPage.spec.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/client/src/components/common apps/client/src/layouts apps/client/src/pages/LoginPage.tsx apps/client/src/pages/LoginPage.spec.tsx apps/client/src/pages/ForbiddenPage.tsx apps/client/src/pages/PosPlaceholderPage.tsx
git commit -m "feat(client): add Stitch-styled Login, AdminLayout, PosLayout, and 403 pages"
```

---

### Task 4: RBAC, Users & Audit Logs Pages + Router Wiring & Full Verification

**Files:**
- Create: `apps/client/src/pages/RolePermissionPage.tsx` (Stitch Ảnh 2: 2-column role list + category permission switch matrix + search + dirty `Lưu` button + create/edit/delete role modals + member preview/assign modal)
- Create: `apps/client/src/pages/UsersPage.tsx` (AntD Table, create user modal, edit user modal, status toggle with Popconfirm, reset password modal, assign roles modal)
- Create: `apps/client/src/pages/AuditLogsPage.tsx` (AntD Table with action/entityType filters, pagination, JSON diff modal)
- Modify: `apps/client/src/App.tsx` (wire `<BrowserRouter>` + `<AuthProvider>` + `<Routes>` with `ProtectedRoute`, `PermissionProtectedRoute`, `HandleRedirect`)
- Test: `apps/client/src/pages/RolePermissionPage.spec.tsx`

**Interfaces:**
- Consumes: `rolesApi`, `usersApi`, `auditLogsApi`, `useAuth()`, `<PermissionGuard>`, `<AdminLayout>`, `<PosLayout>`, `<ProtectedRoute>`, `<PermissionProtectedRoute>`, `<HandleRedirect>`.
- Produces: Complete Sprint 1 Frontend application routed in `App.tsx`.

- [ ] **Step 1: Write failing tests in `apps/client/src/pages/RolePermissionPage.spec.tsx`**

Cover:
1. Renders roles in left panel (`Hệ thống` badge on `isSystem` roles), selects first role by default, groups permissions by Vietnamese `category` with `X/Y` counters, and hides Delete button for `isSystem` roles.
2. Searching permissions filters visible rows WITHOUT losing pending toggle changes in `selectedCodes`, enables `Lưu` only when `hasUnsavedChanges` is true, and calls `rolesApi.assignPermissions(roleId, codes)` on save.
3. Respects `<PermissionGuard>`: hides `+ Tạo vai trò` when lacking `CREATE_ROLE`, disables switches when lacking `ASSIGN_ROLE_PERMISSIONS`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/client/src/pages/RolePermissionPage.spec.tsx`
Expected: FAIL

- [ ] **Step 3: Implement `RolePermissionPage.tsx`, `UsersPage.tsx`, `AuditLogsPage.tsx`, and wire routes in `App.tsx`**

Compute grouped permissions, search-filtered permissions, `X/Y` active counts, and `hasUnsavedChanges` via `useMemo` during render (zero effect-driven derived state). Use `let ignore = false` cleanup inside data-loading effects.

- [ ] **Step 4: Run full test suite (BE + FE), typecheck, and build**

Run: `npx vitest run && CI=true NX_DAEMON=false NX_ISOLATE_PLUGINS=false npx nx run-many -t typecheck -p shared service client --output-style=static && CI=true NX_DAEMON=false NX_ISOLATE_PLUGINS=false npx nx run-many -t build -p service client --output-style=static`
Expected: All test files, typechecks, and production builds PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/client/src/pages/RolePermissionPage.tsx apps/client/src/pages/RolePermissionPage.spec.tsx apps/client/src/pages/UsersPage.tsx apps/client/src/pages/AuditLogsPage.tsx apps/client/src/App.tsx
git commit -m "feat(client): add Stitch RBAC matrix, Users, AuditLogs pages and router wiring"
```

---

## Self-Review Checklist
- Matches both Stitch screenshots visually (`#FAF8F5` cream, `#63432D` espresso brown, top bar `● Online`, Login card, Admin sidebar + 2-column RBAC switch matrix) while strictly scoping functional modules to Sprint 1 (no fake Orders/Tables/Inventory screens).
- Follows React 19 & React Router v7 official patterns retrieved via Context7 (`<AuthContext value={...}>`, `let ignore = false` effect cleanup, derived state during render, `<Outlet />` + `<Navigate>` guards).
- Covers all 5 Review Focus items with automated Vitest + RTL tests.
