-- ============================================================================
-- Sprint 2-3: POS Menu, Shifts, Orders, Payments (Cash & QR), Bar Tickets,
--             Print Queue & Inventory Deductions (UC-05, UC-06, UC-07, UC-08)
-- Date: 2026-12-10
-- Notes:
--   - Chạy trực tiếp trên Supabase SQL Editor (PostgreSQL).
--   - Tất cả định danh kỹ thuật dùng ASCII không dấu; tên hiển thị dùng Tiếng Việt.
--   - Bật RLS trên toàn bộ bảng mới để chặn truy cập trực tiếp qua PostgREST.
--   - Đảm bảo tính nhất quán: 1 ca OPEN tại 1 thời điểm, tối đa 1 Payment CONFIRMED
--     cho mỗi Order, không ghi nhận trùng bank_transaction_id, không trừ kho lặp.
-- ============================================================================

-- 1. public.categories
CREATE TABLE IF NOT EXISTS public.categories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  icon VARCHAR(50) NOT NULL DEFAULT 'coffee',
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. public.products
CREATE TABLE IF NOT EXISTS public.products (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  category_id BIGINT NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  name VARCHAR(200) NOT NULL,
  base_price INT NOT NULL CHECK (base_price >= 0),
  image_url TEXT NULL,
  badge VARCHAR(50) NOT NULL DEFAULT '',
  is_available BOOLEAN NOT NULL DEFAULT true,
  is_out_of_stock BOOLEAN NOT NULL DEFAULT false,
  has_toppings BOOLEAN NOT NULL DEFAULT true,
  has_sugar_ice BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_category_id
  ON public.products (category_id);

-- 3. public.product_sizes
CREATE TABLE IF NOT EXISTS public.product_sizes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  code VARCHAR(20) NOT NULL,
  label VARCHAR(50) NOT NULL,
  price_delta INT NOT NULL DEFAULT 0 CHECK (price_delta >= 0),
  is_default BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 0,
  CONSTRAINT uq_product_sizes_product_code UNIQUE (product_id, code)
);

-- 4. public.toppings
CREATE TABLE IF NOT EXISTS public.toppings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  price INT NOT NULL CHECK (price >= 0),
  is_available BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0
);

-- 5. public.product_toppings
CREATE TABLE IF NOT EXISTS public.product_toppings (
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  topping_id BIGINT NOT NULL REFERENCES public.toppings(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, topping_id)
);

-- 6. public.shifts (UC-05 Precondition & E5)
CREATE TABLE IF NOT EXISTS public.shifts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  opened_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  closed_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN'
    CONSTRAINT chk_shifts_status CHECK (status IN ('OPEN', 'CLOSED')),
  opening_cash INT NOT NULL DEFAULT 0 CHECK (opening_cash >= 0),
  closing_cash INT NULL CHECK (closing_cash IS NULL OR closing_cash >= 0),
  note TEXT NULL,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_shifts_single_open
  ON public.shifts ((1))
  WHERE status = 'OPEN';

CREATE INDEX IF NOT EXISTS idx_shifts_opened_at
  ON public.shifts (opened_at DESC);

-- 7. public.orders (UC-05 & UC-06)
CREATE TABLE IF NOT EXISTS public.orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_code VARCHAR(32) NOT NULL UNIQUE,
  shift_id BIGINT NOT NULL REFERENCES public.shifts(id) ON DELETE RESTRICT,
  cashier_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  order_type VARCHAR(20) NOT NULL DEFAULT 'DINE_IN'
    CONSTRAINT chk_orders_type CHECK (order_type IN ('DINE_IN', 'TAKEAWAY', 'DELIVERY')),
  table_label VARCHAR(50) NULL,
  delivery_name VARCHAR(150) NULL,
  delivery_address TEXT NULL,
  note TEXT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'UNPAID'
    CONSTRAINT chk_orders_status CHECK (status IN ('UNPAID', 'PAID', 'CANCELLED')),
  subtotal INT NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_amount INT NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  surcharge_amount INT NOT NULL DEFAULT 0 CHECK (surcharge_amount >= 0),
  total_amount INT NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  paid_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_shift_id
  ON public.orders (shift_id);

CREATE INDEX IF NOT EXISTS idx_orders_status_created_at
  ON public.orders (status, created_at DESC);

-- 8. public.order_items
CREATE TABLE IF NOT EXISTS public.order_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_code VARCHAR(50) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  base_price INT NOT NULL CHECK (base_price >= 0),
  size_code VARCHAR(20) NOT NULL,
  size_price_delta INT NOT NULL DEFAULT 0 CHECK (size_price_delta >= 0),
  sugar_level VARCHAR(30) NULL,
  ice_level VARCHAR(30) NULL,
  toppings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  toppings_total INT NOT NULL DEFAULT 0 CHECK (toppings_total >= 0),
  unit_price INT NOT NULL CHECK (unit_price >= 0),
  quantity INT NOT NULL CHECK (quantity >= 1),
  line_total INT NOT NULL CHECK (line_total >= 0),
  note TEXT NULL,
  item_status VARCHAR(20) NOT NULL DEFAULT 'NEW'
    CONSTRAINT chk_order_items_status CHECK (item_status IN ('NEW', 'SENT')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
  ON public.order_items (order_id);

-- 9. public.payments (UC-07 Cash & UC-08 QR Transfer)
CREATE TABLE IF NOT EXISTS public.payments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  method VARCHAR(20) NOT NULL
    CONSTRAINT chk_payments_method CHECK (method IN ('CASH', 'QR_TRANSFER')),
  status VARCHAR(20) NOT NULL
    CONSTRAINT chk_payments_status CHECK (status IN ('PENDING', 'CONFIRMED', 'FAILED', 'CANCELLED')),
  amount_due INT NOT NULL CHECK (amount_due >= 0),
  amount_received INT NOT NULL DEFAULT 0 CHECK (amount_received >= 0),
  change_amount INT NOT NULL DEFAULT 0 CHECK (change_amount >= 0),
  reference_code VARCHAR(100) NULL UNIQUE,
  bank_transaction_id VARCHAR(120) NULL UNIQUE,
  qr_payload TEXT NULL,
  confirmed_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  confirmed_at TIMESTAMPTZ NULL,
  note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_one_confirmed_per_order
  ON public.payments (order_id)
  WHERE status = 'CONFIRMED';

CREATE INDEX IF NOT EXISTS idx_payments_order_id
  ON public.payments (order_id);

-- 10. public.bar_tickets (Phiếu pha chế sinh sau khi PAID)
CREATE TABLE IF NOT EXISTS public.bar_tickets (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  ticket_code VARCHAR(32) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'QUEUED'
    CONSTRAINT chk_bar_tickets_status CHECK (status IN ('QUEUED', 'PREPARING', 'DONE')),
  items_snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. public.print_jobs (Hàng đợi in phiếu bar & hóa đơn khách hàng)
CREATE TABLE IF NOT EXISTS public.print_jobs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  job_type VARCHAR(30) NOT NULL
    CONSTRAINT chk_print_jobs_type CHECK (job_type IN ('BAR_TICKET', 'CUSTOMER_RECEIPT')),
  status VARCHAR(20) NOT NULL DEFAULT 'QUEUED'
    CONSTRAINT chk_print_jobs_status CHECK (status IN ('QUEUED', 'PRINTED', 'FAILED')),
  payload_json JSONB NOT NULL,
  error_message TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_print_jobs_order_id
  ON public.print_jobs (order_id);

-- 12. public.inventory_transactions (Giao dịch xuất kho tự động sau PAID)
CREATE TABLE IF NOT EXISTS public.inventory_transactions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  order_item_id BIGINT NULL REFERENCES public.order_items(id) ON DELETE SET NULL,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  tx_type VARCHAR(20) NOT NULL DEFAULT 'SALE_DEDUCT'
    CONSTRAINT chk_inventory_tx_type CHECK (tx_type IN ('SALE_DEDUCT', 'ADJUSTMENT', 'RESTOCK')),
  quantity_delta INT NOT NULL,
  note TEXT NULL,
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_tx_order_item_sale
  ON public.inventory_transactions (order_id, order_item_id)
  WHERE tx_type = 'SALE_DEDUCT';

CREATE INDEX IF NOT EXISTS idx_inventory_tx_order_id
  ON public.inventory_transactions (order_id);

-- 13. Row Level Security trên toàn bộ 12 bảng mới
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_sizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.toppings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_toppings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bar_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.print_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;
