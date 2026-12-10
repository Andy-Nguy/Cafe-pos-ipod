import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { OrderStatusEnum, OrderTypeEnum } from '@ipos/shared';
import { bigintNumberTransformer } from './bigint.transformer';
import { OrderItemEntity } from './order-item.entity';
import { PaymentEntity } from './payment.entity';
import { ProfileEntity } from './profile.entity';
import { ShiftEntity } from './shift.entity';

@Entity({ name: 'orders' })
export class OrderEntity {
  @PrimaryColumn({
    type: 'bigint',
    generated: 'identity',
    generatedIdentity: 'ALWAYS',
    transformer: bigintNumberTransformer,
  })
  id: number;

  @Column({ name: 'order_code', type: 'varchar', length: 32, unique: true })
  orderCode: string;

  @Column({
    name: 'shift_id',
    type: 'bigint',
    transformer: bigintNumberTransformer,
  })
  shiftId: number;

  @ManyToOne(() => ShiftEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'shift_id' })
  shift?: ShiftEntity;

  @Column({ name: 'cashier_id', type: 'uuid' })
  cashierId: string;

  @ManyToOne(() => ProfileEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cashier_id' })
  cashier?: ProfileEntity;

  @Column({
    name: 'order_type',
    type: 'varchar',
    length: 20,
    default: OrderTypeEnum.DINE_IN,
  })
  orderType: OrderTypeEnum;

  @Column({ name: 'table_label', type: 'varchar', length: 50, nullable: true })
  tableLabel: string | null;

  @Column({
    name: 'delivery_name',
    type: 'varchar',
    length: 150,
    nullable: true,
  })
  deliveryName: string | null;

  @Column({ name: 'delivery_address', type: 'text', nullable: true })
  deliveryAddress: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: OrderStatusEnum.UNPAID,
  })
  status: OrderStatusEnum;

  @Column({ type: 'int', default: 0 })
  subtotal: number;

  @Column({ name: 'discount_amount', type: 'int', default: 0 })
  discountAmount: number;

  @Column({ name: 'surcharge_amount', type: 'int', default: 0 })
  surchargeAmount: number;

  @Column({ name: 'total_amount', type: 'int', default: 0 })
  totalAmount: number;

  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToMany(() => OrderItemEntity, (item) => item.order)
  items?: OrderItemEntity[];

  @OneToMany(() => PaymentEntity, (payment) => payment.order)
  payments?: PaymentEntity[];
}
