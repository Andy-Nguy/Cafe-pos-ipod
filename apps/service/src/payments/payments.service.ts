import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import {
  BarTicketStatusEnum,
  IBarTicketInfo,
  InventoryTxTypeEnum,
  IPaymentCompletionResult,
  IPaymentInfo,
  IPrintJobInfo,
  IQrInitiateResponse,
  OrderItemStatusEnum,
  OrderStatusEnum,
  PaymentMethodEnum,
  PaymentStatusEnum,
  PrintJobStatusEnum,
  PrintJobTypeEnum,
} from '@ipos/shared';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  BarTicketEntity,
  InventoryTransactionEntity,
  OrderEntity,
  OrderItemEntity,
  PaymentEntity,
  PrintJobEntity,
} from '../database/entities';
import { IRequestUser } from '../decorators/current-user.decorator';
import { OrdersService } from '../orders/orders.service';
import { CashPaymentDto } from './dto/cash-payment.dto';
import { QrConfirmDto } from './dto/qr-confirm.dto';

/**
 * Handles UC-07 (Cash Payment) and UC-08 (QR Bank Transfer initiate & confirm).
 * Guarantees atomic PAID transition, duplicate-payment prevention, idempotent
 * inventory deduction, bar ticket creation, and printer-fault-tolerant print queuing.
 */
@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepo: Repository<OrderEntity>,
    @InjectRepository(PaymentEntity)
    private readonly paymentRepo: Repository<PaymentEntity>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly ordersService: OrdersService,
    private readonly auditLogsService: AuditLogsService
  ) {}

  /**
   * UC-07: Complete Cash Payment atomically.
   */
  async payByCash(
    currentUser: IRequestUser,
    orderId: number,
    dto: CashPaymentDto,
    ipAddress?: string | null
  ): Promise<IPaymentCompletionResult> {
    let confirmedPayment!: PaymentEntity;
    let barTicket!: BarTicketEntity;
    let printJobs: PrintJobEntity[] = [];
    let inventoryDeductedCount = 0;
    let printWarning: string | null = null;

    await this.dataSource.transaction(async (manager) => {
      const order = await this.lockOrderOrThrow(manager, orderId);

      if (order.status === OrderStatusEnum.PAID) {
        throw new ConflictException('Đơn hàng này đã được thanh toán trước đó');
      }
      if (order.status !== OrderStatusEnum.UNPAID) {
        throw new BadRequestException(
          'Đơn hàng không ở trạng thái hợp lệ để thanh toán'
        );
      }

      // UC-07 Exception: Insufficient cash
      if (dto.amountReceived < order.totalAmount) {
        throw new BadRequestException(
          `Khách đưa thiếu tiền (cần thu ${order.totalAmount.toLocaleString('vi-VN')}đ, đã nhận ${dto.amountReceived.toLocaleString('vi-VN')}đ)`
        );
      }

      const changeAmount = dto.amountReceived - order.totalAmount;
      const now = new Date();
      const txPaymentRepo = manager.getRepository(PaymentEntity);

      // Cancel any stale PENDING QR payments on this order
      await txPaymentRepo.update(
        { orderId, status: PaymentStatusEnum.PENDING },
        { status: PaymentStatusEnum.CANCELLED }
      );

      confirmedPayment = await txPaymentRepo.save(
        txPaymentRepo.create({
          orderId,
          method: PaymentMethodEnum.CASH,
          status: PaymentStatusEnum.CONFIRMED,
          amountDue: order.totalAmount,
          amountReceived: dto.amountReceived,
          changeAmount,
          referenceCode: null,
          bankTransactionId: null,
          qrPayload: null,
          confirmedBy: currentUser.userId,
          confirmedAt: now,
          note: dto.note?.trim() || null,
        })
      );

      const fulfillment = await this.finalizePaidOrder(
        manager,
        order,
        confirmedPayment,
        currentUser,
        now,
        Boolean(dto.simulatePrinterError),
        'ORDER_PAID_CASH',
        ipAddress ?? null
      );

      barTicket = fulfillment.barTicket;
      printJobs = fulfillment.printJobs;
      inventoryDeductedCount = fulfillment.inventoryDeductedCount;
      printWarning = fulfillment.printWarning;
    });

    const updatedOrder = await this.ordersService.findOne(orderId);
    return {
      order: updatedOrder,
      payment: this.mapPayment(confirmedPayment),
      barTicket: this.mapBarTicket(barTicket),
      printJobs: printJobs.map((j) => this.mapPrintJob(j)),
      inventoryDeductedCount,
      printWarning,
    };
  }

  /**
   * UC-08 Step 1: Generate QR transfer payment record in PENDING state (Order stays UNPAID).
   */
  async initiateQrPayment(
    currentUser: IRequestUser,
    orderId: number
  ): Promise<IQrInitiateResponse> {
    const order = await this.orderRepo.findOne({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }
    if (order.status === OrderStatusEnum.PAID) {
      throw new ConflictException('Đơn hàng này đã được thanh toán');
    }
    if (order.status !== OrderStatusEnum.UNPAID) {
      throw new BadRequestException(
        'Đơn hàng không ở trạng thái hợp lệ để tạo mã QR'
      );
    }

    const bankId = this.configService.get<string>('VIETQR_BANK_ID', 'MB');
    const bankName = this.configService.get<string>(
      'VIETQR_BANK_NAME',
      'MB Bank'
    );
    const accountNo = this.configService.get<string>(
      'VIETQR_ACCOUNT_NO',
      '090123456789'
    );
    const accountName = this.configService.get<string>(
      'VIETQR_ACCOUNT_NAME',
      'NOVA COFFEE POS'
    );

    const existingPending = await this.paymentRepo.findOne({
      where: {
        orderId,
        method: PaymentMethodEnum.QR_TRANSFER,
        status: PaymentStatusEnum.PENDING,
      },
      order: { id: 'DESC' },
    });

    if (
      existingPending &&
      existingPending.amountDue === order.totalAmount &&
      existingPending.referenceCode &&
      existingPending.qrPayload
    ) {
      return {
        payment: this.mapPayment(existingPending),
        bankName,
        accountNo,
        accountName,
      };
    }

    let createdPayment!: PaymentEntity;
    await this.dataSource.transaction(async (manager) => {
      const txPaymentRepo = manager.getRepository(PaymentEntity);
      if (existingPending) {
        await txPaymentRepo.update(
          { id: existingPending.id },
          { status: PaymentStatusEnum.CANCELLED }
        );
      }

      const refCode = this.generateQrReferenceCode(order.orderCode);
      const qrPayload = this.buildVietQrUrl(
        bankId,
        accountNo,
        order.totalAmount,
        refCode,
        accountName
      );

      createdPayment = await txPaymentRepo.save(
        txPaymentRepo.create({
          orderId,
          method: PaymentMethodEnum.QR_TRANSFER,
          status: PaymentStatusEnum.PENDING,
          amountDue: order.totalAmount,
          amountReceived: 0,
          changeAmount: 0,
          referenceCode: refCode,
          bankTransactionId: null,
          qrPayload,
          confirmedBy: null,
          confirmedAt: null,
          note: `Khởi tạo QR bởi ${currentUser.fullName}`,
        })
      );
    });

    return {
      payment: this.mapPayment(createdPayment),
      bankName,
      accountNo,
      accountName,
    };
  }

  /**
   * UC-08 Step 2: Reconcile & confirm QR bank transfer.
   * Enforces: order not already PAID, referenceCode matches, paidAmount >= amountDue,
   * and bankTransactionId not previously confirmed (no duplicate payments).
   */
  async confirmQrPayment(
    currentUser: IRequestUser,
    orderId: number,
    dto: QrConfirmDto,
    ipAddress?: string | null
  ): Promise<IPaymentCompletionResult> {
    let confirmedPayment!: PaymentEntity;
    let barTicket!: BarTicketEntity;
    let printJobs: PrintJobEntity[] = [];
    let inventoryDeductedCount = 0;
    let printWarning: string | null = null;

    await this.dataSource.transaction(async (manager) => {
      const order = await this.lockOrderOrThrow(manager, orderId);

      if (order.status === OrderStatusEnum.PAID) {
        throw new ConflictException('Đơn hàng này đã được thanh toán trước đó');
      }
      if (order.status !== OrderStatusEnum.UNPAID) {
        throw new BadRequestException(
          'Đơn hàng không ở trạng thái hợp lệ để xác nhận thanh toán'
        );
      }

      const txPaymentRepo = manager.getRepository(PaymentEntity);
      const pendingPayment = dto.paymentId
        ? await txPaymentRepo.findOne({
            where: {
              id: dto.paymentId,
              orderId,
              method: PaymentMethodEnum.QR_TRANSFER,
              status: PaymentStatusEnum.PENDING,
            },
          })
        : await txPaymentRepo.findOne({
            where: {
              orderId,
              method: PaymentMethodEnum.QR_TRANSFER,
              status: PaymentStatusEnum.PENDING,
            },
            order: { id: 'DESC' },
          });

      if (!pendingPayment) {
        throw new BadRequestException(
          'Chưa có giao dịch QR đang chờ xác nhận cho đơn hàng này'
        );
      }

      // UC-08 Exception: Mismatched reference code
      const normalizedRef = dto.referenceCode.trim().toUpperCase();
      if (
        !pendingPayment.referenceCode ||
        pendingPayment.referenceCode.toUpperCase() !== normalizedRef
      ) {
        throw new BadRequestException(
          'Sai mã tham chiếu giao dịch. Không thể xác nhận thanh toán tự động.'
        );
      }

      // UC-08 Exception: Underpayment -> Order stays UNPAID
      if (dto.paidAmount < order.totalAmount) {
        throw new BadRequestException(
          `Số tiền chuyển khoản chưa đủ (cần ${order.totalAmount.toLocaleString('vi-VN')}đ, thực nhận ${dto.paidAmount.toLocaleString('vi-VN')}đ). Đơn hàng vẫn ở trạng thái UNPAID.`
        );
      }

      // UC-08 Exception: Duplicate bank transaction ID
      const normalizedBankTxId = dto.bankTransactionId?.trim() || null;
      if (normalizedBankTxId) {
        const duplicateTx = await txPaymentRepo.findOne({
          where: { bankTransactionId: normalizedBankTxId },
        });
        if (duplicateTx && duplicateTx.id !== pendingPayment.id) {
          throw new ConflictException(
            'Mã giao dịch ngân hàng này đã được sử dụng (chuyển khoản trùng)'
          );
        }
      }

      const now = new Date();
      pendingPayment.status = PaymentStatusEnum.CONFIRMED;
      pendingPayment.amountDue = order.totalAmount;
      pendingPayment.amountReceived = dto.paidAmount;
      pendingPayment.changeAmount = Math.max(0, dto.paidAmount - order.totalAmount);
      pendingPayment.bankTransactionId = normalizedBankTxId;
      pendingPayment.confirmedBy = currentUser.userId;
      pendingPayment.confirmedAt = now;
      if (dto.note?.trim()) {
        pendingPayment.note = dto.note.trim();
      }

      confirmedPayment = await txPaymentRepo.save(pendingPayment);

      const fulfillment = await this.finalizePaidOrder(
        manager,
        order,
        confirmedPayment,
        currentUser,
        now,
        Boolean(dto.simulatePrinterError),
        'ORDER_PAID_QR',
        ipAddress ?? null
      );

      barTicket = fulfillment.barTicket;
      printJobs = fulfillment.printJobs;
      inventoryDeductedCount = fulfillment.inventoryDeductedCount;
      printWarning = fulfillment.printWarning;
    });

    const updatedOrder = await this.ordersService.findOne(orderId);
    return {
      order: updatedOrder,
      payment: this.mapPayment(confirmedPayment),
      barTicket: this.mapBarTicket(barTicket),
      printJobs: printJobs.map((j) => this.mapPrintJob(j)),
      inventoryDeductedCount,
      printWarning,
    };
  }

  private async lockOrderOrThrow(
    manager: EntityManager,
    orderId: number
  ): Promise<OrderEntity> {
    const order = await manager
      .getRepository(OrderEntity)
      .createQueryBuilder('order')
      .setLock('pessimistic_write')
      .where('order.id = :orderId', { orderId })
      .getOne();

    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }
    return order;
  }

  /**
   * Consistent post-PAID fulfillment inside the same DB transaction:
   * 1. Mark order PAID and order_items SENT
   * 2. Record idempotent inventory deduction transactions
   * 3. Create Bar Ticket
   * 4. Enqueue Bar Ticket & Customer Receipt print jobs (fault-tolerant on printer error)
   * 5. Record Audit Log
   */
  private async finalizePaidOrder(
    manager: EntityManager,
    order: OrderEntity,
    payment: PaymentEntity,
    currentUser: IRequestUser,
    paidAt: Date,
    simulatePrinterError: boolean,
    auditAction: string,
    ipAddress: string | null
  ): Promise<{
    barTicket: BarTicketEntity;
    printJobs: PrintJobEntity[];
    inventoryDeductedCount: number;
    printWarning: string | null;
  }> {
    const txOrderRepo = manager.getRepository(OrderEntity);
    const txItemRepo = manager.getRepository(OrderItemEntity);
    const txInvRepo = manager.getRepository(InventoryTransactionEntity);
    const txBarRepo = manager.getRepository(BarTicketEntity);
    const txPrintRepo = manager.getRepository(PrintJobEntity);

    await txOrderRepo.update(
      { id: order.id },
      { status: OrderStatusEnum.PAID, paidAt }
    );
    await txItemRepo.update(
      { orderId: order.id },
      { itemStatus: OrderItemStatusEnum.SENT }
    );

    const items = await txItemRepo.find({
      where: { orderId: order.id },
      order: { id: 'ASC' },
    });

    // Idempotent inventory deduction per order item
    let inventoryDeductedCount = 0;
    if (items.length > 0) {
      await txInvRepo
        .createQueryBuilder()
        .insert()
        .into(InventoryTransactionEntity)
        .values(
          items.map((item) => ({
            orderId: order.id,
            orderItemId: item.id,
            productId: item.productId,
            txType: InventoryTxTypeEnum.SALE_DEDUCT,
            quantityDelta: -item.quantity,
            note: `Xuất kho tự động cho đơn ${order.orderCode}`,
            createdBy: currentUser.userId,
          }))
        )
        .orIgnore()
        .execute();
      inventoryDeductedCount = items.length;
    }

    const itemsSnapshot = items.map((item) => ({
      productCode: item.productCode,
      productName: item.productName,
      sizeCode: item.sizeCode,
      sugarLevel: item.sugarLevel,
      iceLevel: item.iceLevel,
      toppings: item.toppingsJson,
      quantity: item.quantity,
      note: item.note,
    }));

    const ticketCode = `BAR-${order.orderCode.replace(/^NV-/, '')}`;
    const barTicket = await txBarRepo.save(
      txBarRepo.create({
        orderId: order.id,
        ticketCode,
        status: BarTicketStatusEnum.QUEUED,
        itemsSnapshot,
      })
    );

    // UC-07/08 Exception: Printer error must NOT fail payment — record FAILED job + warning
    const printStatus = simulatePrinterError
      ? PrintJobStatusEnum.FAILED
      : PrintJobStatusEnum.QUEUED;
    const printErrorMsg = simulatePrinterError
      ? 'Không kết nối được máy in quầy Bar / hóa đơn. Vui lòng in lại từ hàng đợi.'
      : null;

    const barPrintJob = await txPrintRepo.save(
      txPrintRepo.create({
        orderId: order.id,
        jobType: PrintJobTypeEnum.BAR_TICKET,
        status: printStatus,
        payloadJson: {
          ticketCode,
          orderCode: order.orderCode,
          orderType: order.orderType,
          tableLabel: order.tableLabel,
          note: order.note,
          items: itemsSnapshot,
        },
        errorMessage: printErrorMsg,
      })
    );

    const receiptPrintJob = await txPrintRepo.save(
      txPrintRepo.create({
        orderId: order.id,
        jobType: PrintJobTypeEnum.CUSTOMER_RECEIPT,
        status: printStatus,
        payloadJson: {
          orderCode: order.orderCode,
          method: payment.method,
          subtotal: order.subtotal,
          discountAmount: order.discountAmount,
          surchargeAmount: order.surchargeAmount,
          totalAmount: order.totalAmount,
          amountReceived: payment.amountReceived,
          changeAmount: payment.changeAmount,
          paidAt: paidAt.toISOString(),
          items: itemsSnapshot,
        },
        errorMessage: printErrorMsg,
      })
    );

    await this.auditLogsService.record({
      actorUserId: currentUser.userId,
      action: auditAction,
      summary: `Thanh toán đơn ${order.orderCode} (${payment.method}) thành công — ${order.totalAmount.toLocaleString('vi-VN')}đ`,
      entityType: 'order',
      entityId: String(order.id),
      beforeJson: { status: OrderStatusEnum.UNPAID },
      afterJson: {
        status: OrderStatusEnum.PAID,
        paymentId: payment.id,
        method: payment.method,
        amountReceived: payment.amountReceived,
        changeAmount: payment.changeAmount,
        referenceCode: payment.referenceCode,
        bankTransactionId: payment.bankTransactionId,
        barTicketCode: ticketCode,
        printStatus,
      },
      ipAddress,
      manager,
    });

    return {
      barTicket,
      printJobs: [barPrintJob, receiptPrintJob],
      inventoryDeductedCount,
      printWarning: printErrorMsg,
    };
  }

  private generateQrReferenceCode(orderCode: string): string {
    const clean = orderCode.replace(/[^A-Za-z0-9]/g, '').slice(-10);
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `NOVA${clean}${rand}`;
  }

  private buildVietQrUrl(
    bankId: string,
    accountNo: string,
    amount: number,
    referenceCode: string,
    accountName: string
  ): string {
    const params = new URLSearchParams({
      amount: String(amount),
      addInfo: referenceCode,
      accountName,
    });
    return `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(accountNo)}-compact2.png?${params.toString()}`;
  }

  private mapPayment(p: PaymentEntity): IPaymentInfo {
    return {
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
    };
  }

  private mapBarTicket(t: BarTicketEntity): IBarTicketInfo {
    return {
      id: t.id,
      orderId: t.orderId,
      ticketCode: t.ticketCode,
      status: t.status,
      createdAt:
        t.createdAt instanceof Date
          ? t.createdAt.toISOString()
          : String(t.createdAt),
    };
  }

  private mapPrintJob(j: PrintJobEntity): IPrintJobInfo {
    return {
      id: j.id,
      orderId: j.orderId,
      jobType: j.jobType,
      status: j.status,
      errorMessage: j.errorMessage ?? null,
      createdAt:
        j.createdAt instanceof Date
          ? j.createdAt.toISOString()
          : String(j.createdAt),
    };
  }
}
