-- ============================================================================
-- Sprint 1: Authentication, Authorization & RBAC Schema (Cafe POS)
-- Date: 2026-12-04
-- Notes:
--   - Chạy trực tiếp trên Supabase SQL Editor (PostgreSQL).
--   - Tất cả định danh kỹ thuật (tên bảng, cột, roles.code, permissions.code)
--     dùng ASCII không dấu; dữ liệu hiển thị (display_name, description,
--     category, full_name, summary) dùng Tiếng Việt.
--   - Bật RLS trên toàn bộ 6 bảng, không tạo policy cho anon/authenticated
--     nhằm chặn truy cập trực tiếp qua PostgREST; NestJS kết nối bằng
--     service_role / direct Postgres connection.
-- ============================================================================

-- 1. public.profiles (1-1 với auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(255) NOT NULL,
  phone VARCHAR(20) NULL,
  account_status VARCHAR(20) NOT NULL DEFAULT 'active'
    CONSTRAINT chk_profiles_account_status CHECK (account_status IN ('active', 'inactive')),
  must_change_password BOOLEAN NOT NULL DEFAULT false,
  token_version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_profiles_account_status
  ON public.profiles (account_status);

-- 2. public.roles
CREATE TABLE IF NOT EXISTS public.roles (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code VARCHAR(100) NOT NULL UNIQUE,
  display_name VARCHAR(150) NOT NULL,
  description TEXT NULL,
  is_system BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. public.permissions
CREATE TABLE IF NOT EXISTS public.permissions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code VARCHAR(100) NOT NULL UNIQUE,
  display_name VARCHAR(150) NOT NULL,
  category VARCHAR(100) NOT NULL,
  description TEXT NULL
);

-- 4. public.user_roles
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id BIGINT NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, role_id)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_role_id
  ON public.user_roles (role_id);

-- 5. public.role_permissions
CREATE TABLE IF NOT EXISTS public.role_permissions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  role_id BIGINT NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id BIGINT NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  CONSTRAINT uq_role_permissions_role_permission UNIQUE (role_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_permission_id
  ON public.role_permissions (permission_id);

-- 6. public.audit_logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  action VARCHAR(100) NOT NULL,
  summary TEXT NOT NULL,
  entity_type VARCHAR(100) NOT NULL,
  entity_id VARCHAR(100) NOT NULL,
  before_json JSONB NULL,
  after_json JSONB NULL,
  ip_address VARCHAR(64) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_user_id
  ON public.audit_logs (actor_user_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
  ON public.audit_logs (entity_type, entity_id);

-- 7. Row Level Security (chỉ bật RLS, không cấp policy cho anon/authenticated)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 8. Trigger đồng bộ từ auth.users sang public.profiles & gán role mặc định 'cashier'
CREATE OR REPLACE FUNCTION public.fn_handle_new_supabase_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name VARCHAR(255);
  v_phone VARCHAR(20);
  v_cashier_role_id BIGINT;
BEGIN
  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'Nhân viên'
  );
  v_phone := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'phone'), '');

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    phone
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    v_full_name,
    v_phone
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    full_name = CASE
      WHEN TG_OP = 'UPDATE'
        AND NEW.raw_user_meta_data IS NOT DISTINCT FROM OLD.raw_user_meta_data
      THEN public.profiles.full_name
      ELSE COALESCE(
        NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
        public.profiles.full_name
      )
    END,
    phone = CASE
      WHEN TG_OP = 'UPDATE'
        AND NEW.raw_user_meta_data IS NOT DISTINCT FROM OLD.raw_user_meta_data
      THEN public.profiles.phone
      ELSE COALESCE(EXCLUDED.phone, public.profiles.phone)
    END,
    updated_at = now();

  IF NOT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = NEW.id
  ) THEN
    SELECT r.id
    INTO v_cashier_role_id
    FROM public.roles r
    WHERE r.code = 'cashier'
    LIMIT 1;

    IF v_cashier_role_id IS NOT NULL THEN
      INSERT INTO public.user_roles (user_id, role_id)
      VALUES (NEW.id, v_cashier_role_id)
      ON CONFLICT (user_id, role_id) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_supabase_user ON auth.users;

CREATE TRIGGER trg_sync_supabase_user
  AFTER INSERT OR UPDATE ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_handle_new_supabase_user();
