# Sprint 1: Authentication, Authorization & RBAC Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the complete Authentication, Authorization, and Vietnamese-localized RBAC foundation for Cafe POS (NestJS + Supabase Auth/PostgreSQL + React/AntD/Tailwind) following the approved architecture spec.

**Architecture:** Dual-client Supabase integration (`SUPABASE_ADMIN_CLIENT` for provisioning/banning, `SUPABASE_AUTH_CLIENT` for password verification) paired with custom NestJS JWT (`accessToken` in-memory + `refreshToken` HttpOnly cookie with rotation). Authorization uses global `JwtAuthGuard` (DB-backed permission loading + `token_version` & `account_status` check) and `PermissionsGuard` (`@CheckPermissions` OR-logic), plus service-level role hierarchy checks and `audit_logs`.

**Tech Stack:** Nx Monorepo, NestJS 11, TypeORM 0.3, PostgreSQL (Supabase), `@supabase/supabase-js`, React 19, Vite, Ant Design 6, TailwindCSS 4, Vitest + `@nestjs/testing`.

**Spec:** `docs/superpowers/specs/2026-12-04-foundation-auth-rbac-design.md`

## Global Constraints

- Technical identifiers (`roles.code`, `permissions.code`, SQL table/column names, `account_status` `'active'|'inactive'`) MUST be ASCII without Vietnamese diacritics; human-facing labels (`display_name`, `description`, `category`, `full_name`, `audit_logs.summary`) MUST be Vietnamese.
- `public.profiles.id` MUST equal `auth.users.id` (`UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`); no `hash_password`, `auth_user_id`, or `azure_oid` columns.
- `accessToken` MUST only live in RAM (`tokenStore`), NEVER in `localStorage` or `sessionStorage`; `refreshToken` MUST be an `HttpOnly` cookie.
- NEVER log passwords, access tokens, or refresh tokens in `console`, NestJS `Logger`, or `audit_logs`.
- Register `JwtAuthGuard` then `PermissionsGuard` as `APP_GUARD` in `AppModule` only (no duplicate registration).
- Frontend reads permissions strictly from `user?.permissions ?? []`; no legacy `RoleProtectedRoute`.
- All DB schema changes go into daily SQL files in `database/` (`synchronize: false`).

## Review Focus

- **Privilege escalation:** A `manager` calling `PATCH /users/:id/status`, `PUT /users/:id/roles`, or `PUT /users/:id/reset-password` targeting an `owner` or `super_admin`, or a user attempting to assign roles to themselves without `ASSIGN_USER_ROLE` -> MUST throw `403 ForbiddenException`.
- **Immediate session revocation:** A disabled user (`account_status = 'inactive'`) or a user whose password was reset/changed (`token_version` incremented) calling `/auth/refresh` or any protected endpoint with a previously valid token -> MUST fail with `401/403`.
- **Custom role slug collision & deletion guard:** Creating a custom role with Vietnamese diacritics (e.g. `"Thu ngân ca tối"` -> `thu_ngan_ca_toi`) when that code already exists -> MUST throw `409 ConflictException`; deleting a system role or a custom role that still has assigned users -> MUST throw `400/409`.
- **Orphaned Supabase user rollback:** `POST /users` succeeds in `supabaseAdmin.auth.admin.createUser` but fails during DB transaction -> MUST call `supabaseAdmin.auth.admin.deleteUser(authUser.id)` before rethrowing.
- **401 concurrent refresh queue:** Multiple parallel API requests returning `401` on Frontend -> Axios interceptor MUST issue only ONE `POST /auth/refresh` call and replay all queued requests with the new `accessToken`.

---

### Task 1: Daily SQL Schema (`database/`) & Shared Types (`libs/shared`)

**Files:**
- Create: `database/2026-12-04_01_init_auth_rbac.sql`
- Create: `apps/service/src/database/entities/profile.entity.ts`
- Create: `apps/service/src/database/entities/role.entity.ts`
- Create: `apps/service/src/database/entities/permission.entity.ts`
- Create: `apps/service/src/database/entities/user-role.entity.ts`
- Create: `apps/service/src/database/entities/role-permission.entity.ts`
- Create: `apps/service/src/database/entities/audit-log.entity.ts`
- Create: `apps/service/src/database/entities/index.ts`
- Modify: `libs/shared/src/lib/types/auth.types.ts`

**Interfaces:**
- Produces: TypeORM entities (`ProfileEntity`, `RoleEntity`, `PermissionEntity`, `UserRoleEntity`, `RolePermissionEntity`, `AuditLogEntity`) and shared DTOs (`ICreateUserDto`, `IUpdateUserDto`, `ICreateRoleDto`, `IUpdateRoleDto`, `IPermissionInfo`, `IRoleDetail`, `IAuditLogItem`, `IPaginatedResponse<T>`).

- [ ] **Step 1: Write `database/2026-12-04_01_init_auth_rbac.sql`**

Include:
1. Tables: `public.profiles` (with `token_version INT NOT NULL DEFAULT 1`, `must_change_password BOOLEAN NOT NULL DEFAULT false`, `account_status VARCHAR(20) NOT NULL DEFAULT 'active'`), `public.roles`, `public.permissions`, `public.user_roles`, `public.role_permissions`, `public.audit_logs`.
2. `ENABLE ROW LEVEL SECURITY` on all 6 tables (no `anon`/`authenticated` policies).
3. Trigger function `public.fn_handle_new_supabase_user()` and trigger `trg_sync_supabase_user` (`AFTER INSERT OR UPDATE ON auth.users`) to upsert `public.profiles` and assign default `cashier` role if the user has no roles.

- [ ] **Step 2: Create the 6 TypeORM entities and `entities/index.ts`**

Map each column 1-to-1 with `database/2026-12-04_01_init_auth_rbac.sql` using `@Entity({ name: '...' })` and explicit snake_case column names (`@Column({ name: 'display_name', ... })`).

- [ ] **Step 3: Extend `libs/shared/src/lib/types/auth.types.ts`**

Add `IPermissionInfo`, `IRoleDetail`, `ICreateUserDto`, `IUpdateUserDto`, `ICreateRoleDto`, `IUpdateRoleDto`, `IAuditLogItem`, `IPaginatedResponse<T>`.

- [ ] **Step 4: Verify typecheck**

Run: `CI=true npx nx run-many -t typecheck -p shared service --output-style=static`
Expected: `Successfully ran target typecheck for 2 projects`

- [ ] **Step 5: Commit**

```bash
git add database/2026-12-04_01_init_auth_rbac.sql apps/service/src/database/entities libs/shared/src/lib/types/auth.types.ts
git commit -m "feat(db): add Sprint 1 SQL schema, TypeORM entities, and shared RBAC DTOs"
```

---

### Task 2: Test Setup, Env Validation, RBAC Master Data & Seed

**Files:**
- Modify: `package.json` (add `vitest`, `@nestjs/testing`, `supertest`, `@types/supertest`)
- Create: `apps/service/vitest.config.ts`
- Create: `apps/service/src/config/env.validation.ts`
- Modify: `apps/service/src/app.module.ts`
- Create: `apps/service/src/database/seeds/permissions.master-data.ts`
- Create: `apps/service/src/database/seeds/rbac.seed.ts`
- Test: `apps/service/src/database/seeds/rbac.seed.spec.ts`

**Interfaces:**
- Consumes: `RoleCodeEnum`, `PermissionCodeEnum`, `AccountStatusEnum`, `ProfileEntity`, `RoleEntity`, `PermissionEntity`, `RolePermissionEntity`, `UserRoleEntity`.
- Produces: `ROLES_MASTER_DATA`, `PERMISSIONS_MASTER_DATA`, `ROLES_PERMISSIONS_MASTER_DATA`, `seedPermissions(dataSource: DataSource): Promise<void>`, `seedSuperAdmin(dataSource: DataSource, supabaseAdmin: SupabaseClient, email: string, password: string): Promise<void>`.

- [ ] **Step 1: Install test dependencies and add `apps/service/vitest.config.ts` + `test` target in `apps/service/project.json`**

Install `vitest`, `@nestjs/testing`, `supertest`, `@types/supertest` as devDependencies. Configure `vitest.config.ts` with `@ipos/shared` alias.

- [ ] **Step 2: Write failing test in `apps/service/src/database/seeds/rbac.seed.spec.ts`**

Test that `ROLES_PERMISSIONS_MASTER_DATA` maps all 5 `RoleCodeEnum` keys (`super_admin`, `owner`, `manager`, `cashier`, `barista`), `super_admin` has all `PermissionCodeEnum` values, `cashier` and `barista` have empty Sprint 1 admin permissions, and `PERMISSIONS_MASTER_DATA` covers every enum value in `PermissionCodeEnum` with non-empty Vietnamese `displayName` and `category`.

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run apps/service/src/database/seeds/rbac.seed.spec.ts`
Expected: FAIL (module not found)

- [ ] **Step 4: Implement `env.validation.ts`, `permissions.master-data.ts`, `rbac.seed.ts`, and wire `validate` in `AppModule`**

- `env.validation.ts`: validate `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `DATABASE_URL` (or `DB_HOST`).
- `permissions.master-data.ts`: define the 5 system roles (Vietnamese `displayName`, `description`), 12 permissions (Vietnamese `displayName`, `category`: 6 user, 5 role — `VIEW_ROLE_LIST`, `CREATE_ROLE`, `UPDATE_ROLE`, `DELETE_ROLE`, `ASSIGN_ROLE_PERMISSIONS`, 1 audit), and default role-permission mapping (`owner` gets all, `manager` gets `VIEW_USER_LIST`, `CREATE_USER`, `UPDATE_USER`, `DISABLE_USER`, `RESET_USER_PASSWORD`, `ASSIGN_USER_ROLE`, `VIEW_ROLE_LIST`).
- `rbac.seed.ts`: idempotent `seedPermissions` (upsert roles, permissions, sync `role_permissions`) and `seedSuperAdmin` (find or create in `supabaseAdmin.auth.admin`, upsert `profiles`, ensure `super_admin` role in `user_roles`).

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run apps/service/src/database/seeds/rbac.seed.spec.ts`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json apps/service/vitest.config.ts apps/service/project.json apps/service/src/config/env.validation.ts apps/service/src/app.module.ts apps/service/src/database/seeds
git commit -m "feat(seed): add env validation, Vietnamese RBAC master data, and idempotent seeder"
```

---

### Task 3: Audit Logs Module (`apps/service/src/audit-logs/`)

**Files:**
- Create: `apps/service/src/audit-logs/audit-logs.service.ts`
- Create: `apps/service/src/audit-logs/audit-logs.controller.ts`
- Create: `apps/service/src/audit-logs/audit-logs.module.ts`
- Create: `apps/service/src/audit-logs/dto/query-audit-logs.dto.ts`
- Test: `apps/service/src/audit-logs/audit-logs.service.spec.ts`

**Interfaces:**
- Produces: `AuditLogsService.record(params: { actorUserId: string | null; action: string; summary: string; entityType: string; entityId: string; beforeJson?: Record<string, unknown> | null; afterJson?: Record<string, unknown> | null; ipAddress?: string | null; manager?: EntityManager }): Promise<AuditLogEntity>` and `GET /api/v1/audit-logs`.

- [ ] **Step 1: Write failing test in `apps/service/src/audit-logs/audit-logs.service.spec.ts`**

Test that `AuditLogsService.record` strips sensitive keys (`password`, `accessToken`, `refreshToken`) if accidentally passed in `beforeJson`/`afterJson` and persists using the provided `EntityManager` when inside a transaction.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/service/src/audit-logs/audit-logs.service.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement `AuditLogsService`, `AuditLogsController`, `AuditLogsModule`**

- `AuditLogsController`: `GET /audit-logs` decorated with `@CheckPermissions(PermissionCodeEnum.VIEW_AUDIT_LOG)` returning paginated `IPaginatedResponse<IAuditLogItem>`.
- Wire `AuditLogsModule` into `AppModule`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run apps/service/src/audit-logs/audit-logs.service.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/service/src/audit-logs apps/service/src/app.module.ts
git commit -m "feat(audit): add AuditLogsModule with transaction support and secret scrubbing"
```

---

### Task 4: Decorators, JWT Strategy & Global Guards (`JwtAuthGuard`, `PermissionsGuard`)

**Files:**
- Create: `apps/service/src/decorators/public.decorator.ts`
- Create: `apps/service/src/decorators/check-permissions.decorator.ts`
- Create: `apps/service/src/decorators/current-user.decorator.ts`
- Create: `apps/service/src/auth/strategies/jwt.strategy.ts`
- Create: `apps/service/src/guards/jwt-auth.guard.ts`
- Create: `apps/service/src/guards/permissions.guard.ts`
- Modify: `apps/service/src/app.module.ts` (register `APP_GUARD` in order: `JwtAuthGuard`, then `PermissionsGuard`)
- Test: `apps/service/src/guards/guards.spec.ts`

**Interfaces:**
- Produces: `@Public()`, `@CheckPermissions(...codes: PermissionCodeEnum[])`, `@CurrentUser()`, `IRequestUser` (`userId`, `email`, `fullName`, `roles`, `permissions`, `mustChangePassword`), `JwtAuthGuard`, `PermissionsGuard`.

- [ ] **Step 1: Write failing tests in `apps/service/src/guards/guards.spec.ts`**

Cover:
1. `JwtAuthGuard`: allows `@Public()` route without calling `super.canActivate`.
2. `JwtAuthGuard`: rejects (`UnauthorizedException` / `ForbiddenException`) when profile is `inactive`, `deletedAt` is set, or `profile.tokenVersion !== payload.tokenVersion`.
3. `JwtAuthGuard`: attaches flattened `permissions: PermissionCodeEnum[]` (deduplicated) to `req.user`.
4. `PermissionsGuard`: allows when no `@CheckPermissions` metadata; allows when user has at least 1 matching permission (OR logic); throws `ForbiddenException` when user has none.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/service/src/guards/guards.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement decorators, `JwtStrategy`, `JwtAuthGuard`, `PermissionsGuard`, and register `APP_GUARD` in `AppModule`**

Ensure `JwtAuthGuard` has zero `console.log` calls and queries `ProfileEntity` + `UserRoleEntity` + `RoleEntity` + `RolePermissionEntity` + `PermissionEntity`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run apps/service/src/guards/guards.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/service/src/decorators apps/service/src/guards apps/service/src/auth/strategies apps/service/src/app.module.ts
git commit -m "feat(auth): add global JwtAuthGuard, PermissionsGuard, and decorators"
```

---

### Task 5: Auth Module (`login`, `refresh`, `logout`, `me`, `change-password`)

**Files:**
- Create: `apps/service/src/auth/dto/login.dto.ts`
- Create: `apps/service/src/auth/dto/change-password.dto.ts`
- Create: `apps/service/src/auth/auth.service.ts`
- Create: `apps/service/src/auth/auth.controller.ts`
- Create: `apps/service/src/auth/auth.module.ts`
- Modify: `apps/service/src/app.module.ts` & `apps/service/src/main.ts` (run `seedPermissions` + `seedSuperAdmin` on bootstrap)
- Test: `apps/service/src/auth/auth.service.spec.ts`

**Interfaces:**
- Consumes: `SUPABASE_AUTH_CLIENT`, `SUPABASE_ADMIN_CLIENT`, `AuditLogsService`, `JwtService`.
- Produces: `POST /api/v1/auth/login` (`@Public()`), `POST /api/v1/auth/refresh` (`@Public()`), `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, `POST /api/v1/auth/change-password`.

- [ ] **Step 1: Write failing tests in `apps/service/src/auth/auth.service.spec.ts`**

Cover:
1. `login`: returns `{ accessToken, refreshToken, user }` on valid Supabase auth + active profile.
2. `login`: throws `UnauthorizedException` with generic message on invalid credentials (`BR-AUTH-01`).
3. `login`: throws `ForbiddenException` when `accountStatus === 'inactive'`.
4. `refresh`: throws `UnauthorizedException` if `tokenType !== TokenTypeEnum.REFRESH` or `tokenVersion` mismatches; returns new rotated tokens on valid refresh.
5. `changePassword`: verifies old password via `SUPABASE_AUTH_CLIENT`, updates via `SUPABASE_ADMIN_CLIENT`, increments `token_version`, sets `must_change_password = false`, and records audit log.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/service/src/auth/auth.service.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement `AuthService`, `AuthController`, `AuthModule`, and wire into `AppModule` & `main.ts`**

Set `refreshToken` cookie with `{ httpOnly: true, secure: isProd, sameSite: isProd ? 'none' : 'strict', maxAge: 7 * 24 * 60 * 60 * 1000, path: '/api/v1/auth' }`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run apps/service/src/auth/auth.service.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/service/src/auth apps/service/src/app.module.ts apps/service/src/main.ts
git commit -m "feat(auth): implement login, stateless refresh cookie rotation, logout, me, and change-password"
```

---

### Task 6: Users Module (Admin Provisioning, Status, Roles, Reset Password)

**Files:**
- Create: `apps/service/src/users/dto/create-user.dto.ts`
- Create: `apps/service/src/users/dto/update-user.dto.ts`
- Create: `apps/service/src/users/dto/update-user-status.dto.ts`
- Create: `apps/service/src/users/dto/assign-user-roles.dto.ts`
- Create: `apps/service/src/users/dto/reset-password.dto.ts`
- Create: `apps/service/src/users/users.service.ts`
- Create: `apps/service/src/users/users.controller.ts`
- Create: `apps/service/src/users/users.module.ts`
- Modify: `apps/service/src/app.module.ts`
- Test: `apps/service/src/users/users.service.spec.ts`

**Interfaces:**
- Consumes: `SUPABASE_ADMIN_CLIENT`, `AuditLogsService`, `IRequestUser`.
- Produces: `GET /users`, `GET /users/:id`, `POST /users`, `PATCH /users/:id`, `PATCH /users/:id/status`, `PUT /users/:id/roles`, `PUT /users/:id/reset-password`.

- [ ] **Step 1: Write failing tests in `apps/service/src/users/users.service.spec.ts`**

Cover:
1. `createUser`: creates Supabase user, inserts `profiles` & `user_roles`, writes `audit_logs`.
2. `createUser` rollback: if DB transaction throws, calls `supabaseAdmin.auth.admin.deleteUser(authUser.id)`.
3. Privilege escalation: non-`super_admin` (`manager`) trying to disable/reset/assign roles for an `owner` or `super_admin` -> throws `ForbiddenException`; user trying to self-disable or self-assign roles -> throws `ForbiddenException`.
4. `updateStatus`: sets `account_status = 'inactive'` and calls `supabaseAdmin.auth.admin.updateUserById(id, { ban_duration: '876000h' })` (or `'none'` when reactivating).
5. `resetPassword`: updates Supabase password, increments `token_version`, sets `must_change_password = true`, writes `audit_logs`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/service/src/users/users.service.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement `UsersService`, `UsersController`, `UsersModule` with `@CheckPermissions(...)` and role hierarchy guard**

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run apps/service/src/users/users.service.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/service/src/users apps/service/src/app.module.ts
git commit -m "feat(users): add user provisioning, status ban, role assignment, and hierarchy checks"
```

---

### Task 7: Roles & Permissions Module (Unified Roles + Vietnamese Matrix)

**Files:**
- Create: `apps/service/src/roles/utils/slugify-vi.ts`
- Create: `apps/service/src/roles/dto/create-role.dto.ts`
- Create: `apps/service/src/roles/dto/update-role.dto.ts`
- Create: `apps/service/src/roles/dto/assign-role-permissions.dto.ts`
- Create: `apps/service/src/roles/dto/assign-role-members.dto.ts`
- Create: `apps/service/src/roles/roles.service.ts`
- Create: `apps/service/src/roles/roles.controller.ts`
- Create: `apps/service/src/roles/roles.module.ts`
- Create: `apps/service/src/permissions/permissions.service.ts`
- Create: `apps/service/src/permissions/permissions.controller.ts`
- Create: `apps/service/src/permissions/permissions.module.ts`
- Modify: `apps/service/src/app.module.ts`
- Test: `apps/service/src/roles/roles.service.spec.ts`

**Interfaces:**
- Produces: `slugifyVietnameseRoleCode(displayName: string): string`, `GET /permissions`, `GET /roles`, `POST /roles`, `PATCH /roles/:id`, `DELETE /roles/:id`, `PUT /roles/:id/permissions`, `PUT /roles/:id/members`.

- [ ] **Step 1: Write failing tests in `apps/service/src/roles/roles.service.spec.ts`**

Cover:
1. `slugifyVietnameseRoleCode("Thu ngân ca tối")` -> `"thu_ngan_ca_toi"` (handles `đ`/`Đ` and all Vietnamese diacritics).
2. `createRole`: throws `ConflictException` if generated `code` already exists.
3. `deleteRole`: throws `ForbiddenException`/`BadRequestException` if `isSystem === true`; throws `ConflictException` if any `user_roles` rows reference the role.
4. `assignPermissions`: requires `ASSIGN_ROLE_PERMISSIONS` (`PUT /roles/:id/permissions`), prevents non-`super_admin` from editing `super_admin` permissions; `PUT /roles/:id/members` uses `ASSIGN_USER_ROLE` and enforces role hierarchy.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/service/src/roles/roles.service.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement `slugify-vi.ts`, `RolesService/Controller/Module`, `PermissionsService/Controller/Module`, and wire into `AppModule`**

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run apps/service/src/roles/roles.service.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/service/src/roles apps/service/src/permissions apps/service/src/app.module.ts
git commit -m "feat(rbac): add Roles & Permissions APIs with Vietnamese slug generator and system-role protection"
```

---

### Task 8: Frontend Auth Infrastructure (`tokenStore`, `apiClient`, `AuthContext`, Route Guards)

**Files:**
- Create: `apps/client/src/lib/token-store.ts`
- Create: `apps/client/src/services/api.service.ts`
- Create: `apps/client/src/services/auth.service.ts`
- Create: `apps/client/src/services/users.service.ts`
- Create: `apps/client/src/services/roles.service.ts`
- Create: `apps/client/src/services/audit-logs.service.ts`
- Create: `apps/client/src/contexts/AuthContext.tsx`
- Create: `apps/client/src/components/auth/ProtectedRoute.tsx`
- Create: `apps/client/src/components/auth/PermissionProtectedRoute.tsx`
- Create: `apps/client/src/components/auth/PermissionGuard.tsx`
- Create: `apps/client/src/components/auth/HandleRedirect.tsx`
- Test: `apps/client/src/services/api.service.spec.ts`

**Interfaces:**
- Consumes: `@ipos/shared` types/enums, `/api/v1/*` endpoints.
- Produces: `tokenStore`, `apiClient`, `useAuth()`, `<ProtectedRoute>`, `<PermissionProtectedRoute>`, `<PermissionGuard>`, `<HandleRedirect>`.

- [ ] **Step 1: Write failing test in `apps/client/src/services/api.service.spec.ts`**

Mock Axios adapter to verify:
1. Attaches `Authorization: Bearer <token>` from `tokenStore`.
2. When two concurrent requests receive `401`, `POST /api/v1/auth/refresh` is called **once**, `tokenStore` is updated, and both queued requests are retried with the new token.
3. If `/auth/refresh` fails, `tokenStore.clear()` is called.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run apps/client/src/services/api.service.spec.ts`
Expected: FAIL

- [ ] **Step 3: Implement `token-store.ts`, `api.service.ts`, service clients, `AuthContext.tsx`, and the 4 auth components**

`<HandleRedirect />`: redirects to `/admin/users` if user has `VIEW_USER_LIST`, else `/admin/roles` if `VIEW_ROLE_LIST`, else `/admin/audit-logs` if `VIEW_AUDIT_LOG`, else `/pos`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run apps/client/src/services/api.service.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/client/src/lib apps/client/src/services apps/client/src/contexts apps/client/src/components/auth
git commit -m "feat(client): add in-memory tokenStore, 401 refresh queue, AuthContext, and RBAC route guards"
```

---

### Task 9: Frontend Pages, Layouts & Full Verification

**Files:**
- Create: `apps/client/src/layouts/AdminLayout.tsx`
- Create: `apps/client/src/layouts/PosLayout.tsx`
- Create: `apps/client/src/pages/LoginPage.tsx`
- Create: `apps/client/src/pages/UsersPage.tsx`
- Create: `apps/client/src/pages/RolePermissionPage.tsx`
- Create: `apps/client/src/pages/AuditLogsPage.tsx`
- Create: `apps/client/src/pages/PosPlaceholderPage.tsx`
- Create: `apps/client/src/pages/ForbiddenPage.tsx`
- Modify: `apps/client/src/App.tsx`

**Interfaces:**
- Consumes: `AuthContext`, `users.service.ts`, `roles.service.ts`, `audit-logs.service.ts`, `<ProtectedRoute>`, `<PermissionProtectedRoute>`, `<PermissionGuard>`, `<HandleRedirect>`.

- [ ] **Step 1: Implement `AdminLayout.tsx` (AntD Sidebar filtered dynamically by `user?.permissions`) and `PosLayout.tsx` (Tailwind full-screen shell)**

- [ ] **Step 2: Implement `LoginPage.tsx` (plus forced/optional Change Password modal when `mustChangePassword` is true), `ForbiddenPage.tsx`, and `PosPlaceholderPage.tsx`**

- [ ] **Step 3: Implement `UsersPage.tsx`, `RolePermissionPage.tsx` (Unified role list with `isSystem` delete protection badge, Vietnamese permission matrix by category, member assignment), and `AuditLogsPage.tsx`**

- [ ] **Step 4: Wire routes in `apps/client/src/App.tsx` with `BrowserRouter`**

- [ ] **Step 5: Run full typecheck, unit tests, and production build**

Run: `CI=true npx nx run-many -t typecheck -p shared service client --output-style=static && npx vitest run && CI=true npx nx run-many -t build -p service client --output-style=static`
Expected: All typechecks, unit tests, and builds PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/client/src
git commit -m "feat(client): add Sprint 1 Login, Users, Roles & Permissions, AuditLogs, and POS shell pages"
```

---

## Self-Review Checklist
- Spec coverage: All 5 DB tables + `audit_logs` + RLS + trigger (Task 1), 5 system roles + 12 simplified permissions + idempotent seed (Task 2), `AuditLogs` (Task 3), Global `JwtAuthGuard` + `PermissionsGuard` (Task 4), `AuthController/Service` with Stateless Refresh Cookie (Task 5), `UsersController/Service` with hierarchy checks (Task 6), `Roles` & `Permissions` with Vietnamese slug and unified permissions (Task 7), React Auth + 401 Queue + 4-layer RBAC UI (Tasks 8–9).
- No invented features outside spec (no PIN login, no OAuth, no Sprint 2+ POS/Menu/Inventory modules).
