import { DataSource, In } from 'typeorm';
import {
  CategoryEntity,
  ProductEntity,
  ProductSizeEntity,
  ProductToppingEntity,
  ToppingEntity,
} from '../entities';

const CATEGORIES_SEED = [
  { code: 'coffee', name: 'Cà phê', icon: 'coffee', sortOrder: 1 },
  { code: 'tea', name: 'Trà', icon: 'leaf', sortOrder: 2 },
  { code: 'matcha', name: 'Matcha', icon: 'sprout', sortOrder: 3 },
  { code: 'ice_blended', name: 'Đá xay', icon: 'cup-soda', sortOrder: 4 },
  { code: 'bakery', name: 'Bánh', icon: 'cake-slice', sortOrder: 5 },
] as const;

const TOPPINGS_SEED = [
  { code: 'tp-pearl', name: 'Trân châu trắng', price: 8000, sortOrder: 1 },
  { code: 'tp-cheese', name: 'Kem cheese', price: 10000, sortOrder: 2 },
  { code: 'tp-peach', name: 'Thạch đào', price: 7000, sortOrder: 3 },
  { code: 'tp-espresso', name: 'Shot Espresso', price: 12000, sortOrder: 4 },
] as const;

const DRINK_SIZES = [
  { code: 'S', label: 'Size S', priceDelta: 0, isDefault: false, sortOrder: 1 },
  { code: 'M', label: 'Size M', priceDelta: 6000, isDefault: true, sortOrder: 2 },
  { code: 'L', label: 'Size L', priceDelta: 12000, isDefault: false, sortOrder: 3 },
] as const;

const BAKERY_SIZES = [
  { code: 'STD', label: 'Tiêu chuẩn', priceDelta: 0, isDefault: true, sortOrder: 1 },
] as const;

interface ProductSeedItem {
  code: string;
  categoryCode: string;
  name: string;
  basePrice: number;
  badge: string;
  imageUrl: string;
  isAvailable: boolean;
  isOutOfStock: boolean;
  hasToppings: boolean;
  hasSugarIce: boolean;
  sortOrder: number;
}

const PRODUCTS_SEED: readonly ProductSeedItem[] = [
  {
    code: 'CF01',
    categoryCode: 'coffee',
    name: 'Cà phê sữa đá',
    basePrice: 32000,
    badge: 'Best Seller',
    imageUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrDkL1NJYcwYRgIqMkq-ZojHkhoP3SM0YkZrZ2eEK9uJV6hFXlvqzSUd7TJMViIruD_rtY65dGmuYNQQBvyhKTtMBmsdQlP2ilBEEGjkr0R7IBwUaSRU0JE-M_-Bs3t_2kuhVDHf7RuGzlGoXKMhmxLCBNlZBQx1EsLBb7RoS0Vw_RuqS0AfV46gKdJyRGWr93RyNiGbr4G_VwzykS1nbeIhZ8moe7BOLDUPVnsVNF-kbdoasQU',
    isAvailable: true,
    isOutOfStock: false,
    hasToppings: true,
    hasSugarIce: true,
    sortOrder: 1,
  },
  {
    code: 'MT01',
    categoryCode: 'matcha',
    name: 'Matcha Latte',
    basePrice: 45000,
    badge: 'Mới',
    imageUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrBgtiPeo7_dOEET_VEqMK8ZSF_V4kLd0AB6QO2kh5B7lbfj4wElX8MuS9iEnvKr8p4nDx9vygmEqnBYgY78gosn3r8XK5aCutK2lfu0a6IFV5cGzuJVvh-kfyhY53ay7TtrPOgnMNAq9Ho1bR_GDvJoxoiPaTyze3tiVf1F8-sD2ppjue4DCiMp7e5f4v10uGY6ljcYzKTpZJjliT1WAFT6p796OxrCy0R1zuE6BOPXjNDJdf8',
    isAvailable: true,
    isOutOfStock: false,
    hasToppings: true,
    hasSugarIce: true,
    sortOrder: 2,
  },
  {
    code: 'TR01',
    categoryCode: 'tea',
    name: 'Trà đào cam sả',
    basePrice: 39000,
    badge: '',
    imageUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrC6WMK4YQVOLJnFeDLTg6XIIOhkRKzwqN-HTIV9w2KZDyEIl3AEcmE1mcRKq03EqcV8vOeJBPbuedK8BSyp85HUIbpOY4IQFTyuv-08UYiH4oUIkUwci4ilv98iC5_0uvlKyf3qVexLhdh2OmntQoEsEhMml07p_z5hfl6lXi8ivYyLrKdSnC6on-Wc_gbfc4qGytEBieHQOY5E-SShDc9SQKd20qIsaCebcEK1RWTZNU-smJ6wNrMb',
    isAvailable: true,
    isOutOfStock: false,
    hasToppings: true,
    hasSugarIce: true,
    sortOrder: 3,
  },
  {
    code: 'DX01',
    categoryCode: 'ice_blended',
    name: 'Choco Mint',
    basePrice: 49000,
    badge: '',
    imageUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrABn06KFTXcK2g-ZcKTK56sysAn2HAk5y-ucPQ-4YnHCXIBeJfZQZgGCL6-nrqzgwcZuEFSg7HqiE1cl59RoxKyVlyHvz0b_8dSVoDowBq6h0lk55fhs6ylwiHG517cTutkNTUF0WC0qwKmfkpQe64ssmClpWucItu2vbGk53o_ITaSrBi2tK4X7WyXIV5C1vnqm4bBKuFfJqHzYvfuAHeV_eTsFRiLo0mdfgyr4nLyRUGzgg',
    isAvailable: true,
    isOutOfStock: false,
    hasToppings: true,
    hasSugarIce: true,
    sortOrder: 4,
  },
  {
    code: 'CF02',
    categoryCode: 'coffee',
    name: 'Dâu Latte',
    basePrice: 44000,
    badge: '',
    imageUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrD54Xedm_Al2hM1zYTxX1QlRdaEYj_avEftKZgYabBzzm6Beu0bZpzFnsqop5mG-vM0VSSUUfVKaTdA3P7o0MRbAs2UnT2Z_xLMpgsk3BrbvYDaBf5Dl50cQnE9xiqamn3-O363Lf-VNfixYzIcxkrUw0sI3vJj-19KixoxwPPXW3dtv31kCAeuj1NcBqAeVUMI5di0AtlEoCALMMlz_Jn1cBJla3TX8YpWzE2lPPUIctaI',
    isAvailable: true,
    isOutOfStock: false,
    hasToppings: true,
    hasSugarIce: true,
    sortOrder: 5,
  },
  {
    code: 'TR02',
    categoryCode: 'tea',
    name: 'Trà sữa Caramel',
    basePrice: 42000,
    badge: '',
    imageUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrAEzFdPzFaaKfu97sd8rGp6A54PVik9rPCnIzVkSDHUfhMsY7RIGAiaWyLdJ0qTTu0hLNiAfjfBzQaPXbhtvL7uh63_MX0RyePYQLuBEvofrxyKSSEllxK-wpy72nhDjmd-Po3sCZdtul2L6iZWyfFy_sdeetMrPPyG5sGbRrffQKDLSYy1IqCicxNpjFd3jzwH7BtzjsP21AVqkDKmyC396cfhVdm2jWfzJKoEsDvbMwGaLtZ94nDI',
    isAvailable: true,
    isOutOfStock: false,
    hasToppings: true,
    hasSugarIce: true,
    sortOrder: 6,
  },
  {
    code: 'TR03',
    categoryCode: 'tea',
    name: 'Trà vải',
    basePrice: 39000,
    badge: '',
    imageUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrBCF0MxBGkEavA9Rhz96tvu6aclyM_izVbLZh2snJxNUBSUYNyssBkv8LPPMKQ2n8meMqbbvujPUXLLQLoH8dAlHGzpArRQfLVBzTV7jWRPrIbUmzI448yi9trhBniOySfgB52w3u6tqsF03hNOk7byEtzj9FOMRZpu9i_x5rPsGPP9_cvgYspEz59JzToyGk2_2_ZQYInNxFrgFWlkqW46gqXjqWKKjGl6DyejaFNc-Q',
    isAvailable: true,
    isOutOfStock: false,
    hasToppings: true,
    hasSugarIce: true,
    sortOrder: 7,
  },
  {
    code: 'MT02',
    categoryCode: 'matcha',
    name: 'Matcha Cheese',
    basePrice: 48000,
    badge: '',
    imageUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrBVibwqEj9dlu_6JGZkyWpkph7lbmTC8e_XJ4bseI_PsVbwcnHF-XxCl6pw3384BhXghgsCUXxKrC0bMsqMFE0TJ33c7YLrWkuVMk2DS5F1omBEby5uxiaauaZnQwm40Ovtw0u02WCqqWURD0D2FfZf5oyWgs9CDREZ41S2z76mTmZK6undCKuZQb7V8K-9lIsRXZAfK74dS-CeOKIQYuOnAcnHb44HwVsqhuuLOj76JAXLzKcPEQ',
    isAvailable: true,
    isOutOfStock: false,
    hasToppings: true,
    hasSugarIce: true,
    sortOrder: 8,
  },
  {
    code: 'CF03',
    categoryCode: 'coffee',
    name: 'Bạc xỉu',
    basePrice: 35000,
    badge: '',
    imageUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrAl5Y01-t_1y4Y-7Ty_3xwRk71XXpBuuUBSIdVq8f4IS7GamurZXWb5cb3K3GxkkNkXver-QxNED0DB8VDvIsExXwtfM_djzUOQhYQq0g4OEVJKch2GVxWa1osAmvlRtxa5IJMukeOCZjmT_wbT-8cCE6auhk9_AGZQLpIREnzx_M1OL-t7ruDAH9IFGUcJQTWqGMIsiyc11h2Xj7PNN5UotQ1VXXL-QIWLx-BHVgxu',
    isAvailable: true,
    isOutOfStock: false,
    hasToppings: true,
    hasSugarIce: true,
    sortOrder: 9,
  },
  {
    code: 'TR04',
    categoryCode: 'tea',
    name: 'Trà sen vàng',
    basePrice: 45000,
    badge: 'Best Seller',
    imageUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrARM2jho20cLfwHCjIuQXyxIt6xEg4ZxtAuQ74zi70fPYhnbtmbH3MGR4DVHcTZ04hUy-wFquCOXdAeiaAWg2KaLzAEMh-lXcoPA81h03UCVWeHOyy2WcDUMc9jPQsQXW57FzkaudasjSu-ZrLSxXRTeLmzMGu7WcexzSIF2AQ5FVZsfvJejfmahAdLM-6bsjK9vpdGgvZT2UJ8lC2a6DlFoSSUde6BXwW3n23awheGxV6Hqu21',
    isAvailable: true,
    isOutOfStock: false,
    hasToppings: true,
    hasSugarIce: true,
    sortOrder: 10,
  },
  {
    code: 'DX02',
    categoryCode: 'ice_blended',
    name: 'Caramel Đá xay',
    basePrice: 52000,
    badge: '',
    imageUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrCRwEIu_9aOwrDmjkmJ3c_wCTcbev6mfUBczVuHheyCrJv6f8lxCQUM1dhErjmuXRvGc0ZQugWXntFSYj3xrOd2UZdtJKKUmSsmVeLJqsvFpO5mZAInU91Y0Jb9k3NR2Yt446gfLd1aL0_XxvzFM--dfDZIxJdshbxTPsxmF_x4zZURl7C6ThCFv-2z70gc9xoxt8TnaE-gsh5N_it1KEuNdvtuxgH2k-4-mOSRkyWL01381uIaUgT1',
    isAvailable: true,
    isOutOfStock: false,
    hasToppings: true,
    hasSugarIce: true,
    sortOrder: 11,
  },
  {
    code: 'BK01',
    categoryCode: 'bakery',
    name: 'Bánh Tiramisu',
    basePrice: 65000,
    badge: 'Mới',
    imageUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrDpO8uTXLK39ArV030rZwjXuxyGJMv_WaLqRLTqp7i_lScuFVO9y4yperDNFoDqKp1PaYzAIj1GFWWYJpQ1sdNCmCafkjmDj3ojiZpBWQQJpIGYT1YuKAQlpjfyiFeBa3km4uIQGDrkJDD76X-BiBwyhfIaxoAewmp8jQvZ9bqnQYLoVgoAcpTFrZ2GBAII85M32ZNPNYtsq0o2Om7NuFnqF1Pg7iPsLLJqUf2UZ75SdNZoZoLVgw',
    isAvailable: true,
    isOutOfStock: false,
    hasToppings: false,
    hasSugarIce: false,
    sortOrder: 12,
  },
];

/**
 * Idempotently seeds initial POS categories, toppings, products, sizes, and product-topping mappings.
 * Only inserts missing items so runtime menu edits in DB are preserved.
 */
export async function seedPosMenu(dataSource: DataSource): Promise<void> {
  await dataSource.transaction(async (manager) => {
    const categoryRepo = manager.getRepository(CategoryEntity);
    const toppingRepo = manager.getRepository(ToppingEntity);
    const productRepo = manager.getRepository(ProductEntity);
    const sizeRepo = manager.getRepository(ProductSizeEntity);
    const productToppingRepo = manager.getRepository(ProductToppingEntity);

    await categoryRepo.upsert(
      CATEGORIES_SEED.map((c) => ({ ...c, isActive: true })),
      ['code']
    );
    await toppingRepo.upsert(
      TOPPINGS_SEED.map((t) => ({ ...t, isAvailable: true })),
      ['code']
    );

    const categories = await categoryRepo.find({
      where: { code: In(CATEGORIES_SEED.map((c) => c.code)) },
    });
    const toppings = await toppingRepo.find({
      where: { code: In(TOPPINGS_SEED.map((t) => t.code)) },
    });
    const categoryByCode = new Map(categories.map((c) => [c.code, c]));

    const existingProducts = await productRepo.find({
      where: { code: In(PRODUCTS_SEED.map((p) => p.code)) },
    });
    const existingProductCodes = new Set(existingProducts.map((p) => p.code));

    const newProducts = PRODUCTS_SEED.filter(
      (p) => !existingProductCodes.has(p.code)
    );

    if (newProducts.length > 0) {
      await productRepo.insert(
        newProducts.map((p) => {
          const cat = categoryByCode.get(p.categoryCode);
          if (!cat) {
            throw new Error(`Category "${p.categoryCode}" not found`);
          }
          return {
            code: p.code,
            categoryId: cat.id,
            name: p.name,
            basePrice: p.basePrice,
            imageUrl: p.imageUrl,
            badge: p.badge,
            isAvailable: p.isAvailable,
            isOutOfStock: p.isOutOfStock,
            hasToppings: p.hasToppings,
            hasSugarIce: p.hasSugarIce,
            sortOrder: p.sortOrder,
          };
        })
      );
    }

    const allSeededProducts = await productRepo.find({
      where: { code: In(PRODUCTS_SEED.map((p) => p.code)) },
    });

    for (const product of allSeededProducts) {
      const existingSizes = await sizeRepo.count({
        where: { productId: product.id },
      });
      if (existingSizes === 0) {
        const sizeSet = product.hasSugarIce ? DRINK_SIZES : BAKERY_SIZES;
        await sizeRepo.insert(
          sizeSet.map((s) => ({
            productId: product.id,
            code: s.code,
            label: s.label,
            priceDelta: s.priceDelta,
            isDefault: s.isDefault,
            sortOrder: s.sortOrder,
          }))
        );
      }

      if (product.hasToppings) {
        const existingPt = await productToppingRepo.count({
          where: { productId: product.id },
        });
        if (existingPt === 0 && toppings.length > 0) {
          await productToppingRepo.insert(
            toppings.map((t) => ({
              productId: product.id,
              toppingId: t.id,
            }))
          );
        }
      }
    }
  });
}
