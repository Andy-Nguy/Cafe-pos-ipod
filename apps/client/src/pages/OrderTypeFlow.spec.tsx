import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfigProvider } from 'antd';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AccountStatusEnum,
  OrderItemStatusEnum,
  OrderStatusEnum,
  OrderTypeEnum,
  PermissionCodeEnum,
  ShiftStatusEnum,
  type IOrderDetail,
  type IPosMenuResponse,
  type IShiftInfo,
  type IUserProfile,
} from '@ipos/shared';
import { AuthProvider } from '../contexts/AuthContext';
import { authApi } from '../services/auth.service';
import { posApi } from '../services/pos.service';
import { DeliveryInfoPage } from './DeliveryInfoPage';
import { OrderTypeSelectionPage } from './OrderTypeSelectionPage';
import { PosOrderPage } from './PosOrderPage';
import { TableSelectionPage } from './TableSelectionPage';

const CASHIER_USER: IUserProfile = {
  id: 'user-1',
  email: 'cashier@cafepos.vn',
  fullName: 'Nguyễn Phương Anh',
  phone: '0901234567',
  accountStatus: AccountStatusEnum.ACTIVE,
  mustChangePassword: false,
  roles: [{ id: 4, code: 'cashier', displayName: 'Thu ngân', isSystem: true }],
  permissions: [
    PermissionCodeEnum.OPEN_CLOSE_SHIFT,
    PermissionCodeEnum.VIEW_POS_MENU,
    PermissionCodeEnum.CREATE_ORDER,
    PermissionCodeEnum.PROCESS_PAYMENT,
  ],
};

const MOCK_MENU: IPosMenuResponse = {
  categories: [
    { id: 1, code: 'coffee', name: 'Cà phê', icon: 'coffee', sortOrder: 1, isActive: true },
  ],
  toppings: [],
  products: [
    {
      id: 1,
      code: 'CF01',
      categoryId: 1,
      categoryName: 'Cà phê',
      name: 'Cà phê sữa đá',
      basePrice: 32000,
      imageUrl: null,
      badge: 'Best Seller',
      isAvailable: true,
      isOutOfStock: false,
      hasToppings: false,
      hasSugarIce: true,
      sortOrder: 1,
      sizes: [
        { id: 1, code: 'M', label: 'Size M', priceDelta: 0, isDefault: true, sortOrder: 1 },
      ],
      toppings: [],
    },
  ],
};

const OPEN_SHIFT: IShiftInfo = {
  id: 1,
  openedBy: 'user-1',
  openedByName: 'Nguyễn Phương Anh',
  closedBy: null,
  status: ShiftStatusEnum.OPEN,
  openingCash: 1000000,
  closingCash: null,
  note: 'Ca chiều',
  openedAt: '2026-12-10T06:00:00.000Z',
  closedAt: null,
};

const OCCUPIED_TABLE_ORDER: IOrderDetail = {
  id: 205,
  orderCode: 'NV-20261210-0205',
  shiftId: 1,
  cashierId: 'user-1',
  orderType: OrderTypeEnum.DINE_IN,
  tableLabel: 'Bàn 03',
  deliveryName: null,
  deliveryAddress: null,
  note: null,
  status: OrderStatusEnum.UNPAID,
  subtotal: 64000,
  discountAmount: 0,
  surchargeAmount: 0,
  totalAmount: 64000,
  paidAt: null,
  createdAt: '2026-12-10T08:00:00.000Z',
  updatedAt: '2026-12-10T08:00:00.000Z',
  items: [
    {
      id: 11,
      productId: 1,
      productCode: 'CF01',
      productName: 'Cà phê sữa đá',
      basePrice: 32000,
      sizeCode: 'M',
      sizePriceDelta: 0,
      sugarLevel: '70%',
      iceLevel: 'Bình thường',
      toppings: [],
      toppingsTotal: 0,
      unitPrice: 32000,
      quantity: 2,
      lineTotal: 64000,
      note: null,
      itemStatus: OrderItemStatusEnum.NEW,
    },
  ],
};

function renderPosFlow(initialEntry = '/pos') {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[initialEntry]}>
        <ConfigProvider theme={{ token: { motion: false } }}>
          <AuthProvider>
            <Routes>
              <Route path="/pos" element={<OrderTypeSelectionPage />} />
              <Route path="/pos/tables" element={<TableSelectionPage />} />
              <Route path="/pos/delivery" element={<DeliveryInfoPage />} />
              <Route path="/pos/order" element={<PosOrderPage />} />
            </Routes>
          </AuthProvider>
        </ConfigProvider>
      </MemoryRouter>
    </StrictMode>
  );
}

describe('NOVA POS 3-Screen Flow: OrderTypeSelection -> TableSelection -> StaffOrder', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authApi, 'refresh').mockResolvedValue({
      accessToken: 'mock-access-token',
      user: CASHIER_USER,
    });
    vi.spyOn(posApi, 'getMenu').mockResolvedValue(MOCK_MENU);
    vi.spyOn(posApi, 'getCurrentShift').mockResolvedValue(OPEN_SHIFT);
    vi.spyOn(posApi, 'listOrders').mockResolvedValue({
      items: [OCCUPIED_TABLE_ORDER],
      total: 1,
      page: 1,
      limit: 50,
      totalPages: 1,
    });
  });

  it('OrderTypeSelection renders DINE IN, TAKEAWAY, and DELIVERY cards without tables, menu, or cart', () => {
    renderPosFlow('/pos');

    expect(screen.getByText('Select Order Type')).toBeInTheDocument();
    const cards = screen.getAllByRole('button');
    expect(cards).toHaveLength(3);
    expect(screen.getByText('DINE IN')).toBeInTheDocument();
    expect(screen.getByText('TAKEAWAY')).toBeInTheDocument();
    expect(screen.getByText('DELIVERY')).toBeInTheDocument();
    expect(
      screen.getByText('For customers consuming drinks at the café.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('For customers ordering drinks to go.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('For delivery orders dispatched to customer addresses.')
    ).toBeInTheDocument();

    // Strictly no tables, categories, cart, or order details on Screen 1
    expect(screen.queryByText('Bàn 01')).not.toBeInTheDocument();
    expect(screen.queryByText('Cà phê sữa đá')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Giỏ hàng hiện tại')).not.toBeInTheDocument();
  });

  it('DELIVERY opens DeliveryInfoPage form, validates required fields, and carries recipient details into StaffOrder', async () => {
    const user = userEvent.setup();
    renderPosFlow('/pos');

    // Screen 1 -> DeliveryInfoPage
    await user.click(screen.getByRole('button', { name: /DELIVERY/i }));
    expect(await screen.findByText('Thông tin giao hàng')).toBeInTheDocument();
    expect(screen.getByText('DELIVERY ORDER')).toBeInTheDocument();
    expect(screen.getByText('Thông tin người nhận')).toBeInTheDocument();

    // Submitting empty form shows validation errors
    await user.click(
      screen.getByRole('button', { name: /Tiếp tục chọn món/i })
    );
    expect(
      screen.getByText('Vui lòng nhập tên người nhận.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Vui lòng nhập số điện thoại liên hệ.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Vui lòng nhập địa chỉ giao hàng.')
    ).toBeInTheDocument();

    // Fill valid delivery recipient info & continue to StaffOrder
    await user.type(
      screen.getByPlaceholderText('Nhập tên người nhận'),
      'Nguyễn Minh Khôi'
    );
    await user.type(
      screen.getByPlaceholderText('Nhập số điện thoại'),
      '0909123456'
    );
    await user.type(
      screen.getByPlaceholderText('Số nhà, đường, phường/xã...'),
      '120 Lê Lợi, Phường Bến Thành'
    );
    await user.type(
      screen.getByLabelText('Phí giao hàng (VNĐ)'),
      '25000'
    );
    await user.type(
      screen.getByPlaceholderText('Ví dụ: Gọi trước khi giao...'),
      'Gọi trước 5 phút'
    );
    await user.click(
      screen.getByRole('button', { name: /Tiếp tục chọn món/i })
    );

    expect(await screen.findByText('Tạo đơn hàng')).toBeInTheDocument();
    expect(await screen.findByText(/Ca #1 đang mở/i)).toBeInTheDocument();
    const cartAside = screen.getByLabelText('Giỏ hàng hiện tại');
    expect(
      within(cartAside).getByText('Giao hàng · Nguyễn Minh Khôi · 0909123456')
    ).toBeInTheDocument();
    expect(
      within(cartAside).getByText('120 Lê Lợi, Phường Bến Thành')
    ).toBeInTheDocument();
    expect(
      within(cartAside).getByLabelText('Ghi chú cho pha chế')
    ).toHaveValue('Gọi trước 5 phút');

    // Add 1 item (32.000đ) -> cart adds custom deliveryFee 25.000đ = 57.000đ
    await user.click(
      screen.getByRole('button', { name: 'Thêm nhanh Cà phê sữa đá' })
    );
    expect(within(cartAside).getByText('25.000đ')).toBeInTheDocument();
    expect(within(cartAside).getByText('57.000đ')).toBeInTheDocument();
  });

  it('DELIVERY allows selecting items first via "Chọn món trước, nhập sau" but blocks checkout until recipient info is completed', async () => {
    const user = userEvent.setup();
    const createOrderSpy = vi.spyOn(posApi, 'createOrder').mockResolvedValue({
      ...OCCUPIED_TABLE_ORDER,
      id: 301,
      orderCode: 'NV-20261210-0301',
      orderType: OrderTypeEnum.DELIVERY,
      tableLabel: null,
      deliveryName: 'Lê Thu Hà · 0912345678',
      deliveryAddress: '45 Nguyễn Huệ, Q1',
      surchargeAmount: 20000,
      subtotal: 32000,
      totalAmount: 52000,
    });

    renderPosFlow('/pos');

    // Screen 1 -> DeliveryInfoPage -> Skip to order first
    await user.click(screen.getByRole('button', { name: /DELIVERY/i }));
    expect(await screen.findByText('Thông tin giao hàng')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Chọn món trước, nhập sau' })
    );

    // Enters StaffOrder showing missing delivery info prompt
    expect(await screen.findByText('Tạo đơn hàng')).toBeInTheDocument();
    expect(await screen.findByText(/Ca #1 đang mở/i)).toBeInTheDocument();
    const cartAside = screen.getByLabelText('Giỏ hàng hiện tại');
    expect(
      within(cartAside).getByText('Giao hàng · Chưa có TT khách')
    ).toBeInTheDocument();

    // Add an item & try to checkout -> blocked, DeliveryInfoModal opens automatically
    await user.click(
      screen.getByRole('button', { name: 'Thêm nhanh Cà phê sữa đá' })
    );
    await user.click(
      within(cartAside).getByRole('button', { name: /THANH TOÁN \(F9\)/i })
    );

    expect(createOrderSpy).not.toHaveBeenCalled();
    const deliveryDialog = await screen.findByRole('dialog');
    expect(
      within(deliveryDialog).getByText(/Vui lòng điền đầy đủ thông tin khách hàng/i)
    ).toBeInTheDocument();

    // Fill recipient info inside modal & proceed straight to checkout
    await user.type(
      within(deliveryDialog).getByPlaceholderText('Nhập tên người nhận'),
      'Lê Thu Hà'
    );
    await user.type(
      within(deliveryDialog).getByPlaceholderText('Nhập số điện thoại'),
      '0912345678'
    );
    await user.type(
      within(deliveryDialog).getByPlaceholderText('Số nhà, đường, phường/xã...'),
      '45 Nguyễn Huệ, Q1'
    );
    await user.click(
      within(deliveryDialog).getByRole('button', { name: '20.000đ' })
    );
    await user.click(
      within(deliveryDialog).getByRole('button', {
        name: /Lưu & Tiếp tục thanh toán/i,
      })
    );

    expect(await screen.findByText('Order Summary')).toBeInTheDocument();
    expect(createOrderSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        orderType: OrderTypeEnum.DELIVERY,
        deliveryName: 'Lê Thu Hà · 0912345678',
        deliveryAddress: '45 Nguyễn Huệ, Q1',
        deliveryFee: 20000,
      })
    );
  });

  it('TAKEAWAY navigates directly from OrderTypeSelection to StaffOrder, displays read-only Mang về row without switcher, and allows returning via Quay lại', async () => {
    const user = userEvent.setup();
    renderPosFlow('/pos');

    await user.click(screen.getByRole('button', { name: /TAKEAWAY/i }));

    expect(await screen.findByText('Tạo đơn hàng')).toBeInTheDocument();
    expect(await screen.findByText('Cà phê sữa đá')).toBeInTheDocument();

    const cartAside = screen.getByLabelText('Giỏ hàng hiện tại');
    expect(within(cartAside).getByText('Mang về')).toBeInTheDocument();
    // No inline order-type tabs or table dropdown in StaffOrder
    expect(
      within(cartAside).queryByRole('tablist', { name: 'Hình thức phục vụ' })
    ).not.toBeInTheDocument();
    expect(
      within(cartAside).queryByLabelText('Chọn bàn')
    ).not.toBeInTheDocument();

    // Clicking Quay lại returns to OrderTypeSelection to pick a new mode
    await user.click(within(cartAside).getByRole('button', { name: 'Quay lại' }));
    expect(await screen.findByText('Select Order Type')).toBeInTheDocument();
  });

  it('DINE IN navigates to TableSelection, displays live occupied table from Backend, and opens StaffOrder on table selection', async () => {
    const user = userEvent.setup();
    renderPosFlow('/pos');

    // Screen 1 -> Screen 2 (TableSelection)
    await user.click(screen.getByRole('button', { name: /DINE IN/i }));
    expect(await screen.findByText('Select a Table')).toBeInTheDocument();

    // Live occupied state on Bàn 03 from UNPAID order
    expect(await screen.findByText('NV-20261210-0205')).toBeInTheDocument();
    expect(screen.getByText('Đang phục vụ: 1')).toBeInTheDocument();
    expect(screen.getByText('Trống: 7')).toBeInTheDocument();

    // Selecting occupied Bàn 03 opens Screen 3 (StaffOrder) and restores its UNPAID order
    await user.click(screen.getByRole('button', { name: /Bàn 03/i }));
    expect(await screen.findByText('Tạo đơn hàng')).toBeInTheDocument();
    const cartAside = screen.getByLabelText('Giỏ hàng hiện tại');
    expect(
      await within(cartAside).findByText('NV-20261210-0205')
    ).toBeInTheDocument();
    expect(
      within(cartAside).getByText(/Ngồi lại · Bàn 03/i)
    ).toBeInTheDocument();
  });

  it('selecting an available table on TableSelection opens StaffOrder showing read-only table row', async () => {
    const user = userEvent.setup();
    renderPosFlow('/pos/tables');

    expect(await screen.findByText('Select a Table')).toBeInTheDocument();
    expect(await screen.findByText('Đang phục vụ: 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Bàn 07/i }));

    expect(await screen.findByText('Tạo đơn hàng')).toBeInTheDocument();
    const cartAside = screen.getByLabelText('Giỏ hàng hiện tại');
    expect(
      within(cartAside).getByText('Ngồi lại · Bàn 07 (Ban công)')
    ).toBeInTheDocument();
    expect(
      within(cartAside).queryByLabelText('Chọn bàn')
    ).not.toBeInTheDocument();
  });
});
