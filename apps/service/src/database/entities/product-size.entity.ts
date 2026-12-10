import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import { bigintNumberTransformer } from './bigint.transformer';
import { ProductEntity } from './product.entity';

@Entity({ name: 'product_sizes' })
@Unique('uq_product_sizes_product_code', ['productId', 'code'])
export class ProductSizeEntity {
  @PrimaryColumn({
    type: 'bigint',
    generated: 'identity',
    generatedIdentity: 'ALWAYS',
    transformer: bigintNumberTransformer,
  })
  id: number;

  @Column({
    name: 'product_id',
    type: 'bigint',
    transformer: bigintNumberTransformer,
  })
  productId: number;

  @ManyToOne(() => ProductEntity, (product) => product.sizes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'product_id' })
  product?: ProductEntity;

  @Column({ type: 'varchar', length: 20 })
  code: string;

  @Column({ type: 'varchar', length: 50 })
  label: string;

  @Column({ name: 'price_delta', type: 'int', default: 0 })
  priceDelta: number;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;
}
