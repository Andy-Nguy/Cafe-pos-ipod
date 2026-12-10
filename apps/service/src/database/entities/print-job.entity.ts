import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { PrintJobStatusEnum, PrintJobTypeEnum } from '@ipos/shared';
import { bigintNumberTransformer } from './bigint.transformer';
import { OrderEntity } from './order.entity';

@Entity({ name: 'print_jobs' })
export class PrintJobEntity {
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

  @ManyToOne(() => OrderEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order?: OrderEntity;

  @Column({ name: 'job_type', type: 'varchar', length: 30 })
  jobType: PrintJobTypeEnum;

  @Column({
    type: 'varchar',
    length: 20,
    default: PrintJobStatusEnum.QUEUED,
  })
  status: PrintJobStatusEnum;

  @Column({ name: 'payload_json', type: 'jsonb' })
  payloadJson: Record<string, unknown>;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
