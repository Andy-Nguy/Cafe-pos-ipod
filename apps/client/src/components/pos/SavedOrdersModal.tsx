import { OrderTypeEnum, type IOrderDetail } from '@ipos/shared';
import { Empty, Modal, Spin } from 'antd';
import { formatVND } from '../../data/pos-catalog';
import { Trash2Icon, XIcon } from '../common/LucideIcons';

export interface SavedOrdersModalProps {
  open: boolean;
  isLoading: boolean;
  orders: readonly IOrderDetail[];
  onClose: () => void;
  onRestore: (order: IOrderDetail) => void;
  onCancelOrder: (orderId: number) => void;
}

const TIME_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Modal listing real UNPAID orders from PostgreSQL (GET /api/v1/orders?status=UNPAID)
 * so cashiers can reopen them for editing/checkout or cancel them.
 */
export function SavedOrdersModal({
  open,
  isLoading,
  orders,
  onClose,
  onRestore,
  onCancelOrder,
}: SavedOrdersModalProps) {
  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      closable={false}
      width={520}
      destroyOnHidden
      styles={{ body: { padding: 0 } }}
    >
      <div className="bg-surface rounded-md overflow-hidden">
        <header className="flex items-center justify-between p-gutter-lg border-b border-border-default">
          <div>
            <h2 className="m-0 font-section text-section-heading text-on-surface">
              Đơn chưa thanh toán ({orders.length})
            </h2>
            <p className="m-0 font-caption text-caption text-secondary-text">
              Chọn đơn đang lưu ở trạng thái UNPAID để chỉnh sửa hoặc thanh toán
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng đơn lưu"
            className="p-1.5 rounded-[8px] hover:bg-secondary-surface text-secondary-text cursor-pointer"
          >
            <XIcon className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>

        <div className="p-gutter-lg max-h-[60vh] overflow-y-auto pos-scroll">
          <Spin spinning={isLoading}>
            {orders.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Hiện không có đơn chưa thanh toán nào"
              />
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                {orders.map((order) => {
                  const itemCount = order.items.reduce(
                    (sum, i) => sum + i.quantity,
                    0
                  );
                  const typeLabel =
                    order.orderType === OrderTypeEnum.DINE_IN
                      ? `Tại bàn (${order.tableLabel ?? 'Bàn 01'})`
                      : order.orderType === OrderTypeEnum.TAKEAWAY
                        ? 'Mang đi'
                        : 'Giao hàng';
                  const createdDate = new Date(order.createdAt);
                  const timeLabel = Number.isNaN(createdDate.getTime())
                    ? ''
                    : TIME_FORMATTER.format(createdDate);

                  return (
                    <div
                      key={order.id}
                      className="flex items-center justify-between gap-gutter-md rounded-[8px] border border-border-default bg-surface-bg p-gutter-md"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-label text-body-md text-primary tabular-nums">
                            {order.orderCode}
                          </span>
                          <span className="font-caption text-label-sm text-secondary-text">
                            {typeLabel}
                            {timeLabel ? ` · ${timeLabel}` : ''}
                          </span>
                        </div>
                        <div className="mt-0.5 font-caption text-caption text-on-surface">
                          {itemCount} món ·{' '}
                          <strong className="text-primary tabular-nums">
                            {formatVND(order.totalAmount)}
                          </strong>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRestore(order)}
                          className="px-3 py-1.5 rounded-[8px] bg-primary text-on-primary font-label text-caption hover:bg-sidebar-active cursor-pointer"
                        >
                          Mở đơn
                        </button>
                        <button
                          type="button"
                          onClick={() => onCancelOrder(order.id)}
                          aria-label={`Hủy đơn ${order.orderCode}`}
                          title="Hủy đơn chưa thanh toán"
                          className="p-1.5 rounded-[8px] border border-border-default bg-surface text-secondary-text hover:text-danger hover:bg-secondary-surface cursor-pointer"
                        >
                          <Trash2Icon className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Spin>
        </div>
      </div>
    </Modal>
  );
}
