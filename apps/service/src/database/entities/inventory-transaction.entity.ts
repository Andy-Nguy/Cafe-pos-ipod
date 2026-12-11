import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { InventoryTxTypeEnum } from '@ipos/shared';
import { bigintNumberTransformer } from './bigint.transformer';
import { OrderItemEntity } from './order-item.entity';
import { OrderEntity } from './order.entity';
import { ProductEntity } from './product.entity';

@Entity({ name: 'inventory_transactions' })
export class InventoryTransactionEntity {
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

  @Column({
    name: 'order_item_id',
    type: 'bigint',
    nullable: true,
    transformer: bigintNumberTransformer,
  })
  orderItemId: number | null;

  @ManyToOne(() => OrderItemEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'order_item_id' })
  orderItem?: OrderItemEntity | null;

  @Column({
    name: 'product_id',
    type: 'bigint',
    transformer: bigintNumberTransformer,
  })
  productId: number;

  @ManyToOne(() => ProductEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: ProductEntity;

  @Column({
    name: 'tx_type',
    type: 'varchar',
    length: 20,
    default: InventoryTxTypeEnum.SALE_DEDUCT,
  })
  txType: InventoryTxTypeEnum;

  @Column({ name: 'quantity_delta', type: 'int' })
  quantityDelta: number;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
