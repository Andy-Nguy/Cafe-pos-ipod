export enum ShiftStatusEnum {
  OPEN = 'OPEN',
  CLOSED = 'CLOSED',
}

export enum OrderTypeEnum {
  DINE_IN = 'DINE_IN',
  TAKEAWAY = 'TAKEAWAY',
  DELIVERY = 'DELIVERY',
}

export enum OrderStatusEnum {
  UNPAID = 'UNPAID',
  PAID = 'PAID',
  CANCELLED = 'CANCELLED',
}

export enum OrderItemStatusEnum {
  NEW = 'NEW',
  SENT = 'SENT',
}

export enum PaymentMethodEnum {
  CASH = 'CASH',
  QR_TRANSFER = 'QR_TRANSFER',
}

export enum PaymentStatusEnum {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
}

export enum BarTicketStatusEnum {
  QUEUED = 'QUEUED',
  PREPARING = 'PREPARING',
  DONE = 'DONE',
}

export enum PrintJobTypeEnum {
  BAR_TICKET = 'BAR_TICKET',
  CUSTOMER_RECEIPT = 'CUSTOMER_RECEIPT',
}

export enum PrintJobStatusEnum {
  QUEUED = 'QUEUED',
  PRINTED = 'PRINTED',
  FAILED = 'FAILED',
}

export enum InventoryTxTypeEnum {
  SALE_DEDUCT = 'SALE_DEDUCT',
  ADJUSTMENT = 'ADJUSTMENT',
  RESTOCK = 'RESTOCK',
}
