import {
  BarTicketStatusEnum,
  OrderItemStatusEnum,
  OrderStatusEnum,
  OrderTypeEnum,
  PaymentMethodEnum,
  PaymentStatusEnum,
  PrintJobStatusEnum,
  PrintJobTypeEnum,
  ShiftStatusEnum,
} from '../enums/pos.enum';

export interface IPosCategory {
  id: number;
  code: string;
  name: string;
  icon: string;
  sortOrder: number;
  isActive: boolean;
}

export interface IPosProductSize {
  id: number;
  code: string;
  label: string;
  priceDelta: number;
  isDefault: boolean;
  sortOrder: number;
}

export interface IPosTopping {
  id: number;
  code: string;
  name: string;
  price: number;
  isAvailable: boolean;
  sortOrder: number;
}

export interface IPosProduct {
  id: number;
  code: string;
  categoryId: number;
  categoryName: string;
  name: string;
  basePrice: number;
  imageUrl: string | null;
  badge: string;
  isAvailable: boolean;
  isOutOfStock: boolean;
  hasToppings: boolean;
  hasSugarIce: boolean;
  sortOrder: number;
  sizes: IPosProductSize[];
  toppings: IPosTopping[];
}

export interface IPosMenuResponse {
  categories: IPosCategory[];
  products: IPosProduct[];
  toppings: IPosTopping[];
}

export interface IShiftInfo {
  id: number;
  openedBy: string;
  openedByName?: string;
  closedBy: string | null;
  status: ShiftStatusEnum;
  openingCash: number;
  closingCash: number | null;
  note: string | null;
  openedAt: string;
  closedAt: string | null;
}

export interface IOpenShiftDto {
  openingCash: number;
  note?: string | null;
}

export interface ICloseShiftDto {
  closingCash: number;
  note?: string | null;
}

export interface IOrderItemToppingSnapshot {
  id: number;
  code: string;
  name: string;
  price: number;
  quantity?: number;
}

export interface IOrderItemInfo {
  id: number;
  productId: number;
  productCode: string;
  productName: string;
  basePrice: number;
  sizeCode: string;
  sizePriceDelta: number;
  sugarLevel: string | null;
  iceLevel: string | null;
  toppings: IOrderItemToppingSnapshot[];
  toppingsTotal: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  note: string | null;
  itemStatus: OrderItemStatusEnum;
}

export interface IPaymentInfo {
  id: number;
  orderId: number;
  method: PaymentMethodEnum;
  status: PaymentStatusEnum;
  amountDue: number;
  amountReceived: number;
  changeAmount: number;
  referenceCode: string | null;
  bankTransactionId: string | null;
  qrPayload: string | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
  note: string | null;
  createdAt: string;
}

export interface IBarTicketInfo {
  id: number;
  orderId: number;
  ticketCode: string;
  status: BarTicketStatusEnum;
  createdAt: string;
}

export interface IPrintJobInfo {
  id: number;
  orderId: number;
  jobType: PrintJobTypeEnum;
  status: PrintJobStatusEnum;
  errorMessage: string | null;
  createdAt: string;
}

export interface IOrderDetail {
  id: number;
  orderCode: string;
  shiftId: number;
  cashierId: string;
  orderType: OrderTypeEnum;
  tableLabel: string | null;
  deliveryName: string | null;
  deliveryAddress: string | null;
  note: string | null;
  status: OrderStatusEnum;
  subtotal: number;
  discountAmount: number;
  surchargeAmount: number;
  totalAmount: number;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: IOrderItemInfo[];
  payments?: IPaymentInfo[];
  stockWarnings?: string[];
}

export interface ICreateOrderItemDto {
  productId: number;
  sizeCode: string;
  sugarLevel?: string | null;
  iceLevel?: string | null;
  toppingIds?: number[];
  quantity: number;
  note?: string | null;
}

export interface ICreateOrderDto {
  orderType: OrderTypeEnum;
  tableLabel?: string | null;
  deliveryName?: string | null;
  deliveryAddress?: string | null;
  deliveryFee?: number;
  note?: string | null;
  discountAmount?: number;
  discountPercent?: number;
  items: ICreateOrderItemDto[];
}

export interface ICashPaymentDto {
  amountReceived: number;
  note?: string | null;
  simulatePrinterError?: boolean;
}

export interface IQrInitiateResponse {
  payment: IPaymentInfo;
  bankName: string;
  accountNo: string;
  accountName: string;
}

export interface IQrConfirmDto {
  paymentId?: number;
  referenceCode: string;
  paidAmount: number;
  bankTransactionId?: string | null;
  note?: string | null;
  simulatePrinterError?: boolean;
}

export interface IPaymentCompletionResult {
  order: IOrderDetail;
  payment: IPaymentInfo;
  barTicket: IBarTicketInfo;
  printJobs: IPrintJobInfo[];
  inventoryDeductedCount: number;
  printWarning: string | null;
}
