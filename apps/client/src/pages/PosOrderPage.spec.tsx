import { StrictMode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfigProvider } from 'antd';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BarTicketStatusEnum,
  OrderItemStatusEnum,
  OrderStatusEnum,
  OrderTypeEnum,
  PaymentMethodEnum,
  PaymentStatusEnum,
  PermissionCodeEnum,
  PrintJobStatusEnum,
  PrintJobTypeEnum,
  ShiftStatusEnum,
  AccountStatusEnum,
  type IOrderDetail,
  type IPosMenuResponse,
  type IShiftInfo,
  type IUserProfile,
} from '@ipos/shared';
import { AuthProvider } from '../contexts/AuthContext';
import { authApi } from '../services/auth.service';
import { posApi } from '../services/pos.service';
import { PosOrderPage } from './PosOrderPage';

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

const BARISTA_USER: IUserProfile = {
  id: 'user-2',
  email: 'barista@cafepos.vn',
  fullName: 'Trần Minh Tuấn',
  phone: '0907654321',
  accountStatus: AccountStatusEnum.ACTIVE,
  mustChangePassword: false,
  roles: [{ id: 5, code: 'barista', displayName: 'Pha chế', isSystem: true }],
  permissions: [PermissionCodeEnum.VIEW_POS_MENU],
};

const MOCK_MENU: IPosMenuResponse = {
  categories: [
    { id: 1, code: 'coffee', name: 'Cà phê', icon: 'coffee', sortOrder: 1, isActive: true },
    { id: 2, code: 'bakery', name: 'Bánh', icon: 'cake-slice', sortOrder: 2, isActive: true },
  ],
  toppings: [
    { id: 10, code: 'tp-pearl', name: 'Trân châu trắng', price: 8000, isAvailable: true, sortOrder: 1 },
  ],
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
      hasToppings: true,
      hasSugarIce: true,
      sortOrder: 1,
      sizes: [
        { id: 1, code: 'S', label: 'Size S', priceDelta: 0, isDefault: false, sortOrder: 1 },
        { id: 2, code: 'M', label: 'Size M', priceDelta: 6000, isDefault: true, sortOrder: 2 },
      ],
      toppings: [
        { id: 10, code: 'tp-pearl', name: 'Trân châu trắng', price: 8000, isAvailable: true, sortOrder: 1 },
      ],
    },
    {
      id: 2,
      code: 'CF02',
      categoryId: 1,
      categoryName: 'Cà phê',
      name: 'Bạc xỉu (Ngừng bán)',
      basePrice: 35000,
      imageUrl: null,
      badge: '',
      isAvailable: false,
      isOutOfStock: false,
      hasToppings: true,
      hasSugarIce: true,
      sortOrder: 2,
      sizes: [{ id: 3, code: 'M', label: 'Size M', priceDelta: 0, isDefault: true, sortOrder: 1 }],
      toppings: [],
    },
    {
      id: 3,
      code: 'BK01',
      categoryId: 2,
      categoryName: 'Bánh',
      name: 'Bánh Tiramisu',
      basePrice: 65000,
      imageUrl: null,
      badge: 'Mới',
      isAvailable: true,
      isOutOfStock: true,
      hasToppings: false,
      hasSugarIce: false,
      sortOrder: 3,
      sizes: [{ id: 4, code: 'STD', label: 'Tiêu chuẩn', priceDelta: 0, isDefault: true, sortOrder: 1 }],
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

const CREATED_ORDER: IOrderDetail = {
  id: 101,
  orderCode: 'NV-20261210-0101',
  shiftId: 1,
  cashierId: 'user-1',
  orderType: OrderTypeEnum.DINE_IN,
  tableLabel: 'Bàn 05',
  deliveryName: null,
  deliveryAddress: null,
  note: null,
  status: OrderStatusEnum.UNPAID,
  subtotal: 38000,
  discountAmount: 0,
  surchargeAmount: 0,
  totalAmount: 38000,
  paidAt: null,
  createdAt: '2026-12-10T08:00:00.000Z',
  updatedAt: '2026-12-10T08:00:00.000Z',
  items: [
    {
      id: 1,
      productId: 1,
      productCode: 'CF01',
      productName: 'Cà phê sữa đá',
      basePrice: 32000,
      sizeCode: 'M',
      sizePriceDelta: 6000,
      sugarLevel: '70%',
      iceLevel: 'Bình thường',
      toppings: [],
      toppingsTotal: 0,
      unitPrice: 38000,
      quantity: 1,
      lineTotal: 38000,
      note: null,
      itemStatus: OrderItemStatusEnum.NEW,
    },
  ],
};

const EXISTING_PAID_ORDER: IOrderDetail = {
  ...CREATED_ORDER,
  id: 99,
  orderCode: 'NV-20261210-0099',
  status: OrderStatusEnum.PAID,
  paidAt: '2026-12-10T07:45:00.000Z',
  payments: [
    {
      id: 12,
      orderId: 99,
      method: PaymentMethodEnum.CASH,
      status: PaymentStatusEnum.CONFIRMED,
      amountDue: 38000,
      amountReceived: 50000,
      changeAmount: 12000,
      referenceCode: null,
      bankTransactionId: null,
      qrPayload: null,
      confirmedBy: 'user-1',
      confirmedAt: '2026-12-10T07:45:00.000Z',
      note: null,
      createdAt: '2026-12-10T07:45:00.000Z',
    },
  ],
};

function renderPosPage() {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={['/pos']}>
        <ConfigProvider theme={{ token: { motion: false } }}>
          <AuthProvider>
            <PosOrderPage />
          </AuthProvider>
        </ConfigProvider>
      </MemoryRouter>
    </StrictMode>
  );
}

describe('PosOrderPage (UC-05, UC-06, UC-07, UC-08 + SCR-03/SCR-04 live API integration)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authApi, 'refresh').mockResolvedValue({
      accessToken: 'mock-access-token',
      user: CASHIER_USER,
    });
    vi.spyOn(posApi, 'getMenu').mockResolvedValue(MOCK_MENU);
    vi.spyOn(posApi, 'getCurrentShift').mockResolvedValue(OPEN_SHIFT);
    vi.spyOn(posApi, 'listOrders').mockImplementation(async (params) => {
      if (params?.status === OrderStatusEnum.PAID) {
        return {
          items: [EXISTING_PAID_ORDER],
          total: 1,
          page: 1,
          limit: 10,
          totalPages: 1,
        };
      }
      return {
        items: [],
        total: 0,
        page: 1,
        limit: 50,
        totalPages: 0,
      };
    });
  });

  it('UC-05 E5: prompts to open shift when no shift is active and calls posApi.openShift', async () => {
    const user = userEvent.setup();
    vi.spyOn(posApi, 'getCurrentShift').mockResolvedValue(null);
    const openShiftSpy = vi
      .spyOn(posApi, 'openShift')
      .mockResolvedValue(OPEN_SHIFT);

    renderPosPage();

    expect(
      await screen.findByText(/Chưa có ca làm việc đang mở/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mở ca làm việc' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: 'Mở ca bán hàng' })
    );

    await waitFor(() => {
      expect(openShiftSpy).toHaveBeenCalledWith({
        openingCash: 1000000,
        note: null,
      });
    });
    expect(await screen.findByText(/Ca #1 đang mở/i)).toBeInTheDocument();
  });

  it('UC-05 E1/E2/E3: blocks discontinued product, shows stock warning, and hides toppings on bakery item', async () => {
    const user = userEvent.setup();
    renderPosPage();

    expect(await screen.findByText(/Ca #1 đang mở/i)).toBeInTheDocument();
    expect(await screen.findByText('Cà phê sữa đá')).toBeInTheDocument();

    // E1: Discontinued button is disabled
    expect(
      screen.getByRole('button', { name: 'Thêm nhanh Bạc xỉu (Ngừng bán)' })
    ).toBeDisabled();

    // E2 & E3: Open Bánh Tiramisu (isOutOfStock=true, hasToppings=false, hasSugarIce=false)
    await user.click(screen.getByText('Bánh Tiramisu'));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/Cảnh báo tồn kho/i)
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByText('Toppings Selection')
    ).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Sugar Level')).not.toBeInTheDocument();

    // Switch product inside SCR-03 to Cà phê sữa đá -> supports Size, Sugar/Ice, and multi-qty Toppings
    await user.selectOptions(
      within(dialog).getByLabelText('Chọn sản phẩm tùy chỉnh'),
      '1'
    );
    expect(within(dialog).getByText('Size Selection')).toBeInTheDocument();
    expect(within(dialog).getByText('Toppings Selection')).toBeInTheDocument();

    // Toggle Trân châu trắng (+8.000đ) and increment quantity to x2 (+16.000đ)
    await user.click(
      within(dialog).getByRole('button', { name: /Trân châu trắng/i })
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Tăng Trân châu trắng' })
    );
    expect(within(dialog).getByText('+16.000đ')).toBeInTheDocument();

    // Add to Order -> renders "Trân châu trắng x2" in cart
    await user.click(
      within(dialog).getByRole('button', { name: /Add to Order/i })
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const cartAside = screen.getByLabelText('Giỏ hàng hiện tại');
    expect(
      within(cartAside).getByText(/Trân châu trắng x2/i)
    ).toBeInTheDocument();
  });

  it('UC-05/06/07 SCR-04: displays 3-column summary + audit log, validates insufficient cash, and completes cash payment', async () => {
    const user = userEvent.setup();
    const createOrderSpy = vi
      .spyOn(posApi, 'createOrder')
      .mockResolvedValue(CREATED_ORDER);
    const payCashSpy = vi.spyOn(posApi, 'payByCash').mockResolvedValue({
      order: { ...CREATED_ORDER, status: OrderStatusEnum.PAID },
      payment: {
        id: 1,
        orderId: 101,
        method: PaymentMethodEnum.CASH,
        status: PaymentStatusEnum.CONFIRMED,
        amountDue: 38000,
        amountReceived: 100000,
        changeAmount: 62000,
        referenceCode: null,
        bankTransactionId: null,
        qrPayload: null,
        confirmedBy: 'user-1',
        confirmedAt: '2026-12-10T08:01:00.000Z',
        note: null,
        createdAt: '2026-12-10T08:01:00.000Z',
      },
      barTicket: {
        id: 1,
        orderId: 101,
        ticketCode: 'BAR-20261210-0101',
        status: BarTicketStatusEnum.QUEUED,
        createdAt: '2026-12-10T08:01:00.000Z',
      },
      printJobs: [
        {
          id: 1,
          orderId: 101,
          jobType: PrintJobTypeEnum.BAR_TICKET,
          status: PrintJobStatusEnum.QUEUED,
          errorMessage: null,
          createdAt: '2026-12-10T08:01:00.000Z',
        },
      ],
      inventoryDeductedCount: 1,
      printWarning: null,
    });

    renderPosPage();
    expect(await screen.findByText(/Ca #1 đang mở/i)).toBeInTheDocument();
    expect(await screen.findByText('Cà phê sữa đá')).toBeInTheDocument();

    // Add item & open SCR-04 checkout
    await user.click(
      screen.getByRole('button', { name: 'Thêm nhanh Cà phê sữa đá' })
    );
    const cartAside = screen.getByLabelText('Giỏ hàng hiện tại');
    await user.click(
      within(cartAside).getByRole('button', { name: /THANH TOÁN \(F9\)/i })
    );

    await waitFor(() => {
      expect(createOrderSpy).toHaveBeenCalledTimes(1);
    });

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Order Summary')).toBeInTheDocument();
    expect(within(dialog).getByText('Payment Confirmation')).toBeInTheDocument();
    expect(within(dialog).getByText('Authorized')).toBeInTheDocument();
    // Live Transaction & Cashier Audit Log renders paid order from Backend
    expect(
      await within(dialog).findByText('NV-20261210-0099')
    ).toBeInTheDocument();

    const cashInput = within(dialog).getByLabelText(/Tiền khách đưa/i);

    // Insufficient cash disables Confirm Payment button
    await user.clear(cashInput);
    await user.type(cashInput, '10000');
    expect(within(dialog).getByText(/Khách đưa thiếu/i)).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Confirm Payment' })
    ).toBeDisabled();

    // Quick cash 100.000đ -> confirms payment
    await user.click(within(dialog).getByRole('button', { name: '100.000đ' }));
    await user.click(
      within(dialog).getByRole('button', { name: 'Confirm Payment' })
    );

    await waitFor(() => {
      expect(payCashSpy).toHaveBeenCalledWith(101, { amountReceived: 100000 });
    });
    expect(await within(dialog).findByText('Payment Successful')).toBeInTheDocument();
    expect(await within(dialog).findByText('BAR-20261210-0101')).toBeInTheDocument();
  });

  it('UC-08 SCR-04: initiates QR transfer (UNPAID) and confirms after reconciling reference code and amount', async () => {
    const user = userEvent.setup();
    vi.spyOn(posApi, 'createOrder').mockResolvedValue(CREATED_ORDER);
    const initQrSpy = vi.spyOn(posApi, 'initiateQrPayment').mockResolvedValue({
      payment: {
        id: 5,
        orderId: 101,
        method: PaymentMethodEnum.QR_TRANSFER,
        status: PaymentStatusEnum.PENDING,
        amountDue: 38000,
        amountReceived: 0,
        changeAmount: 0,
        referenceCode: 'NOVA0101XYZ',
        bankTransactionId: null,
        qrPayload: 'https://img.vietqr.io/image/MB-090123456789-compact2.png',
        confirmedBy: null,
        confirmedAt: null,
        note: null,
        createdAt: '2026-12-10T08:01:00.000Z',
      },
      bankName: 'MB Bank',
      accountNo: '090123456789',
      accountName: 'NOVA COFFEE POS',
    });
    const confirmQrSpy = vi
      .spyOn(posApi, 'confirmQrPayment')
      .mockResolvedValue({
        order: { ...CREATED_ORDER, status: OrderStatusEnum.PAID },
        payment: {
          id: 5,
          orderId: 101,
          method: PaymentMethodEnum.QR_TRANSFER,
          status: PaymentStatusEnum.CONFIRMED,
          amountDue: 38000,
          amountReceived: 38000,
          changeAmount: 0,
          referenceCode: 'NOVA0101XYZ',
          bankTransactionId: 'FT26121099',
          qrPayload: null,
          confirmedBy: 'user-1',
          confirmedAt: '2026-12-10T08:02:00.000Z',
          note: null,
          createdAt: '2026-12-10T08:01:00.000Z',
        },
        barTicket: {
          id: 2,
          orderId: 101,
          ticketCode: 'BAR-20261210-0101',
          status: BarTicketStatusEnum.QUEUED,
          createdAt: '2026-12-10T08:02:00.000Z',
        },
        printJobs: [],
        inventoryDeductedCount: 1,
        printWarning: null,
      });

    renderPosPage();
    expect(await screen.findByText(/Ca #1 đang mở/i)).toBeInTheDocument();
    expect(await screen.findByText('Cà phê sữa đá')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Thêm nhanh Cà phê sữa đá' })
    );
    await user.click(
      screen.getByRole('button', { name: /THANH TOÁN \(F9\)/i })
    );

    const dialog = await screen.findByRole('dialog');
    await user.click(
      within(dialog).getByRole('tab', { name: /QR Bank Transfer/i })
    );

    await waitFor(() => {
      expect(initQrSpy).toHaveBeenCalledWith(101);
    });
    expect(
      (await within(dialog).findAllByText('NOVA0101XYZ')).length
    ).toBeGreaterThanOrEqual(1);

    await user.type(
      within(dialog).getByLabelText(/Mã GD ngân hàng/i),
      'FT26121099'
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Xác nhận đã nhận tiền' })
    );

    await waitFor(() => {
      expect(confirmQrSpy).toHaveBeenCalledWith(101, {
        paymentId: 5,
        referenceCode: 'NOVA0101XYZ',
        paidAmount: 38000,
        bankTransactionId: 'FT26121099',
      });
    });
    expect(await within(dialog).findByText('Payment Successful')).toBeInTheDocument();
  });

  it('SCR-04 RBAC & Switch Cashier: restricts account without PROCESS_PAYMENT and unlocks after switching to authorized cashier', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'refresh').mockResolvedValue({
      accessToken: 'barista-token',
      user: BARISTA_USER,
    });
    const loginSpy = vi.spyOn(authApi, 'login').mockResolvedValue({
      accessToken: 'cashier-token',
      user: CASHIER_USER,
    });
    vi.spyOn(posApi, 'createOrder').mockResolvedValue(CREATED_ORDER);

    renderPosPage();
    expect(await screen.findByText(/Ca #1 đang mở/i)).toBeInTheDocument();
    expect(await screen.findByText('Cà phê sữa đá')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Thêm nhanh Cà phê sữa đá' })
    );
    await user.click(
      screen.getByRole('button', { name: /THANH TOÁN \(F9\)/i })
    );

    const checkoutDialog = await screen.findByRole('dialog');
    expect(within(checkoutDialog).getByText('Restricted')).toBeInTheDocument();
    expect(
      within(checkoutDialog).getByRole('button', { name: 'Confirm Payment' })
    ).toBeDisabled();

    // Switch Cashier via real authApi.login
    await user.click(
      within(checkoutDialog).getByRole('button', { name: 'Đổi thu ngân' })
    );
    const dialogs = await screen.findAllByRole('dialog');
    const authDialog = dialogs[dialogs.length - 1];

    const emailInput = within(authDialog).getByLabelText(/^Email nhân viên$/i);
    const passwordInput = within(authDialog).getByLabelText(/^Mật khẩu$/i);
    await user.clear(emailInput);
    await user.type(emailInput, 'cashier@cafepos.vn');
    await user.type(passwordInput, 'ChangeMe123!');
    await user.click(
      within(authDialog).getByRole('button', { name: 'Login & Switch Cashier' })
    );

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith({
        email: 'cashier@cafepos.vn',
        password: 'ChangeMe123!',
      });
    });

    await waitFor(() => {
      expect(within(checkoutDialog).getByText('Authorized')).toBeInTheDocument();
    });
    expect(
      within(checkoutDialog).getByRole('button', { name: 'Confirm Payment' })
    ).not.toBeDisabled();
  });
});
