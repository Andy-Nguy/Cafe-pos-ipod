export type PosCategoryIconName =
  | 'layout-grid'
  | 'coffee'
  | 'leaf'
  | 'sprout'
  | 'cup-soda'
  | 'cake-slice'
  | 'chevron-down';

export interface PosCategory {
  name: string;
  icon: PosCategoryIconName;
}

export interface PosProduct {
  id: string;
  name: string;
  price: number;
  category: string;
  badge: '' | 'Best Seller' | 'Mới';
  image: string;
}

export type PosSizeId = 'S' | 'M' | 'L';

export interface PosSizeOption {
  id: PosSizeId;
  label: string;
  priceDelta: number;
}

export interface PosToppingOption {
  id: string;
  name: string;
  price: number;
}

export type PosOrderType = 'dine-in' | 'takeaway' | 'delivery';
export type PosPaymentMethod = 'cash' | 'qr' | 'card';

export interface PosCartItem {
  uid: string;
  productId: string;
  name: string;
  image: string;
  basePrice: number;
  size: PosSizeId;
  sugar: string;
  ice: string;
  toppings: string[];
  note: string;
  status: 'Mới' | 'Đã gửi';
  qty: number;
}

export interface PosSavedOrder {
  orderNumber: number;
  orderType: PosOrderType;
  table: string;
  note: string;
  discountRate: number;
  items: PosCartItem[];
  savedAt: string;
}

export interface PosOrderTotals {
  subtotal: number;
  discount: number;
  surcharge: number;
  total: number;
  itemCount: number;
}

export const POS_CATEGORIES: readonly PosCategory[] = [
  { name: 'Tất cả', icon: 'layout-grid' },
  { name: 'Cà phê', icon: 'coffee' },
  { name: 'Trà', icon: 'leaf' },
  { name: 'Matcha', icon: 'sprout' },
  { name: 'Đá xay', icon: 'cup-soda' },
  { name: 'Bánh', icon: 'cake-slice' },
  { name: 'Xem thêm', icon: 'chevron-down' },
];

export const POS_PRODUCTS: readonly PosProduct[] = [
  {
    id: 'CF01',
    name: 'Cà phê sữa đá',
    price: 32000,
    category: 'Cà phê',
    badge: 'Best Seller',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrDkL1NJYcwYRgIqMkq-ZojHkhoP3SM0YkZrZ2eEK9uJV6hFXlvqzSUd7TJMViIruD_rtY65dGmuYNQQBvyhKTtMBmsdQlP2ilBEEGjkr0R7IBwUaSRU0JE-M_-Bs3t_2kuhVDHf7RuGzlGoXKMhmxLCBNlZBQx1EsLBb7RoS0Vw_RuqS0AfV46gKdJyRGWr93RyNiGbr4G_VwzykS1nbeIhZ8moe7BOLDUPVnsVNF-kbdoasQU',
  },
  {
    id: 'MT01',
    name: 'Matcha Latte',
    price: 45000,
    category: 'Matcha',
    badge: 'Mới',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrBgtiPeo7_dOEET_VEqMK8ZSF_V4kLd0AB6QO2kh5B7lbfj4wElX8MuS9iEnvKr8p4nDx9vygmEqnBYgY78gosn3r8XK5aCutK2lfu0a6IFV5cGzuJVvh-kfyhY53ay7TtrPOgnMNAq9Ho1bR_GDvJoxoiPaTyze3tiVf1F8-sD2ppjue4DCiMp7e5f4v10uGY6ljcYzKTpZJjliT1WAFT6p796OxrCy0R1zuE6BOPXjNDJdf8',
  },
  {
    id: 'TR01',
    name: 'Trà đào cam sả',
    price: 39000,
    category: 'Trà',
    badge: '',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrC6WMK4YQVOLJnFeDLTg6XIIOhkRKzwqN-HTIV9w2KZDyEIl3AEcmE1mcRKq03EqcV8vOeJBPbuedK8BSyp85HUIbpOY4IQFTyuv-08UYiH4oUIkUwci4ilv98iC5_0uvlKyf3qVexLhdh2OmntQoEsEhMml07p_z5hfl6lXi8ivYyLrKdSnC6on-Wc_gbfc4qGytEBieHQOY5E-SShDc9SQKd20qIsaCebcEK1RWTZNU-smJ6wNrMb',
  },
  {
    id: 'DX01',
    name: 'Choco Mint',
    price: 49000,
    category: 'Đá xay',
    badge: '',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrABn06KFTXcK2g-ZcKTK56sysAn2HAk5y-ucPQ-4YnHCXIBeJfZQZgGCL6-nrqzgwcZuEFSg7HqiE1cl59RoxKyVlyHvz0b_8dSVoDowBq6h0lk55fhs6ylwiHG517cTutkNTUF0WC0qwKmfkpQe64ssmClpWucItu2vbGk53o_ITaSrBi2tK4X7WyXIV5C1vnqm4bBKuFfJqHzYvfuAHeV_eTsFRiLo0mdfgyr4nLyRUGzgg',
  },
  {
    id: 'CF02',
    name: 'Dâu Latte',
    price: 44000,
    category: 'Cà phê',
    badge: '',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrD54Xedm_Al2hM1zYTxX1QlRdaEYj_avEftKZgYabBzzm6Beu0bZpzFnsqop5mG-vM0VSSUUfVKaTdA3P7o0MRbAs2UnT2Z_xLMpgsk3BrbvYDaBf5Dl50cQnE9xiqamn3-O363Lf-VNfixYzIcxkrUw0sI3vJj-19KixoxwPPXW3dtv31kCAeuj1NcBqAeVUMI5di0AtlEoCALMMlz_Jn1cBJla3TX8YpWzE2lPPUIctaI',
  },
  {
    id: 'TR02',
    name: 'Trà sữa Caramel',
    price: 42000,
    category: 'Trà',
    badge: '',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrAEzFdPzFaaKfu97sd8rGp6A54PVik9rPCnIzVkSDHUfhMsY7RIGAiaWyLdJ0qTTu0hLNiAfjfBzQaPXbhtvL7uh63_MX0RyePYQLuBEvofrxyKSSEllxK-wpy72nhDjmd-Po3sCZdtul2L6iZWyfFy_sdeetMrPPyG5sGbRrffQKDLSYy1IqCicxNpjFd3jzwH7BtzjsP21AVqkDKmyC396cfhVdm2jWfzJKoEsDvbMwGaLtZ94nDI',
  },
  {
    id: 'TR03',
    name: 'Trà vải',
    price: 39000,
    category: 'Trà',
    badge: '',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrBCF0MxBGkEavA9Rhz96tvu6aclyM_izVbLZh2snJxNUBSUYNyssBkv8LPPMKQ2n8meMqbbvujPUXLLQLoH8dAlHGzpArRQfLVBzTV7jWRPrIbUmzI448yi9trhBniOySfgB52w3u6tqsF03hNOk7byEtzj9FOMRZpu9i_x5rPsGPP9_cvgYspEz59JzToyGk2_2_ZQYInNxFrgFWlkqW46gqXjqWKKjGl6DyejaFNc-Q',
  },
  {
    id: 'MT02',
    name: 'Matcha Cheese',
    price: 48000,
    category: 'Matcha',
    badge: '',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrBVibwqEj9dlu_6JGZkyWpkph7lbmTC8e_XJ4bseI_PsVbwcnHF-XxCl6pw3384BhXghgsCUXxKrC0bMsqMFE0TJ33c7YLrWkuVMk2DS5F1omBEby5uxiaauaZnQwm40Ovtw0u02WCqqWURD0D2FfZf5oyWgs9CDREZ41S2z76mTmZK6undCKuZQb7V8K-9lIsRXZAfK74dS-CeOKIQYuOnAcnHb44HwVsqhuuLOj76JAXLzKcPEQ',
  },
  {
    id: 'CF03',
    name: 'Bạc xỉu',
    price: 35000,
    category: 'Cà phê',
    badge: '',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrAl5Y01-t_1y4Y-7Ty_3xwRk71XXpBuuUBSIdVq8f4IS7GamurZXWb5cb3K3GxkkNkXver-QxNED0DB8VDvIsExXwtfM_djzUOQhYQq0g4OEVJKch2GVxWa1osAmvlRtxa5IJMukeOCZjmT_wbT-8cCE6auhk9_AGZQLpIREnzx_M1OL-t7ruDAH9IFGUcJQTWqGMIsiyc11h2Xj7PNN5UotQ1VXXL-QIWLx-BHVgxu',
  },
  {
    id: 'TR04',
    name: 'Trà sen vàng',
    price: 45000,
    category: 'Trà',
    badge: 'Best Seller',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrARM2jho20cLfwHCjIuQXyxIt6xEg4ZxtAuQ74zi70fPYhnbtmbH3MGR4DVHcTZ04hUy-wFquCOXdAeiaAWg2KaLzAEMh-lXcoPA81h03UCVWeHOyy2WcDUMc9jPQsQXW57FzkaudasjSu-ZrLSxXRTeLmzMGu7WcexzSIF2AQ5FVZsfvJejfmahAdLM-6bsjK9vpdGgvZT2UJ8lC2a6DlFoSSUde6BXwW3n23awheGxV6Hqu21',
  },
  {
    id: 'DX02',
    name: 'Caramel Đá xay',
    price: 52000,
    category: 'Đá xay',
    badge: '',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrCRwEIu_9aOwrDmjkmJ3c_wCTcbev6mfUBczVuHheyCrJv6f8lxCQUM1dhErjmuXRvGc0ZQugWXntFSYj3xrOd2UZdtJKKUmSsmVeLJqsvFpO5mZAInU91Y0Jb9k3NR2Yt446gfLd1aL0_XxvzFM--dfDZIxJdshbxTPsxmF_x4zZURl7C6ThCFv-2z70gc9xoxt8TnaE-gsh5N_it1KEuNdvtuxgH2k-4-mOSRkyWL01381uIaUgT1',
  },
  {
    id: 'BK01',
    name: 'Bánh Tiramisu',
    price: 65000,
    category: 'Bánh',
    badge: 'Mới',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrDpO8uTXLK39ArV030rZwjXuxyGJMv_WaLqRLTqp7i_lScuFVO9y4yperDNFoDqKp1PaYzAIj1GFWWYJpQ1sdNCmCafkjmDj3ojiZpBWQQJpIGYT1YuKAQlpjfyiFeBa3km4uIQGDrkJDD76X-BiBwyhfIaxoAewmp8jQvZ9bqnQYLoVgoAcpTFrZ2GBAII85M32ZNPNYtsq0o2Om7NuFnqF1Pg7iPsLLJqUf2UZ75SdNZoZoLVgw',
  },
];

export const POS_SIZES: readonly PosSizeOption[] = [
  { id: 'S', label: 'Size S', priceDelta: 0 },
  { id: 'M', label: 'Size M', priceDelta: 6000 },
  { id: 'L', label: 'Size L', priceDelta: 12000 },
];

export const POS_SUGAR_LEVELS: readonly string[] = [
  '0%',
  '30%',
  '50%',
  '70%',
  '100%',
];

export const POS_ICE_LEVELS: readonly string[] = [
  'Không đá',
  'Ít đá',
  'Bình thường',
  'Nhiều đá',
];

export const POS_TOPPINGS: readonly PosToppingOption[] = [
  { id: 'tp-pearl', name: 'Trân châu trắng', price: 8000 },
  { id: 'tp-cheese', name: 'Kem cheese', price: 10000 },
  { id: 'tp-peach', name: 'Thạch đào', price: 7000 },
  { id: 'tp-espresso', name: 'Shot Espresso', price: 12000 },
];

export interface PosTableSpot {
  value: string;
  label: string;
  zone: 'Tầng trệt' | 'Ban công';
  seats: number;
}

export const POS_TABLE_SPOTS: readonly PosTableSpot[] = [
  { value: 'Bàn 01', label: 'Bàn 01 · Tầng trệt', zone: 'Tầng trệt', seats: 2 },
  { value: 'Bàn 02', label: 'Bàn 02 · Tầng trệt', zone: 'Tầng trệt', seats: 2 },
  { value: 'Bàn 03', label: 'Bàn 03 · Tầng trệt', zone: 'Tầng trệt', seats: 4 },
  { value: 'Bàn 04', label: 'Bàn 04 · Tầng trệt', zone: 'Tầng trệt', seats: 4 },
  { value: 'Bàn 05', label: 'Bàn 05 · Tầng trệt', zone: 'Tầng trệt', seats: 4 },
  { value: 'Bàn 06', label: 'Bàn 06 · Tầng trệt', zone: 'Tầng trệt', seats: 6 },
  { value: 'Bàn 07', label: 'Bàn 07 · Ban công', zone: 'Ban công', seats: 2 },
  { value: 'Bàn 08', label: 'Bàn 08 · Ban công', zone: 'Ban công', seats: 4 },
];

export const POS_TABLES: ReadonlyArray<{ value: string; label: string }> =
  POS_TABLE_SPOTS.map(({ value, label }) => ({ value, label }));

export const INITIAL_POS_CART: PosCartItem[] = [
  {
    uid: 'init-1',
    productId: 'CF01',
    name: 'Cà phê sữa đá',
    image: POS_PRODUCTS[0].image,
    basePrice: 32000,
    size: 'M',
    sugar: '70%',
    ice: 'Bình thường',
    toppings: [],
    note: '',
    status: 'Đã gửi',
    qty: 2,
  },
  {
    uid: 'init-2',
    productId: 'MT01',
    name: 'Matcha Latte',
    image: POS_PRODUCTS[1].image,
    basePrice: 45000,
    size: 'M',
    sugar: '50%',
    ice: 'Ít đá',
    toppings: [],
    note: 'Ít đá, để riêng đường',
    status: 'Đã gửi',
    qty: 1,
  },
  {
    uid: 'init-3',
    productId: 'DX01',
    name: 'Choco Mint',
    image: POS_PRODUCTS[3].image,
    basePrice: 49000,
    size: 'L',
    sugar: '50%',
    ice: 'Ít đá',
    toppings: ['tp-pearl'],
    note: '',
    status: 'Mới',
    qty: 1,
  },
];

export const DELIVERY_SURCHARGE_VND = 15000;

export function formatVND(amount: number): string {
  return `${amount.toLocaleString('vi-VN')}đ`;
}

export function formatOrderCode(orderNumber: number): string {
  return `#NV-${String(orderNumber).padStart(4, '0')}`;
}

export function calcItemUnitPrice(item: {
  basePrice: number;
  size: PosSizeId;
  toppings: readonly string[];
}): number {
  const sizeObj = POS_SIZES.find((s) => s.id === item.size) ?? POS_SIZES[0];
  const toppingSum = item.toppings.reduce((sum, tpId) => {
    const tp = POS_TOPPINGS.find((t) => t.id === tpId);
    return sum + (tp ? tp.price : 0);
  }, 0);
  return item.basePrice + sizeObj.priceDelta + toppingSum;
}

export function calcOrderTotals(
  cart: readonly PosCartItem[],
  discountRate: number,
  orderType: PosOrderType
): PosOrderTotals {
  const subtotal = cart.reduce(
    (sum, item) => sum + calcItemUnitPrice(item) * item.qty,
    0
  );
  const discount = Math.round(subtotal * discountRate);
  const surcharge =
    orderType === 'delivery' && cart.length > 0 ? DELIVERY_SURCHARGE_VND : 0;
  const total = Math.max(0, subtotal - discount + surcharge);
  const itemCount = cart.reduce((sum, item) => sum + item.qty, 0);
  return { subtotal, discount, surcharge, total, itemCount };
}
