import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { PaymentMethodEnum, PaymentStatusEnum } from '@ipos/shared';
import { bigintNumberTransformer } from './bigint.transformer';
import { OrderEntity } from './order.entity';
import { ProfileEntity } from './profile.entity';

@Entity({ name: 'payments' })
export class PaymentEntity {
  @PrimaryColumn({
    type: 'bigint',
    generated: 'identity',
    generatedIdentity: 'ALWAYS',
    transformer: bigintNumberTransformer,
  })
  id: number;

  @Column({
    name: 'order_id',
    type: 'bigint',
    transformer: bigintNumberTransformer,
  })
  orderId: number;

  @ManyToOne(() => OrderEntity, (order) => order.payments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'order_id' })
  order?: OrderEntity;

  @Column({ type: 'varchar', length: 20 })
  method: PaymentMethodEnum;

  @Column({ type: 'varchar', length: 20 })
  status: PaymentStatusEnum;

  @Column({ name: 'amount_due', type: 'int' })
  amountDue: number;

  @Column({ name: 'amount_received', type: 'int', default: 0 })
  amountReceived: number;

  @Column({ name: 'change_amount', type: 'int', default: 0 })
  changeAmount: number;

  @Column({
    name: 'reference_code',
    type: 'varchar',
    length: 100,
    nullable: true,
    unique: true,
  })
  referenceCode: string | null;

  @Column({
    name: 'bank_transaction_id',
    type: 'varchar',
    length: 120,
    nullable: true,
    unique: true,
  })
  bankTransactionId: string | null;

  @Column({ name: 'qr_payload', type: 'text', nullable: true })
  qrPayload: string | null;

  @Column({ name: 'confirmed_by', type: 'uuid', nullable: true })
  confirmedBy: string | null;

  @ManyToOne(() => ProfileEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'confirmed_by' })
  confirmedByProfile?: ProfileEntity | null;

  @Column({ name: 'confirmed_at', type: 'timestamptz', nullable: true })
  confirmedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
