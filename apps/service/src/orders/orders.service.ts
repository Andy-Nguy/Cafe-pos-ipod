import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  IOrderDetail,
  IOrderItemToppingSnapshot,
  IPaginatedResponse,
  OrderItemStatusEnum,
  OrderStatusEnum,
  OrderTypeEnum,
  ShiftStatusEnum,
} from '@ipos/shared';
import { DataSource, In, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  OrderEntity,
  OrderItemEntity,
  ProductEntity,
  ShiftEntity,
  ToppingEntity,
} from '../database/entities';
import { IRequestUser } from '../decorators/current-user.decorator';
import { CreateOrderDto, CreateOrderItemDto } from './dto/create-order.dto';
import { QueryOrdersDto } from './dto/query-orders.dto';

export const DEFAULT_DELIVERY_FEE_VND = 0;

interface PricedOrderItem {
  productId: number;
  productCode: string;
  productName: string;
  basePrice: number;
  sizeCode: string;
  sizePriceDelta: number;
  sugarLevel: string | null;
  iceLevel: string | null;
  toppingsJson: IOrderItemToppingSnapshot[];
  toppingsTotal: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  note: string | null;
}

/**
 * Handles UC-05 (Create/Update/Hold/Cancel Order) and UC-06 (Authoritative Server-Side Pricing).
 * Enforces E1 (unavailable product), E2 (out-of-stock warnings), E3 (no toppings allowed
 * when product.hasToppings is false), and E5 (active open shift required).
 */
@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepo: Repository<OrderEntity>,
    @InjectRepository(ShiftEntity)
    private readonly shiftRepo: Repository<ShiftEntity>,
    @InjectRepository(ProductEntity)
    private readonly productRepo: Repository<ProductEntity>,
    @InjectRepository(ToppingEntity)
    private readonly toppingRepo: Repository<ToppingEntity>,
    private readonly dataSource: DataSource,
    private readonly auditLogsService: AuditLogsService
  ) {}

  async findAll(
    query: QueryOrdersDto
  ): Promise<IPaginatedResponse<IOrderDetail>> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const qb = this.orderRepo
      .createQueryBuilder('order')
      .leftJoinAndSelect('order.items', 'item')
      .leftJoinAndSelect('order.payments', 'payment');

    if (query.status) {
      qb.andWhere('order.status = :status', { status: query.status });
    }

    qb.orderBy('order.createdAt', 'DESC')
      .addOrderBy('order.id', 'DESC')
      .skip(skip)
      .take(limit);

    const [orders, total] = await qb.getManyAndCount();
    return {
      items: orders.map((order) => this.mapOrderDetail(order)),
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  }

  async findOne(orderId: number): Promise<IOrderDetail> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId },
      relations: { items: true, payments: true },
    });
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }
    return this.mapOrderDetail(order);
  }

  async createOrder(
    currentUser: IRequestUser,
    dto: CreateOrderDto,
    ipAddress?: string | null
  ): Promise<IOrderDetail> {
    // E5: Require an open shift
    const openShift = await this.shiftRepo.findOne({
      where: { status: ShiftStatusEnum.OPEN },
      order: { openedAt: 'DESC' },
    });
    if (!openShift) {
      throw new BadRequestException(
        'Chưa có ca làm việc đang mở. Vui lòng mở ca trước khi tạo đơn.'
      );
    }

    const { pricedItems, subtotal, discountAmount, surchargeAmount, totalAmount, stockWarnings } =
      await this.priceAndValidateItems(dto);

    let createdOrderId = 0;

    await this.dataSource.transaction(async (manager) => {
      const txOrderRepo = manager.getRepository(OrderEntity);
      const txItemRepo = manager.getRepository(OrderItemEntity);

      const orderCode = this.generateOrderCode();
      const savedOrder = await txOrderRepo.save(
        txOrderRepo.create({
          orderCode,
          shiftId: openShift.id,
          cashierId: currentUser.userId,
          orderType: dto.orderType,
          tableLabel:
            dto.orderType === OrderTypeEnum.DINE_IN
              ? dto.tableLabel?.trim() || 'Bàn 01'
              : null,
          deliveryName:
            dto.orderType === OrderTypeEnum.DELIVERY
              ? dto.deliveryName?.trim() || null
              : null,
          deliveryAddress:
            dto.orderType === OrderTypeEnum.DELIVERY
              ? dto.deliveryAddress?.trim() || null
              : null,
          note: dto.note?.trim() || null,
          status: OrderStatusEnum.UNPAID,
          subtotal,
          discountAmount,
          surchargeAmount,
          totalAmount,
          paidAt: null,
        })
      );
      createdOrderId = savedOrder.id;

      await txItemRepo.insert(
        pricedItems.map((item) => ({
          orderId: createdOrderId,
          productId: item.productId,
          productCode: item.productCode,
          productName: item.productName,
          basePrice: item.basePrice,
          sizeCode: item.sizeCode,
          sizePriceDelta: item.sizePriceDelta,
          sugarLevel: item.sugarLevel,
          iceLevel: item.iceLevel,
          toppingsJson: item.toppingsJson,
          toppingsTotal: item.toppingsTotal,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
          note: item.note,
          itemStatus: OrderItemStatusEnum.NEW,
        }))
      );

      await this.auditLogsService.record({
        actorUserId: currentUser.userId,
        action: 'ORDER_CREATE',
        summary: `Tạo đơn hàng ${orderCode} (${pricedItems.length} dòng món, tổng ${totalAmount.toLocaleString('vi-VN')}đ)`,
        entityType: 'order',
        entityId: String(createdOrderId),
        beforeJson: null,
        afterJson: {
          orderCode,
          status: OrderStatusEnum.UNPAID,
          subtotal,
          discountAmount,
          surchargeAmount,
          totalAmount,
        },
        ipAddress: ipAddress ?? null,
        manager,
      });
    });

    const detail = await this.findOne(createdOrderId);
    return { ...detail, stockWarnings };
  }

  async updateUnpaidOrder(
    currentUser: IRequestUser,
    orderId: number,
    dto: CreateOrderDto,
    ipAddress?: string | null
  ): Promise<IOrderDetail> {
    const existing = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }
    if (existing.status !== OrderStatusEnum.UNPAID) {
      throw new ConflictException(
        'Chỉ được phép chỉnh sửa đơn hàng đang ở trạng thái chưa thanh toán'
      );
    }

    const { pricedItems, subtotal, discountAmount, surchargeAmount, totalAmount, stockWarnings } =
      await this.priceAndValidateItems(dto);

    await this.dataSource.transaction(async (manager) => {
      const txOrderRepo = manager.getRepository(OrderEntity);
      const txItemRepo = manager.getRepository(OrderItemEntity);

      await txOrderRepo.update(
        { id: orderId },
        {
          orderType: dto.orderType,
          tableLabel:
            dto.orderType === OrderTypeEnum.DINE_IN
              ? dto.tableLabel?.trim() || 'Bàn 01'
              : null,
          deliveryName:
            dto.orderType === OrderTypeEnum.DELIVERY
              ? dto.deliveryName?.trim() || null
              : null,
          deliveryAddress:
            dto.orderType === OrderTypeEnum.DELIVERY
              ? dto.deliveryAddress?.trim() || null
              : null,
          note: dto.note?.trim() || null,
          subtotal,
          discountAmount,
          surchargeAmount,
          totalAmount,
        }
      );

      await txItemRepo.delete({ orderId });
      await txItemRepo.insert(
        pricedItems.map((item) => ({
          orderId,
          productId: item.productId,
          productCode: item.productCode,
          productName: item.productName,
          basePrice: item.basePrice,
          sizeCode: item.sizeCode,
          sizePriceDelta: item.sizePriceDelta,
          sugarLevel: item.sugarLevel,
          iceLevel: item.iceLevel,
          toppingsJson: item.toppingsJson,
          toppingsTotal: item.toppingsTotal,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
          note: item.note,
          itemStatus: OrderItemStatusEnum.NEW,
        }))
      );

      await this.auditLogsService.record({
        actorUserId: currentUser.userId,
        action: 'ORDER_UPDATE',
        summary: `Cập nhật đơn hàng ${existing.orderCode} (tổng mới ${totalAmount.toLocaleString('vi-VN')}đ)`,
        entityType: 'order',
        entityId: String(orderId),
        beforeJson: {
          subtotal: existing.subtotal,
          discountAmount: existing.discountAmount,
          totalAmount: existing.totalAmount,
        },
        afterJson: {
          subtotal,
          discountAmount,
          surchargeAmount,
          totalAmount,
        },
        ipAddress: ipAddress ?? null,
        manager,
      });
    });

    const detail = await this.findOne(orderId);
    return { ...detail, stockWarnings };
  }

  async cancelOrder(
    currentUser: IRequestUser,
    orderId: number,
    ipAddress?: string | null
  ): Promise<IOrderDetail> {
    const existing = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }
    if (existing.status !== OrderStatusEnum.UNPAID) {
      throw new ConflictException(
        'Không thể hủy đơn hàng đã thanh toán hoặc đã hủy'
      );
    }

    await this.dataSource.transaction(async (manager) => {
      await manager
        .getRepository(OrderEntity)
        .update({ id: orderId }, { status: OrderStatusEnum.CANCELLED });

      await this.auditLogsService.record({
        actorUserId: currentUser.userId,
        action: 'ORDER_CANCEL',
        summary: `Hủy đơn hàng chưa thanh toán ${existing.orderCode}`,
        entityType: 'order',
        entityId: String(orderId),
        beforeJson: { status: existing.status },
        afterJson: { status: OrderStatusEnum.CANCELLED },
        ipAddress: ipAddress ?? null,
        manager,
      });
    });

    return this.findOne(orderId);
  }

  /**
   * Computes authoritative UC-06 totals: T = sum(P_i * Q_i) - D + surcharge
   * while validating E1 (isAvailable), E2 (isOutOfStock), and E3 (hasToppings).
   */
  private async priceAndValidateItems(dto: CreateOrderDto): Promise<{
    pricedItems: PricedOrderItem[];
    subtotal: number;
    discountAmount: number;
    surchargeAmount: number;
    totalAmount: number;
    stockWarnings: string[];
  }> {
    const productIds = Array.from(
      new Set(dto.items.map((item) => item.productId))
    );
    const products = await this.productRepo.find({
      where: { id: In(productIds) },
      relations: { sizes: true, productToppings: true },
    });
    const productById = new Map(products.map((p) => [p.id, p]));

    const allToppingIds = Array.from(
      new Set(dto.items.flatMap((item) => item.toppingIds ?? []))
    );
    const toppings =
      allToppingIds.length > 0
        ? await this.toppingRepo.find({ where: { id: In(allToppingIds) } })
        : [];
    const toppingById = new Map(toppings.map((t) => [t.id, t]));

    const stockWarnings: string[] = [];
    const pricedItems: PricedOrderItem[] = [];

    for (const rawItem of dto.items) {
      const product = productById.get(rawItem.productId);
      if (!product) {
        throw new BadRequestException(
          `Sản phẩm ID=${rawItem.productId} không tồn tại`
        );
      }

      // E1: Discontinued product cannot be added
      if (!product.isAvailable) {
        throw new BadRequestException(
          `Sản phẩm "${product.name}" đã ngừng bán, không thể thêm vào đơn`
        );
      }

      // E2: Out-of-stock ingredient warning
      if (product.isOutOfStock) {
        stockWarnings.push(
          `Cảnh báo tồn kho: "${product.name}" đang sắp/hết nguyên liệu`
        );
      }

      const sizes = product.sizes ?? [];
      const selectedSize =
        sizes.find((s) => s.code === rawItem.sizeCode) ??
        sizes.find((s) => s.isDefault) ??
        sizes[0];
      if (!selectedSize) {
        throw new BadRequestException(
          `Sản phẩm "${product.name}" chưa được cấu hình kích cỡ`
        );
      }

      // E3: Validate toppings (supports repeated IDs for multi-quantity toppings)
      const rawToppingIds = rawItem.toppingIds ?? [];
      if (!product.hasToppings && rawToppingIds.length > 0) {
        throw new BadRequestException(
          `Sản phẩm "${product.name}" không hỗ trợ tùy chọn topping`
        );
      }

      const toppingQtyMap = new Map<number, number>();
      for (const toppingId of rawToppingIds) {
        toppingQtyMap.set(toppingId, (toppingQtyMap.get(toppingId) ?? 0) + 1);
      }

      const allowedToppingIds = new Set(
        (product.productToppings ?? []).map((pt) => pt.toppingId)
      );
      const toppingSnapshots: IOrderItemToppingSnapshot[] = [];
      let toppingsTotal = 0;

      for (const [toppingId, toppingQty] of toppingQtyMap.entries()) {
        const topping = toppingById.get(toppingId);
        if (!topping || !topping.isAvailable) {
          throw new BadRequestException(
            `Topping ID=${toppingId} không tồn tại hoặc đã ngừng bán`
          );
        }
        if (allowedToppingIds.size > 0 && !allowedToppingIds.has(toppingId)) {
          throw new BadRequestException(
            `Topping "${topping.name}" không áp dụng cho "${product.name}"`
          );
        }
        toppingSnapshots.push({
          id: topping.id,
          code: topping.code,
          name: topping.name,
          price: topping.price,
          quantity: toppingQty,
        });
        toppingsTotal += topping.price * toppingQty;
      }

      const unitPrice =
        product.basePrice + selectedSize.priceDelta + toppingsTotal;
      const lineTotal = unitPrice * rawItem.quantity;

      pricedItems.push({
        productId: product.id,
        productCode: product.code,
        productName: product.name,
        basePrice: product.basePrice,
        sizeCode: selectedSize.code,
        sizePriceDelta: selectedSize.priceDelta,
        sugarLevel: product.hasSugarIce ? rawItem.sugarLevel?.trim() || null : null,
        iceLevel: product.hasSugarIce ? rawItem.iceLevel?.trim() || null : null,
        toppingsJson: toppingSnapshots,
        toppingsTotal,
        unitPrice,
        quantity: rawItem.quantity,
        lineTotal,
        note: rawItem.note?.trim() || null,
      });
    }

    const subtotal = pricedItems.reduce((sum, item) => sum + item.lineTotal, 0);

    let discountAmount = 0;
    if (dto.discountAmount !== undefined) {
      discountAmount = dto.discountAmount;
    } else if (dto.discountPercent !== undefined && dto.discountPercent > 0) {
      discountAmount = Math.round((subtotal * dto.discountPercent) / 100);
    }

    if (discountAmount < 0 || discountAmount > subtotal) {
      throw new BadRequestException(
        'Số tiền giảm giá không hợp lệ (không được vượt quá tạm tính)'
      );
    }

    const surchargeAmount =
      dto.orderType === OrderTypeEnum.DELIVERY
        ? Math.max(0, Math.round(dto.deliveryFee ?? DEFAULT_DELIVERY_FEE_VND))
        : 0;

    // UC-06: T = sum(P_i * Q_i) - D (+ delivery surcharge if applicable)
    const totalAmount = Math.max(0, subtotal - discountAmount + surchargeAmount);

    return {
      pricedItems,
      subtotal,
      discountAmount,
      surchargeAmount,
      totalAmount,
      stockWarnings: Array.from(new Set(stockWarnings)),
    };
  }

  private generateOrderCode(): string {
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const suffix = `${String(now.getTime()).slice(-4)}${Math.floor(10 + Math.random() * 89)}`;
    return `NV-${ymd}-${suffix}`;
  }

  mapOrderDetail(order: OrderEntity): IOrderDetail {
    return {
      id: order.id,
      orderCode: order.orderCode,
      shiftId: order.shiftId,
      cashierId: order.cashierId,
      orderType: order.orderType,
      tableLabel: order.tableLabel ?? null,
      deliveryName: order.deliveryName ?? null,
      deliveryAddress: order.deliveryAddress ?? null,
      note: order.note ?? null,
      status: order.status,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      surchargeAmount: order.surchargeAmount,
      totalAmount: order.totalAmount,
      paidAt:
        order.paidAt instanceof Date
          ? order.paidAt.toISOString()
          : order.paidAt
            ? String(order.paidAt)
            : null,
      createdAt:
        order.createdAt instanceof Date
          ? order.createdAt.toISOString()
          : String(order.createdAt),
      updatedAt:
        order.updatedAt instanceof Date
          ? order.updatedAt.toISOString()
          : String(order.updatedAt),
      items: (order.items ?? [])
        .slice()
        .sort((a, b) => a.id - b.id)
        .map((item) => ({
          id: item.id,
          productId: item.productId,
          productCode: item.productCode,
          productName: item.productName,
          basePrice: item.basePrice,
          sizeCode: item.sizeCode,
          sizePriceDelta: item.sizePriceDelta,
          sugarLevel: item.sugarLevel ?? null,
          iceLevel: item.iceLevel ?? null,
          toppings: item.toppingsJson ?? [],
          toppingsTotal: item.toppingsTotal,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
          note: item.note ?? null,
          itemStatus: item.itemStatus,
        })),
      payments: (order.payments ?? [])
        .slice()
        .sort((a, b) => b.id - a.id)
        .map((p) => ({
          id: p.id,
          orderId: p.orderId,
          method: p.method,
          status: p.status,
          amountDue: p.amountDue,
          amountReceived: p.amountReceived,
          changeAmount: p.changeAmount,
          referenceCode: p.referenceCode ?? null,
          bankTransactionId: p.bankTransactionId ?? null,
          qrPayload: p.qrPayload ?? null,
          confirmedBy: p.confirmedBy ?? null,
          confirmedAt:
            p.confirmedAt instanceof Date
              ? p.confirmedAt.toISOString()
              : p.confirmedAt
                ? String(p.confirmedAt)
                : null,
          note: p.note ?? null,
          createdAt:
            p.createdAt instanceof Date
              ? p.createdAt.toISOString()
              : String(p.createdAt),
        })),
    };
  }
}
