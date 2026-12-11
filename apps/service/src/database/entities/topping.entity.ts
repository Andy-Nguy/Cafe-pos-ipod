import { Column, Entity, OneToMany, PrimaryColumn } from 'typeorm';
import { bigintNumberTransformer } from './bigint.transformer';
import { ProductToppingEntity } from './product-topping.entity';

@Entity({ name: 'toppings' })
export class ToppingEntity {
  @PrimaryColumn({
    type: 'bigint',
    generated: 'identity',
    generatedIdentity: 'ALWAYS',
    transformer: bigintNumberTransformer,
  })
  id: number;

  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'int' })
  price: number;

  @Column({ name: 'is_available', type: 'boolean', default: true })
  isAvailable: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @OneToMany(() => ProductToppingEntity, (pt) => pt.topping)
  productToppings?: ProductToppingEntity[];
}
