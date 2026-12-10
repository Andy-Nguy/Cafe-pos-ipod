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
import { bigintNumberTransformer } from './bigint.transformer';
import { CategoryEntity } from './category.entity';
import { ProductSizeEntity } from './product-size.entity';
import { ProductToppingEntity } from './product-topping.entity';

@Entity({ name: 'products' })
export class ProductEntity {
  @PrimaryColumn({
    type: 'bigint',
    generated: 'identity',
    generatedIdentity: 'ALWAYS',
    transformer: bigintNumberTransformer,
  })
  id: number;

  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @Column({
    name: 'category_id',
    type: 'bigint',
    transformer: bigintNumberTransformer,
  })
  categoryId: number;

  @ManyToOne(() => CategoryEntity, (category) => category.products, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'category_id' })
  category?: CategoryEntity;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ name: 'base_price', type: 'int' })
  basePrice: number;

  @Column({ name: 'image_url', type: 'text', nullable: true })
  imageUrl: string | null;

  @Column({ type: 'varchar', length: 50, default: '' })
  badge: string;

  @Column({ name: 'is_available', type: 'boolean', default: true })
  isAvailable: boolean;

  @Column({ name: 'is_out_of_stock', type: 'boolean', default: false })
  isOutOfStock: boolean;

  @Column({ name: 'has_toppings', type: 'boolean', default: true })
  hasToppings: boolean;

  @Column({ name: 'has_sugar_ice', type: 'boolean', default: true })
  hasSugarIce: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToMany(() => ProductSizeEntity, (size) => size.product)
  sizes?: ProductSizeEntity[];

  @OneToMany(() => ProductToppingEntity, (pt) => pt.product)
  productToppings?: ProductToppingEntity[];
}
