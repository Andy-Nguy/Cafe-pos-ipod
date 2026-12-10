# Thư mục DB — Quản lý SQL theo ngày

Thư mục này chứa toàn bộ các file SQL thuần để chạy trực tiếp trên **Supabase SQL Editor** (hoặc `psql`) theo từng ngày / từng Sprint.

## Quy ước đặt tên file
Đặt tên theo thứ tự thời gian để dễ theo dõi và chạy tuần tự:

```text
YYYY-MM-DD_NN_mo_ta_ngan.sql
```

Ví dụ:
- `2026-12-04_01_init_auth_rbac.sql` — Tạo bảng `profiles`, `roles`, `permissions`, `user_roles`, `role_permissions`, `audit_logs`, RLS và trigger đồng bộ `auth.users`.
- `2026-12-10_01_pos_orders_payments.sql` — Bổ sung 12 bảng nghiệp vụ POS (UC-05..UC-08): `categories`, `products`, `product_sizes`, `toppings`, `product_toppings`, `shifts`, `orders`, `order_items`, `payments`, `bar_tickets`, `print_jobs`, `inventory_transactions`.

## Nguyên tắc
1. Không sửa trực tiếp file SQL của ngày cũ sau khi đã chạy lên DB; nếu cần chỉnh sửa hoặc thêm cột, tạo file SQL mới cho ngày hiện tại (`ALTER TABLE ...`).
2. Các Entity trong `apps/service/src/database/entities/` chỉ dùng để TypeORM map với bảng đã tạo từ SQL (`synchronize: false`).
