import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import {
  BarTicketEntity,
  InventoryTransactionEntity,
  OrderEntity,
  OrderItemEntity,
  PaymentEntity,
  PrintJobEntity,
} from '../database/entities';
import { OrdersModule } from '../orders/orders.module';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OrderEntity,
      OrderItemEntity,
      PaymentEntity,
      BarTicketEntity,
      PrintJobEntity,
      InventoryTransactionEntity,
    ]),
    OrdersModule,
    AuditLogsModule,
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
