import { Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { bigintNumberTransformer } from './bigint.transformer';
import { ProductEntity } from './product.entity';
import { ToppingEntity } from './topping.entity';

@Entity({ name: 'product_toppings' })
export class ProductToppingEntity {
  @PrimaryColumn({
    name: 'product_id',
    type: 'bigint',
    transformer: bigintNumberTransformer,
  })
  productId: number;

  @PrimaryColumn({
    name: 'topping_id',
    type: 'bigint',
    transformer: bigintNumberTransformer,
  })
  toppingId: number;

  @ManyToOne(() => ProductEntity, (product) => product.productToppings, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'product_id' })
  product?: ProductEntity;

  @ManyToOne(() => ToppingEntity, (topping) => topping.productToppings, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'topping_id' })
  topping?: ToppingEntity;
}
