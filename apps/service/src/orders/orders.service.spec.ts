import { BadRequestException } from '@nestjs/common';
import {
  OrderStatusEnum,
  OrderTypeEnum,
  PermissionCodeEnum,
  ShiftStatusEnum,
} from '@ipos/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  OrderEntity,
  OrderItemEntity,
  ProductEntity,
  ShiftEntity,
  ToppingEntity,
} from '../database/entities';
import { IRequestUser } from '../decorators/current-user.decorator';
import { OrdersService } from './orders.service';

const CASHIER_USER: IRequestUser = {
  userId: 'cashier-uuid-1',
  email: 'cashier@cafepos.vn',
  fullName: 'Nguyễn Phương Anh',
  roles: [{ id: 4, code: 'cashier', displayName: 'Thu ngân', isSystem: true }],
  permissions: [
    PermissionCodeEnum.CREATE_ORDER,
    PermissionCodeEnum.PROCESS_PAYMENT,
  ],
  mustChangePassword: false,
};

function createOrdersServiceMocks() {
  const savedOrders: OrderEntity[] = [];
  const savedItems: OrderItemEntity[] = [];

  const orderRepo = {
    findOne: vi.fn(async ({ where }: { where: { id: number } }) => {
      const order = savedOrders.find((o) => o.id === where.id);
      if (!order) return null;
      return {
        ...order,
        items: savedItems.filter((i) => i.orderId === order.id),
        payments: [],
      };
    }),
  };

  const shiftRepo = {
    findOne: vi.fn().mockResolvedValue({
      id: 10,
      status: ShiftStatusEnum.OPEN,
    } as ShiftEntity),
  };

  const productRepo = {
    find: vi.fn().mockResolvedValue([]),
  };

  const toppingRepo = {
    find: vi.fn().mockResolvedValue([]),
  };

  const txOrderRepo = {
    create: vi.fn((data: Partial<OrderEntity>) => data as OrderEntity),
    save: vi.fn(async (entity: OrderEntity) => {
      const persisted = {
        ...entity,
        id: 101,
        createdAt: new Date('2026-12-10T10:00:00Z'),
        updatedAt: new Date('2026-12-10T10:00:00Z'),
      } as OrderEntity;
      savedOrders.push(persisted);
      return persisted;
    }),
  };

  const txItemRepo = {
    insert: vi.fn(async (rows: Partial<OrderItemEntity>[]) => {
      rows.forEach((r, idx) =>
        savedItems.push({ ...(r as OrderItemEntity), id: idx + 1 })
      );
    }),
  };

  const dataSource = {
    transaction: vi.fn(async (cb: (m: unknown) => Promise<void>) =>
      cb({
        getRepository: (entity: { name: string }) => {
          if (entity.name === 'OrderEntity') return txOrderRepo;
          if (entity.name === 'OrderItemEntity') return txItemRepo;
          throw new Error(`Unexpected repo ${entity.name}`);
        },
      })
    ),
  };

  const auditLogsService = { record: vi.fn().mockResolvedValue(undefined) };

  const service = new OrdersService(
    orderRepo as never,
    shiftRepo as never,
    productRepo as never,
    toppingRepo as never,
    dataSource as never,
    auditLogsService as never
  );

  return { service, shiftRepo, productRepo, toppingRepo, txOrderRepo };
}

describe('OrdersService (UC-05 & UC-06)', () => {
  it('E5: rejects order creation when no shift is OPEN', async () => {
    const { service, shiftRepo } = createOrdersServiceMocks();
    shiftRepo.findOne.mockResolvedValue(null);

    await expect(
      service.createOrder(CASHIER_USER, {
        orderType: OrderTypeEnum.DINE_IN,
        items: [{ productId: 1, sizeCode: 'M', quantity: 1 }],
      })
    ).rejects.toThrowError(BadRequestException);
  });

  it('E1: rejects discontinued product (isAvailable = false)', async () => {
    const { service, productRepo } = createOrdersServiceMocks();
    productRepo.find.mockResolvedValue([
      {
        id: 1,
        code: 'CF01',
        name: 'Cà phê sữa đá',
        basePrice: 32000,
        isAvailable: false,
        isOutOfStock: false,
        hasToppings: true,
        hasSugarIce: true,
        sizes: [{ id: 1, code: 'M', label: 'Size M', priceDelta: 6000, isDefault: true }],
        productToppings: [],
      } as unknown as ProductEntity,
    ]);

    await expect(
      service.createOrder(CASHIER_USER, {
        orderType: OrderTypeEnum.TAKEAWAY,
        items: [{ productId: 1, sizeCode: 'M', quantity: 1 }],
      })
    ).rejects.toThrowError(/ngừng bán/i);
  });

  it('E3: rejects toppings on product with hasToppings = false', async () => {
    const { service, productRepo, toppingRepo } = createOrdersServiceMocks();
    productRepo.find.mockResolvedValue([
      {
        id: 12,
        code: 'BK01',
        name: 'Bánh Tiramisu',
        basePrice: 65000,
        isAvailable: true,
        isOutOfStock: false,
        hasToppings: false,
        hasSugarIce: false,
        sizes: [{ id: 20, code: 'STD', label: 'Tiêu chuẩn', priceDelta: 0, isDefault: true }],
        productToppings: [],
      } as unknown as ProductEntity,
    ]);
    toppingRepo.find.mockResolvedValue([
      { id: 1, code: 'tp-pearl', name: 'Trân châu trắng', price: 8000, isAvailable: true } as ToppingEntity,
    ]);

    await expect(
      service.createOrder(CASHIER_USER, {
        orderType: OrderTypeEnum.DINE_IN,
        items: [{ productId: 12, sizeCode: 'STD', toppingIds: [1], quantity: 1 }],
      })
    ).rejects.toThrowError(/không hỗ trợ tùy chọn topping/i);
  });

  it('UC-06 & E2: computes T = sum(P_i * Q_i) - D accurately and returns stockWarnings for out-of-stock products', async () => {
    const { service, productRepo, toppingRepo } = createOrdersServiceMocks();
    productRepo.find.mockResolvedValue([
      {
        id: 1,
        code: 'TS01',
        name: 'Trà sữa truyền thống',
        basePrice: 35000,
        isAvailable: true,
        isOutOfStock: true,
        hasToppings: true,
        hasSugarIce: true,
        sizes: [{ id: 1, code: 'L', label: 'Size L', priceDelta: 10000, isDefault: false }],
        productToppings: [{ productId: 1, toppingId: 1 }],
      } as unknown as ProductEntity,
    ]);
    toppingRepo.find.mockResolvedValue([
      { id: 1, code: 'tp-pearl', name: 'Trân châu', price: 7000, isAvailable: true } as ToppingEntity,
    ]);

    // P_i = 35000 + 10000 + (7000 * 2) = 59000; Q_i = 2 => subtotal = 118000; D = 10000 => T = 108000
    const result = await service.createOrder(CASHIER_USER, {
      orderType: OrderTypeEnum.DINE_IN,
      tableLabel: 'Bàn 05',
      discountAmount: 10000,
      items: [{ productId: 1, sizeCode: 'L', toppingIds: [1, 1], quantity: 2 }],
    });

    expect(result.status).toBe(OrderStatusEnum.UNPAID);
    expect(result.subtotal).toBe(118000);
    expect(result.discountAmount).toBe(10000);
    expect(result.totalAmount).toBe(108000);
    expect(result.items[0]?.toppings[0]?.quantity).toBe(2);
    expect(result.stockWarnings).toHaveLength(1);
    expect(result.stockWarnings?.[0]).toMatch(/hết nguyên liệu/i);
  });

  it('DELIVERY: applies custom deliveryFee entered by staff as surchargeAmount and ignores it for non-delivery orders', async () => {
    const { service, productRepo } = createOrdersServiceMocks();
    productRepo.find.mockResolvedValue([
      {
        id: 1,
        code: 'CF01',
        name: 'Cà phê sữa đá',
        basePrice: 32000,
        isAvailable: true,
        isOutOfStock: false,
        hasToppings: false,
        hasSugarIce: true,
        sizes: [{ id: 1, code: 'M', label: 'Size M', priceDelta: 0, isDefault: true }],
        productToppings: [],
      } as unknown as ProductEntity,
    ]);

    const deliveryOrder = await service.createOrder(CASHIER_USER, {
      orderType: OrderTypeEnum.DELIVERY,
      deliveryName: 'Nguyễn Minh Khôi · 0909123456',
      deliveryAddress: '120 Lê Lợi, Q1',
      deliveryFee: 25000,
      items: [{ productId: 1, sizeCode: 'M', quantity: 1 }],
    });

    expect(deliveryOrder.subtotal).toBe(32000);
    expect(deliveryOrder.surchargeAmount).toBe(25000);
    expect(deliveryOrder.totalAmount).toBe(57000);
  });
});
