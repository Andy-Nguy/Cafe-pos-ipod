import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  OrderStatusEnum,
  OrderTypeEnum,
  PaymentMethodEnum,
  PaymentStatusEnum,
  PermissionCodeEnum,
  PrintJobStatusEnum,
} from '@ipos/shared';
import { describe, expect, it, vi } from 'vitest';
import { OrderEntity, PaymentEntity } from '../database/entities';
import { IRequestUser } from '../decorators/current-user.decorator';
import { PaymentsService } from './payments.service';

const CASHIER_USER: IRequestUser = {
  userId: 'cashier-uuid-1',
  email: 'cashier@cafepos.vn',
  fullName: 'Nguyễn Phương Anh',
  roles: [{ id: 4, code: 'cashier', displayName: 'Thu ngân', isSystem: true }],
  permissions: [PermissionCodeEnum.PROCESS_PAYMENT],
  mustChangePassword: false,
};

function createPaymentsMocks(orderOverride: Partial<OrderEntity> = {}) {
  const lockedOrder: OrderEntity = {
    id: 50,
    orderCode: 'NV-20261210-0050',
    shiftId: 1,
    cashierId: 'cashier-uuid-1',
    orderType: OrderTypeEnum.DINE_IN,
    tableLabel: 'Bàn 05',
    deliveryName: null,
    deliveryAddress: null,
    note: null,
    status: OrderStatusEnum.UNPAID,
    subtotal: 189000,
    discountAmount: 0,
    surchargeAmount: 0,
    totalAmount: 189000,
    paidAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...orderOverride,
  };

  let pendingPayment: PaymentEntity | null = {
    id: 9,
    orderId: 50,
    method: PaymentMethodEnum.QR_TRANSFER,
    status: PaymentStatusEnum.PENDING,
    amountDue: 189000,
    amountReceived: 0,
    changeAmount: 0,
    referenceCode: 'NOVA0050ABCD',
    bankTransactionId: null,
    qrPayload: 'https://img.vietqr.io/image/MB-090123456789-compact2.png',
    confirmedBy: null,
    confirmedAt: null,
    note: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const txOrderRepo = {
    createQueryBuilder: vi.fn(() => ({
      setLock: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(lockedOrder),
    })),
    update: vi.fn().mockResolvedValue(undefined),
  };

  const txItemRepo = {
    update: vi.fn().mockResolvedValue(undefined),
    find: vi.fn().mockResolvedValue([
      {
        id: 1,
        orderId: 50,
        productId: 1,
        productCode: 'CF01',
        productName: 'Cà phê sữa đá',
        sizeCode: 'M',
        quantity: 2,
        toppingsJson: [],
      },
    ]),
  };

  const txPaymentRepo = {
    update: vi.fn().mockResolvedValue(undefined),
    findOne: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
      if (where.bankTransactionId === 'DUP-TX-001') {
        return { id: 999, bankTransactionId: 'DUP-TX-001' };
      }
      if (where.bankTransactionId) {
        return null;
      }
      return pendingPayment;
    }),
    create: vi.fn((d: Partial<PaymentEntity>) => ({ id: 77, createdAt: new Date(), ...d })),
    save: vi.fn(async (p: PaymentEntity) => ({ id: p.id ?? 77, createdAt: new Date(), ...p })),
  };

  const txInvRepo = {
    createQueryBuilder: vi.fn(() => ({
      insert: vi.fn().mockReturnThis(),
      into: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      orIgnore: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue(undefined),
    })),
  };

  const txBarRepo = {
    create: vi.fn((d: Record<string, unknown>) => ({ id: 30, createdAt: new Date(), ...d })),
    save: vi.fn(async (d: Record<string, unknown>) => d),
  };

  const txPrintRepo = {
    create: vi.fn((d: Record<string, unknown>) => ({ id: 40, createdAt: new Date(), ...d })),
    save: vi.fn(async (d: Record<string, unknown>) => d),
  };

  const dataSource = {
    transaction: vi.fn(async (cb: (m: unknown) => Promise<void>) =>
      cb({
        getRepository: (entity: { name: string }) => {
          switch (entity.name) {
            case 'OrderEntity':
              return txOrderRepo;
            case 'OrderItemEntity':
              return txItemRepo;
            case 'PaymentEntity':
              return txPaymentRepo;
            case 'InventoryTransactionEntity':
              return txInvRepo;
            case 'BarTicketEntity':
              return txBarRepo;
            case 'PrintJobEntity':
              return txPrintRepo;
            default:
              throw new Error(`Unexpected repo ${entity.name}`);
          }
        },
      })
    ),
  };

  const configService = {
    get: vi.fn((_k: string, def: string) => def),
  };

  const ordersService = {
    findOne: vi.fn().mockResolvedValue({
      ...lockedOrder,
      status: OrderStatusEnum.PAID,
      items: [],
    }),
  };

  const auditLogsService = { record: vi.fn().mockResolvedValue(undefined) };

  const service = new PaymentsService(
    { findOne: vi.fn().mockResolvedValue(lockedOrder) } as never,
    { findOne: vi.fn().mockResolvedValue(pendingPayment) } as never,
    dataSource as never,
    configService as never,
    ordersService as never,
    auditLogsService as never
  );

  return {
    service,
    setPendingPayment: (p: PaymentEntity | null) => {
      pendingPayment = p;
    },
  };
}

describe('PaymentsService (UC-07 Cash & UC-08 QR)', () => {
  it('UC-07: rejects cash payment when customer tenders less than totalAmount', async () => {
    const { service } = createPaymentsMocks();

    await expect(
      service.payByCash(CASHIER_USER, 50, { amountReceived: 100000 })
    ).rejects.toThrowError(BadRequestException);
  });

  it('UC-07: rejects double payment when order is already PAID', async () => {
    const { service } = createPaymentsMocks({ status: OrderStatusEnum.PAID });

    await expect(
      service.payByCash(CASHIER_USER, 50, { amountReceived: 200000 })
    ).rejects.toThrowError(ConflictException);
  });

  it('UC-07: completes cash payment, computes change, creates bar ticket & tolerates printer failure', async () => {
    const { service } = createPaymentsMocks();

    const result = await service.payByCash(CASHIER_USER, 50, {
      amountReceived: 200000,
      simulatePrinterError: true,
    });

    expect(result.payment.changeAmount).toBe(11000);
    expect(result.barTicket.ticketCode).toBe('BAR-20261210-0050');
    expect(result.inventoryDeductedCount).toBe(1);
    expect(result.printJobs).toHaveLength(2);
    expect(result.printJobs[0].status).toBe(PrintJobStatusEnum.FAILED);
    expect(result.printWarning).toMatch(/máy in/i);
  });

  it('UC-08: rejects QR confirm on wrong referenceCode, underpayment, or duplicate bankTransactionId', async () => {
    const { service } = createPaymentsMocks();

    await expect(
      service.confirmQrPayment(CASHIER_USER, 50, {
        referenceCode: 'WRONGREF',
        paidAmount: 189000,
      })
    ).rejects.toThrowError(/Sai mã tham chiếu/i);

    await expect(
      service.confirmQrPayment(CASHIER_USER, 50, {
        referenceCode: 'NOVA0050ABCD',
        paidAmount: 150000,
      })
    ).rejects.toThrowError(/chưa đủ/i);

    await expect(
      service.confirmQrPayment(CASHIER_USER, 50, {
        referenceCode: 'NOVA0050ABCD',
        paidAmount: 189000,
        bankTransactionId: 'DUP-TX-001',
      })
    ).rejects.toThrowError(ConflictException);
  });

  it('UC-08: confirms valid QR transfer and transitions order to PAID with bar ticket & print jobs', async () => {
    const { service } = createPaymentsMocks();

    const result = await service.confirmQrPayment(CASHIER_USER, 50, {
      referenceCode: 'NOVA0050ABCD',
      paidAmount: 189000,
      bankTransactionId: 'FT2612100001',
    });

    expect(result.payment.status).toBe(PaymentStatusEnum.CONFIRMED);
    expect(result.payment.bankTransactionId).toBe('FT2612100001');
    expect(result.printWarning).toBeNull();
    expect(result.printJobs[0].status).toBe(PrintJobStatusEnum.QUEUED);
  });
});
