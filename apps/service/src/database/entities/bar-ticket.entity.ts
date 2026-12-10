import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
} from 'typeorm';
import { BarTicketStatusEnum } from '@ipos/shared';
import { bigintNumberTransformer } from './bigint.transformer';
import { OrderEntity } from './order.entity';

@Entity({ name: 'bar_tickets' })
export class BarTicketEntity {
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
    unique: true,
    transformer: bigintNumberTransformer,
  })
  orderId: number;

  @OneToOne(() => OrderEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order?: OrderEntity;

  @Column({ name: 'ticket_code', type: 'varchar', length: 32, unique: true })
  ticketCode: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: BarTicketStatusEnum.QUEUED,
  })
  status: BarTicketStatusEnum;

  @Column({ name: 'items_snapshot', type: 'jsonb' })
  itemsSnapshot: Record<string, unknown>[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
