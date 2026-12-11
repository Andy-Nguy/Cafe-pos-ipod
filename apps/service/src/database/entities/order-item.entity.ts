import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import {
  IOrderItemToppingSnapshot,
  OrderItemStatusEnum,
} from '@ipos/shared';
import { bigintNumberTransformer } from './bigint.transformer';
import { OrderEntity } from './order.entity';
import { ProductEntity } from './product.entity';

@Entity({ name: 'order_items' })
export class OrderItemEntity {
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

  @ManyToOne(() => OrderEntity, (order) => order.items, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'order_id' })
  order?: OrderEntity;

  @Column({
    name: 'product_id',
    type: 'bigint',
    transformer: bigintNumberTransformer,
  })
  productId: number;

  @ManyToOne(() => ProductEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: ProductEntity;

  @Column({ name: 'product_code', type: 'varchar', length: 50 })
  productCode: string;

  @Column({ name: 'product_name', type: 'varchar', length: 200 })
  productName: string;

  @Column({ name: 'base_price', type: 'int' })
  basePrice: number;

  @Column({ name: 'size_code', type: 'varchar', length: 20 })
  sizeCode: string;

  @Column({ name: 'size_price_delta', type: 'int', default: 0 })
  sizePriceDelta: number;

  @Column({ name: 'sugar_level', type: 'varchar', length: 30, nullable: true })
  sugarLevel: string | null;

  @Column({ name: 'ice_level', type: 'varchar', length: 30, nullable: true })
  iceLevel: string | null;

  @Column({
    name: 'toppings_json',
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  toppingsJson: IOrderItemToppingSnapshot[];

  @Column({ name: 'toppings_total', type: 'int', default: 0 })
  toppingsTotal: number;

  @Column({ name: 'unit_price', type: 'int' })
  unitPrice: number;

  @Column({ type: 'int' })
  quantity: number;

  @Column({ name: 'line_total', type: 'int' })
  lineTotal: number;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({
    name: 'item_status',
    type: 'varchar',
    length: 20,
    default: OrderItemStatusEnum.NEW,
  })
  itemStatus: OrderItemStatusEnum;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
