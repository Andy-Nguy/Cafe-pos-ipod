import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { ShiftStatusEnum } from '@ipos/shared';
import { bigintNumberTransformer } from './bigint.transformer';
import { ProfileEntity } from './profile.entity';

@Entity({ name: 'shifts' })
export class ShiftEntity {
  @PrimaryColumn({
    type: 'bigint',
    generated: 'identity',
    generatedIdentity: 'ALWAYS',
    transformer: bigintNumberTransformer,
  })
  id: number;

  @Column({ name: 'opened_by', type: 'uuid' })
  openedBy: string;

  @ManyToOne(() => ProfileEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'opened_by' })
  openedByProfile?: ProfileEntity;

  @Column({ name: 'closed_by', type: 'uuid', nullable: true })
  closedBy: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: ShiftStatusEnum.OPEN,
  })
  status: ShiftStatusEnum;

  @Column({ name: 'opening_cash', type: 'int', default: 0 })
  openingCash: number;

  @Column({ name: 'closing_cash', type: 'int', nullable: true })
  closingCash: number | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @CreateDateColumn({ name: 'opened_at', type: 'timestamptz' })
  openedAt: Date;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;
}
