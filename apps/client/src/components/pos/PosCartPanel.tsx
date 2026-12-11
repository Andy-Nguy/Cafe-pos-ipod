import { useEffect, useRef, useState } from 'react';
import {
  OrderItemStatusEnum,
  OrderTypeEnum,
  type IPosTopping,
} from '@ipos/shared';
import { Popconfirm } from 'antd';
import { formatVND, POS_TABLE_SPOTS } from '../../data/pos-catalog';
import {
  ArmchairIcon,
  ArrowLeftIcon,
  BikeIcon,
  CoffeeIcon,
  CreditCardIcon,
  FileEditIcon,
  FolderClockIcon,
  MessageSquarePlusIcon,
  MinusIcon,
  PlusIcon,
  SaveIcon,
  ShoppingBagIcon,
  ShoppingCartIcon,
  StickyNoteIcon,
  Trash2Icon,
  XIcon,
} from '../common/LucideIcons';

export interface PosDraftTopping extends IPosTopping {
  quantity: number;
}

export interface PosDraftCartItem {
  uid: string;
  productId: number;
  productCode: string;
  name: string;
  imageUrl: string | null;
  basePrice: number;
  sizeCode: string;
  sizePriceDelta: number;
  sugarLevel: string | null;
  iceLevel: string | null;
  toppings: PosDraftTopping[];
  note: string;
  status: OrderItemStatusEnum;
  quantity: number;
}

export interface PosCartSummary {
  subtotal: number;
  discount: number;
  surcharge: number;
  total: number;
  itemCount: number;
}

export interface PosCartPanelProps {
  activeOrderCode: string | null;
  orderType: OrderTypeEnum;
  table: string;
  deliveryName: string;
  deliveryAddress: string;
  orderNote: string;
  discountPercent: number;
  savedOrdersCount: number;
  hasOpenShift: boolean;
  isSubmittingOrder: boolean;
  cart: readonly PosDraftCartItem[];
  totals: PosCartSummary;
  onBackToOrderType: () => void;
  onEditDeliveryInfo?: () => void;
  onChangeOrderNote: (val: string) => void;
  onToggleDiscount: () => void;
  onClearCart: () => void;
  onIncrementItem: (uid: string) => void;
  onDecrementItem: (uid: string) => void;
  onRemoveItem: (uid: string) => void;
  onEditItem: (item: PosDraftCartItem) => void;
  onSaveItemNote: (uid: string, note: string) => void;
  onRemoveItemNote: (uid: string) => void;
  onOpenSavedOrders: () => void;
  onSaveOrder: () => void;
  onCheckout: () => void;
}

export function calcDraftUnitPrice(item: PosDraftCartItem): number {
  const toppingsTotal = item.toppings.reduce(
    (sum, tp) => sum + tp.price * (tp.quantity ?? 1),
    0
  );
  return item.basePrice + item.sizePriceDelta + toppingsTotal;
}

/**
 * Right-hand sticky Order Cart panel synchronized with Backend UC-05 & UC-06 DTOs.
 */
export function PosCartPanel({
  activeOrderCode,
  orderType,
  table,
  deliveryName,
  deliveryAddress,
  orderNote,
  discountPercent,
  savedOrdersCount,
  hasOpenShift,
  isSubmittingOrder,
  cart,
  totals,
  onBackToOrderType,
  onEditDeliveryInfo,
  onChangeOrderNote,
  onToggleDiscount,
  onClearCart,
  onIncrementItem,
  onDecrementItem,
  onRemoveItem,
  onEditItem,
  onSaveItemNote,
  onRemoveItemNote,
  onOpenSavedOrders,
  onSaveOrder,
  onCheckout,
}: PosCartPanelProps) {
  const [editingNoteUid, setEditingNoteUid] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<string>('');
  const noteTextareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editingNoteUid && noteTextareaRef.current) {
      const ta = noteTextareaRef.current;
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
    }
  }, [editingNoteUid]);

  function openInlineNote(item: PosDraftCartItem): void {
    setEditingNoteUid(item.uid);
    setNoteDraft(item.note);
  }

  function commitInlineNote(uid: string): void {
    onSaveItemNote(uid, noteDraft.trim());
    setEditingNoteUid(null);
  }

  return (
    <aside
      aria-label="Giỏ hàng hiện tại"
      className="w-full lg:w-[36%] lg:min-w-[350px] lg:max-w-[460px] shrink-0 bg-surface border border-border-default rounded-md shadow-sm overflow-hidden flex flex-col justify-between lg:sticky lg:top-gutter-md lg:max-h-[calc(100vh-116px)]"
    >
      {/* White Cart Header */}
      <div className="bg-surface text-on-surface px-gutter-lg py-gutter-md border-b border-border-default flex items-center justify-between gap-gutter-sm shrink-0">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <div className="w-8 h-8 rounded-[8px] bg-primary-95 flex items-center justify-center text-primary shrink-0">
            <ShoppingCartIcon className="w-4 h-4" aria-hidden="true" />
          </div>
          <h2 className="m-0 font-section text-section-heading text-on-surface leading-tight truncate">
            {activeOrderCode ? (
              <>
                Đơn{' '}
                <span className="font-bold text-primary tabular-nums">
                  {activeOrderCode}
                </span>
              </>
            ) : (
              'Đơn hàng mới'
            )}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenSavedOrders}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-primary-95 border border-primary/35 text-primary font-label text-label-sm hover:bg-primary-90 transition-colors duration-state-change cursor-pointer"
          >
            <FolderClockIcon
              className="w-3.5 h-3.5 shrink-0"
              aria-hidden="true"
            />
            <span>Đơn lưu ({savedOrdersCount})</span>
          </button>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary-95 border border-primary/30 text-primary font-label text-caption">
            <span
              className="w-1.5 h-1.5 rounded-full bg-primary"
              aria-hidden="true"
            />
            {activeOrderCode ? 'UNPAID' : 'Mới'}
          </span>

          {cart.length > 0 ? (
            <Popconfirm
              title="Xóa toàn bộ giỏ hàng?"
              description="Các món chưa lưu sẽ bị bỏ khỏi đơn hiện tại."
              okText="Xác nhận bỏ"
              cancelText="Giữ lại"
              okButtonProps={{ danger: true }}
              onConfirm={() => {
                setEditingNoteUid(null);
                onClearCart();
              }}
            >
              <button
                type="button"
                title="Làm mới giỏ hàng"
                aria-label="Làm mới giỏ hàng"
                className="p-1.5 rounded-[8px] text-secondary-text hover:text-danger hover:bg-secondary-surface transition-colors duration-state-change cursor-pointer"
              >
                <Trash2Icon className="w-4 h-4" aria-hidden="true" />
              </button>
            </Popconfirm>
          ) : (
            <button
              type="button"
              disabled
              aria-label="Làm mới giỏ hàng"
              className="p-1.5 rounded-[8px] text-muted-text opacity-50 cursor-not-allowed"
            >
              <Trash2Icon className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Read-only Order Mode Summary Row + Back Action */}
      <div className="px-gutter-lg py-gutter-sm border-b border-border-default flex flex-col gap-gutter-sm shrink-0">
        {(() => {
          const tableSpot = POS_TABLE_SPOTS.find(
            (spot) => spot.value === table
          );
          const hasCompleteDeliveryInfo =
            Boolean(deliveryName.trim()) && Boolean(deliveryAddress.trim());
          const modeLabel =
            orderType === OrderTypeEnum.DINE_IN
              ? `Ngồi lại · ${table}${tableSpot ? ` (${tableSpot.zone})` : ''}`
              : orderType === OrderTypeEnum.TAKEAWAY
                ? 'Mang về'
                : deliveryName
                  ? `Giao hàng · ${deliveryName}`
                  : 'Giao hàng · Chưa có TT khách';

          const backButton = (
            <button
              type="button"
              onClick={cart.length === 0 ? onBackToOrderType : undefined}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-surface border border-border-default text-on-surface font-label text-label-sm hover:border-terracotta hover:text-terracotta transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Quay lại</span>
            </button>
          );

          return (
            <div
              aria-label="Thông tin hình thức phục vụ"
              className="flex flex-col gap-1.5 bg-secondary-surface/70 px-gutter-md py-2 rounded-[8px] border border-border-default"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  {orderType === OrderTypeEnum.DINE_IN ? (
                    <ArmchairIcon
                      className="w-4 h-4 text-primary shrink-0"
                      aria-hidden="true"
                    />
                  ) : orderType === OrderTypeEnum.TAKEAWAY ? (
                    <ShoppingBagIcon
                      className="w-4 h-4 text-primary shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <BikeIcon
                      className="w-4 h-4 text-primary shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-label text-caption text-on-surface truncate">
                    {modeLabel}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {orderType === OrderTypeEnum.DELIVERY && onEditDeliveryInfo && (
                    <button
                      type="button"
                      onClick={onEditDeliveryInfo}
                      className={[
                        'inline-flex items-center px-2.5 py-1 rounded-[6px] font-label text-label-sm transition-colors duration-state-change whitespace-nowrap cursor-pointer',
                        hasCompleteDeliveryInfo
                          ? 'bg-surface border border-border-default text-primary hover:border-terracotta hover:text-terracotta'
                          : 'bg-terracotta text-on-primary hover:bg-sidebar-active',
                      ].join(' ')}
                    >
                      {hasCompleteDeliveryInfo ? 'Sửa TT' : 'Nhập TT khách'}
                    </button>
                  )}

                  {cart.length > 0 ? (
                    <Popconfirm
                      title="Quay lại chọn lại hình thức?"
                      description="Các món chưa lưu trong giỏ hiện tại sẽ bị xóa khi bạn rời màn hình."
                      okText="Quay lại"
                      cancelText="Ở lại"
                      onConfirm={onBackToOrderType}
                    >
                      {backButton}
                    </Popconfirm>
                  ) : (
                    backButton
                  )}
                </div>
              </div>

              {orderType === OrderTypeEnum.DELIVERY && deliveryAddress && (
                <p className="m-0 pl-6 font-caption text-label-sm text-secondary-text truncate">
                  {deliveryAddress}
                </p>
              )}
              {orderType === OrderTypeEnum.DELIVERY && !hasCompleteDeliveryInfo && (
                <p className="m-0 pl-6 font-caption text-label-sm text-terracotta">
                  Bắt buộc điền thông tin người nhận trước khi thanh toán.
                </p>
              )}
            </div>
          );
        })()}
      </div>

      {/* Scrollable Cart Items or Empty State */}
      {cart.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-gutter-xl text-center min-h-[200px]">
          <div className="w-14 h-14 rounded-full bg-secondary-surface flex items-center justify-center text-primary mb-gutter-md">
            <CoffeeIcon className="w-7 h-7" aria-hidden="true" />
          </div>
          <p className="m-0 font-product text-product-name text-on-surface mb-1">
            Giỏ hàng đang trống
          </p>
          <p className="m-0 font-caption text-caption text-secondary-text">
            Chọn đồ uống ở thực đơn bên trái để bắt đầu tạo đơn mới.
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto pos-scroll px-gutter-lg py-gutter-sm divide-y divide-border-default">
          {cart.map((item) => {
            const unitPrice = calcDraftUnitPrice(item);
            const linePrice = unitPrice * item.quantity;
            const metaParts = [
              `Size ${item.sizeCode}`,
              ...(item.sugarLevel ? [`${item.sugarLevel} đường`] : []),
              ...(item.iceLevel ? [item.iceLevel] : []),
              ...item.toppings.map((t) =>
                (t.quantity ?? 1) > 1 ? `${t.name} x${t.quantity}` : t.name
              ),
            ];
            const isNew = item.status === OrderItemStatusEnum.NEW;
            const hasNote = Boolean(item.note.trim());
            const isEditingNote = editingNoteUid === item.uid;

            return (
              <div
                key={item.uid}
                className="py-gutter-sm flex items-start gap-gutter-sm"
              >
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-11 h-11 rounded-[8px] object-cover shrink-0 border border-border-default mt-0.5"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-[8px] bg-secondary-surface border border-border-default flex items-center justify-center text-label-sm font-label text-primary shrink-0 mt-0.5">
                    {item.productCode}
                  </div>
                )}

                <div className="flex-1 min-w-0 flex flex-col">
                  <div className="flex items-start justify-between gap-gutter-xs">
                    <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onEditItem(item)}
                        className="text-left font-product text-body-md font-semibold text-on-surface hover:text-primary leading-snug cursor-pointer"
                      >
                        {item.name}
                      </button>

                      {hasNote && (
                        <button
                          type="button"
                          onClick={() => openInlineNote(item)}
                          title="Chỉnh sửa ghi chú"
                          aria-label={`Chỉnh sửa ghi chú cho ${item.name}`}
                          className="p-0.5 rounded-[4px] text-primary hover:bg-primary-95 shrink-0 cursor-pointer"
                        >
                          <StickyNoteIcon
                            className="w-3.5 h-3.5"
                            aria-hidden="true"
                          />
                        </button>
                      )}

                      <span
                        className={
                          isNew
                            ? 'px-1.5 py-0.5 rounded-[6px] bg-primary-95 text-primary font-label text-label-sm shrink-0'
                            : 'px-1.5 py-0.5 rounded-[6px] bg-secondary-surface text-secondary-text font-label text-label-sm shrink-0'
                        }
                      >
                        {isNew ? 'Mới' : 'Đã gửi'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (editingNoteUid === item.uid) {
                          setEditingNoteUid(null);
                        }
                        onRemoveItem(item.uid);
                      }}
                      aria-label={`Xóa ${item.name}`}
                      className="p-1 rounded-[6px] text-secondary-text hover:text-danger shrink-0 -mt-0.5 cursor-pointer"
                    >
                      <Trash2Icon className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {hasNote && !isEditingNote && (
                    <div className="mt-1 flex items-center justify-between gap-1.5 px-2 py-1 rounded-[6px] bg-primary-95/70 border border-primary/25">
                      <button
                        type="button"
                        onClick={() => openInlineNote(item)}
                        className="flex-1 min-w-0 text-left flex items-center gap-1.5 text-caption text-on-surface hover:text-primary cursor-pointer"
                      >
                        <StickyNoteIcon
                          className="w-3 h-3 text-primary shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.note}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveItemNote(item.uid)}
                        title="Xóa ghi chú"
                        aria-label="Xóa ghi chú"
                        className="p-0.5 rounded-[4px] text-secondary-text hover:text-danger shrink-0 cursor-pointer"
                      >
                        <XIcon className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  <p className="m-0 text-caption text-secondary-text leading-snug mt-0.5">
                    {metaParts.join(' · ')}
                  </p>

                  <div className="flex items-center justify-between gap-gutter-sm mt-1.5">
                    <div className="flex items-center gap-gutter-sm">
                      <div className="flex items-center gap-1 bg-surface-bg border border-border-default rounded-full px-1 py-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              item.quantity <= 1 &&
                              editingNoteUid === item.uid
                            ) {
                              setEditingNoteUid(null);
                            }
                            onDecrementItem(item.uid);
                          }}
                          aria-label={`Giảm số lượng ${item.name}`}
                          className="w-5 h-5 rounded-full flex items-center justify-center text-on-surface hover:bg-soft-beige cursor-pointer"
                        >
                          <MinusIcon className="w-3 h-3" aria-hidden="true" />
                        </button>
                        <span className="w-4 text-center font-label text-caption text-on-surface tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onIncrementItem(item.uid)}
                          aria-label={`Tăng số lượng ${item.name}`}
                          className="w-5 h-5 rounded-full flex items-center justify-center text-on-surface hover:bg-soft-beige cursor-pointer"
                        >
                          <PlusIcon className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>

                      {!hasNote && !isEditingNote && (
                        <button
                          type="button"
                          onClick={() => openInlineNote(item)}
                          className="inline-flex items-center gap-1 text-label-sm font-label text-primary hover:text-sidebar-active cursor-pointer"
                        >
                          <MessageSquarePlusIcon
                            className="w-3 h-3"
                            aria-hidden="true"
                          />
                          <span>Add Note</span>
                        </button>
                      )}
                    </div>

                    <span className="font-product text-caption font-bold text-on-surface tabular-nums shrink-0">
                      {formatVND(linePrice)}
                    </span>
                  </div>

                  {isEditingNote && (
                    <div className="mt-1.5 p-gutter-sm rounded-[8px] bg-surface-bg border border-primary/40 flex flex-col gap-1.5">
                      <textarea
                        ref={noteTextareaRef}
                        rows={2}
                        value={noteDraft}
                        onChange={(event) => setNoteDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && !event.shiftKey) {
                            event.preventDefault();
                            commitInlineNote(item.uid);
                          } else if (event.key === 'Escape') {
                            setEditingNoteUid(null);
                          }
                        }}
                        placeholder="Nhập ghi chú món (VD: Ít đá, không đường, để riêng sữa…)"
                        className="w-full rounded-[6px] bg-surface border border-border-default px-2 py-1.5 text-caption text-on-surface placeholder:text-muted-text outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none"
                      />
                      <div className="flex items-center justify-between gap-1.5">
                        <div>
                          {hasNote && (
                            <button
                              type="button"
                              onClick={() => {
                                onRemoveItemNote(item.uid);
                                setEditingNoteUid(null);
                              }}
                              className="text-label-sm font-label text-secondary-text hover:text-danger cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingNoteUid(null)}
                            className="px-2 py-1 rounded-[6px] bg-surface border border-border-default text-label-sm font-label text-on-surface hover:bg-soft-beige cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => commitInlineNote(item.uid)}
                            className="px-2.5 py-1 rounded-[6px] bg-primary text-on-primary text-label-sm font-label hover:bg-sidebar-active cursor-pointer"
                          >
                            Save Note
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fixed Footer */}
      <div className="p-gutter-lg border-t border-border-default bg-surface flex flex-col gap-gutter-md shrink-0">
        <div className="relative">
          <FileEditIcon
            className="w-4 h-4 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={orderNote}
            onChange={(event) => onChangeOrderNote(event.target.value)}
            placeholder="Ghi chú cho pha chế…"
            aria-label="Ghi chú cho pha chế"
            className="w-full pl-9 pr-3 py-2 rounded-[8px] bg-surface-bg border border-border-default text-caption text-on-surface placeholder:text-secondary-text outline-none focus:border-primary focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="flex flex-col gap-1.5 text-body-md">
          <div className="flex items-center justify-between text-secondary-text">
            <span className="font-caption text-caption">
              Tạm tính ({totals.itemCount} món)
            </span>
            <span className="font-body text-body-md text-on-surface tabular-nums">
              {formatVND(totals.subtotal)}
            </span>
          </div>

          <div className="flex items-center justify-between text-secondary-text">
            <div className="flex items-center gap-1.5">
              <span className="font-caption text-caption">Giảm giá</span>
              <button
                type="button"
                onClick={onToggleDiscount}
                className="px-1.5 py-0.5 rounded-[6px] bg-soft-beige text-on-surface text-label-sm hover:bg-primary-90 transition-colors cursor-pointer"
              >
                {discountPercent > 0 ? 'Bỏ 10%' : 'Áp dụng 10%'}
              </button>
            </div>
            <span className="font-body text-body-md text-primary tabular-nums">
              {totals.discount > 0 ? `-${formatVND(totals.discount)}` : '0đ'}
            </span>
          </div>

          {(orderType === OrderTypeEnum.DELIVERY || totals.surcharge > 0) && (
            <div className="flex items-center justify-between text-secondary-text">
              <span className="font-caption text-caption">Phí giao hàng</span>
              <span className="font-body text-body-md text-on-surface tabular-nums">
                {formatVND(totals.surcharge)}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 mt-1 border-t border-border-default">
            <span className="font-section text-section-heading text-on-surface">
              Tổng cộng
            </span>
            <span className="font-page text-page-heading text-primary tabular-nums">
              {formatVND(totals.total)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-gutter-sm">
          <button
            type="button"
            disabled={isSubmittingOrder || cart.length === 0 || !hasOpenShift}
            onClick={onSaveOrder}
            className="col-span-5 inline-flex items-center justify-center gap-1.5 py-3 px-gutter-sm rounded-[8px] bg-surface text-on-surface border border-border-default font-label text-label-lg hover:bg-secondary-surface transition-colors duration-state-change whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <SaveIcon
              className="w-4 h-4 text-primary shrink-0"
              aria-hidden="true"
            />
            <span>LƯU ĐƠN</span>
          </button>

          <button
            type="button"
            disabled={isSubmittingOrder || cart.length === 0 || !hasOpenShift}
            onClick={onCheckout}
            className="col-span-7 inline-flex items-center justify-center gap-1.5 py-3 px-gutter-md rounded-[8px] bg-primary text-on-primary font-label text-label-lg hover:bg-sidebar-active active:scale-[0.99] transition-colors duration-state-change whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <CreditCardIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {isSubmittingOrder ? 'ĐANG LƯU...' : 'THANH TOÁN (F9)'}
            </span>
          </button>
        </div>
      </div>
    </aside>
  );
}
