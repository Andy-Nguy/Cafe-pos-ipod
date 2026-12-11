import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IPosMenuResponse } from '@ipos/shared';
import { Repository } from 'typeorm';
import {
  CategoryEntity,
  ProductEntity,
  ToppingEntity,
} from '../database/entities';

/**
 * Serves POS menu categories, products (with sizes, toppings, availability & stock flags),
 * and global toppings catalog for UC-05.
 */
@Injectable()
export class PosMenuService {
  constructor(
    @InjectRepository(CategoryEntity)
    private readonly categoryRepo: Repository<CategoryEntity>,
    @InjectRepository(ProductEntity)
    private readonly productRepo: Repository<ProductEntity>,
    @InjectRepository(ToppingEntity)
    private readonly toppingRepo: Repository<ToppingEntity>
  ) {}

  async getPosMenu(): Promise<IPosMenuResponse> {
    const [categories, products, toppings] = await Promise.all([
      this.categoryRepo.find({
        where: { isActive: true },
        order: { sortOrder: 'ASC', id: 'ASC' },
      }),
      this.productRepo.find({
        relations: {
          category: true,
          sizes: true,
          productToppings: { topping: true },
        },
        order: { sortOrder: 'ASC', id: 'ASC' },
      }),
      this.toppingRepo.find({
        where: { isAvailable: true },
        order: { sortOrder: 'ASC', id: 'ASC' },
      }),
    ]);

    return {
      categories: categories.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        icon: c.icon,
        sortOrder: c.sortOrder,
        isActive: c.isActive,
      })),
      products: products.map((p) => ({
        id: p.id,
        code: p.code,
        categoryId: p.categoryId,
        categoryName: p.category?.name ?? '',
        name: p.name,
        basePrice: p.basePrice,
        imageUrl: p.imageUrl ?? null,
        badge: p.badge ?? '',
        isAvailable: p.isAvailable,
        isOutOfStock: p.isOutOfStock,
        hasToppings: p.hasToppings,
        hasSugarIce: p.hasSugarIce,
        sortOrder: p.sortOrder,
        sizes: (p.sizes ?? [])
          .slice()
          .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
          .map((s) => ({
            id: s.id,
            code: s.code,
            label: s.label,
            priceDelta: s.priceDelta,
            isDefault: s.isDefault,
            sortOrder: s.sortOrder,
          })),
        toppings: p.hasToppings
          ? (p.productToppings ?? [])
              .map((pt) => pt.topping)
              .filter(
                (t): t is ToppingEntity => Boolean(t && t.isAvailable)
              )
              .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
              .map((t) => ({
                id: t.id,
                code: t.code,
                name: t.name,
                price: t.price,
                isAvailable: t.isAvailable,
                sortOrder: t.sortOrder,
              }))
          : [],
      })),
      toppings: toppings.map((t) => ({
        id: t.id,
        code: t.code,
        name: t.name,
        price: t.price,
        isAvailable: t.isAvailable,
        sortOrder: t.sortOrder,
      })),
    };
  }
}
