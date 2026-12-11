import { useState } from 'react';
import type { IPosProduct } from '@ipos/shared';
import { Modal } from 'antd';
import { formatVND } from '../../data/pos-catalog';
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  CheckIcon,
  CupSodaIcon,
  MinusIcon,
  PlusCircleIcon,
  PlusIcon,
  SparklesIcon,
  StickyNoteIcon,
} from '../common/LucideIcons';

const SCR03_SUGAR_LEVELS: readonly string[] = [
  '0%',
  '25%',
  '50%',
  '75%',
  '100%',
];

const SCR03_ICE_LEVELS: readonly string[] = [
  'Không đá',
  'Ít đá',
  'Bình thường',
  'Nhiều đá',
];

export interface CustomizeItemDraft {
  sizeCode: string;
  sugarLevel: string | null;
  iceLevel: string | null;
  toppingQuantities: Record<number, number>;
  note: string;
  quantity: number;
}

export interface CustomizeItemModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  product: IPosProduct | null;
  availableProducts: readonly IPosProduct[];
  activeOrderLabel: string;
  currentCartItemCount: number;
  initialDraft: CustomizeItemDraft;
  onSelectProduct?: (nextProduct: IPosProduct) => void;
  onClose: () => void;
  onConfirm: (product: IPosProduct, draft: CustomizeItemDraft) => void;
}

interface CustomizeItemModalBodyProps {
  mode: 'add' | 'edit';
  product: IPosProduct;
  availableProducts: readonly IPosProduct[];
  activeOrderLabel: string;
  currentCartItemCount: number;
  initialDraft: CustomizeItemDraft;
  onSelectProduct?: (nextProduct: IPosProduct) => void;
  onClose: () => void;
  onConfirm: (product: IPosProduct, draft: CustomizeItemDraft) => void;
}

function CustomizeItemModalBody({
  mode,
  product,
  availableProducts,
  activeOrderLabel,
  currentCartItemCount,
  initialDraft,
  onSelectProduct,
  onClose,
  onConfirm,
}: CustomizeItemModalBodyProps) {
  const defaultSizeCode =
    product.sizes.find((s) => s.code === initialDraft.sizeCode)?.code ??
    product.sizes.find((s) => s.isDefault)?.code ??
    product.sizes[0]?.code ??
    'M';

  const [sizeCode, setSizeCode] = useState<string>(defaultSizeCode);
  const [sugarLevel, setSugarLevel] = useState<string | null>(
    product.hasSugarIce ? initialDraft.sugarLevel ?? '75%' : null
  );
  const [iceLevel, setIceLevel] = useState<string | null>(
    product.hasSugarIce ? initialDraft.iceLevel ?? 'Bình thường' : null
  );
  const [toppingQuantities, setToppingQuantities] = useState<
    Record<number, number>
  >(product.hasToppings ? { ...initialDraft.toppingQuantities } : {});
  const [note, setNote] = useState<string>(initialDraft.note);
  const [quantity, setQuantity] = useState<number>(initialDraft.quantity);

  const supportsSize = product.sizes.length > 1;
  const showToppings = product.hasToppings && product.toppings.length > 0;

  const selectedSize =
    product.sizes.find((s) => s.code === sizeCode) ?? product.sizes[0];
  const sizeAdjustment = selectedSize?.priceDelta ?? 0;

  const toppingSubtotal = showToppings
    ? Object.entries(toppingQuantities).reduce((sum, [idStr, qty]) => {
        if (qty <= 0) return sum;
        const found = product.toppings.find((t) => t.id === Number(idStr));
        return sum + (found ? found.price * qty : 0);
      }, 0)
    : 0;

  const finalUnitPrice = product.basePrice + sizeAdjustment + toppingSubtotal;
  const totalItemPrice = finalUnitPrice * quantity;

  function toggleTopping(toppingId: number): void {
    setToppingQuantities((prev) => {
      if ((prev[toppingId] ?? 0) > 0) {
        const next = { ...prev };
        delete next[toppingId];
        return next;
      }
      return { ...prev, [toppingId]: 1 };
    });
  }

  function changeToppingQty(toppingId: number, delta: number): void {
    setToppingQuantities((prev) => {
      const nextQty = (prev[toppingId] ?? 0) + delta;
      if (nextQty <= 0) {
        const next = { ...prev };
        delete next[toppingId];
        return next;
      }
      return { ...prev, [toppingId]: Math.min(10, nextQty) };
    });
  }

  const previewOptions: string[] = [];
  if (selectedSize && supportsSize) {
    previewOptions.push(`Size ${selectedSize.code}`);
  }
  if (product.hasSugarIce && sugarLevel) {
    previewOptions.push(`${sugarLevel} đường`);
  }
  if (product.hasSugarIce && iceLevel) {
    previewOptions.push(iceLevel);
  }
  if (showToppings) {
    for (const tp of product.toppings) {
      const q = toppingQuantities[tp.id] ?? 0;
      if (q > 0) {
        previewOptions.push(q > 1 ? `${tp.name} x${q}` : tp.name);
      }
    }
  }

  const selectableProducts = availableProducts.filter((p) => p.isAvailable);

  return (
    <div className="bg-surface-bg rounded-md overflow-hidden flex flex-col max-h-[90vh]">
      {/* SCR-03 Contextual Topbar */}
      <header className="w-full shrink-0 bg-surface-bg border-b border-border-default px-gutter-xl py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded-[8px] bg-surface border border-border-default text-on-surface font-label text-caption hover:bg-secondary-surface transition-colors duration-state-change cursor-pointer"
          >
            <ArrowLeftIcon
              className="w-4 h-4 text-primary shrink-0"
              aria-hidden="true"
            />
            <span>Quay lại {activeOrderLabel}</span>
          </button>
          <span className="font-caption text-caption text-secondary-text">
            SCR-03 · Tùy chỉnh món trước khi thêm vào giỏ
          </span>
        </div>

        {mode === 'add' &&
          onSelectProduct &&
          selectableProducts.length > 1 && (
            <div className="flex items-center gap-gutter-sm">
              <span className="font-caption text-caption text-secondary-text">
                Đổi món:
              </span>
              <select
                aria-label="Chọn sản phẩm tùy chỉnh"
                value={String(product.id)}
                onChange={(event) => {
                  const found = selectableProducts.find(
                    (p) => p.id === Number(event.target.value)
                  );
                  if (found) {
                    onSelectProduct(found);
                  }
                }}
                className="rounded-[8px] bg-surface border border-border-default px-3 py-1.5 font-label text-caption text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              >
                {selectableProducts.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
      </header>

      {/* MAIN BENTO GRID (8 cols left / 4 cols sticky right) */}
      <div className="flex-1 overflow-y-auto pos-scroll p-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* LEFT COLUMN (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
          {/* E2: Out-of-stock warning */}
          {product.isOutOfStock && (
            <div
              role="alert"
              className="flex items-start gap-2 p-gutter-md rounded-md bg-primary-95 border border-warning/40 text-on-surface font-caption text-caption"
            >
              <AlertCircleIcon
                className="w-4 h-4 text-warning shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Cảnh báo tồn kho: Nguyên liệu cho món này đang sắp hoặc đã hết.
                Vui lòng kiểm tra quầy Bar trước khi xác nhận.
              </span>
            </div>
          )}

          {/* A. Product Information Card */}
          <section
            aria-label="Thông tin sản phẩm"
            className="bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-gutter-lg"
          >
            <div className="flex items-center gap-gutter-lg min-w-0">
              {product.imageUrl ? (
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="w-24 h-24 rounded-md object-cover border border-border-default shrink-0 bg-secondary-surface"
                />
              ) : (
                <div className="w-24 h-24 rounded-md border border-border-default bg-secondary-surface flex items-center justify-center font-section text-primary shrink-0">
                  {product.code}
                </div>
              )}

              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <h2 className="m-0 font-page text-page-heading text-on-surface leading-tight">
                    {product.name}
                  </h2>
                  {product.categoryName && (
                    <span className="px-2.5 py-0.5 rounded-full bg-primary-95 text-primary font-label text-label-sm">
                      {product.categoryName}
                    </span>
                  )}
                </div>
                <p className="m-0 font-caption text-caption text-secondary-text">
                  Mã món: <span className="font-label">{product.code}</span>
                </p>
                <p className="m-0 font-caption text-caption text-secondary-text">
                  Base Price:{' '}
                  <strong className="font-label text-primary tabular-nums">
                    {formatVND(product.basePrice)}
                  </strong>
                </p>
              </div>
            </div>

            {/* Quantity Stepper */}
            <div className="flex flex-col items-end gap-1 shrink-0 self-end sm:self-center">
              <span className="font-caption text-caption text-secondary-text">
                Số lượng
              </span>
              <div className="inline-flex items-center gap-gutter-sm p-1 rounded-full bg-secondary-surface border border-border-default">
                <button
                  type="button"
                  aria-label="Giảm số lượng"
                  onClick={() => setQuantity((prev) => Math.max(1, prev - 1))}
                  className="w-8 h-8 rounded-full bg-surface border border-border-default flex items-center justify-center text-on-surface hover:bg-soft-beige cursor-pointer"
                >
                  <MinusIcon className="w-4 h-4" aria-hidden="true" />
                </button>
                <span className="w-8 text-center font-section text-section-heading text-on-surface tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Tăng số lượng"
                  onClick={() => setQuantity((prev) => Math.min(99, prev + 1))}
                  className="w-8 h-8 rounded-full bg-surface border border-border-default flex items-center justify-center text-on-surface hover:bg-soft-beige cursor-pointer"
                >
                  <PlusIcon className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>

          {/* B. Size Selection */}
          {supportsSize && (
            <section
              aria-label="Chọn kích cỡ"
              className="bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-gutter-sm">
                  <CupSodaIcon
                    className="w-5 h-5 text-primary shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="m-0 font-section text-section-heading text-on-surface">
                    Size Selection
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-secondary-surface text-secondary-text font-label text-label-sm">
                  Bắt buộc · Chọn 1
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
                {product.sizes.map((opt) => {
                  const active = sizeCode === opt.code;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSizeCode(opt.code)}
                      className={[
                        'p-gutter-md rounded-[8px] border text-left flex flex-col gap-1 transition-colors duration-state-change cursor-pointer',
                        active
                          ? 'border-2 border-primary bg-primary-95'
                          : 'border-border-default bg-surface-bg hover:bg-secondary-surface',
                      ].join(' ')}
                    >
                      <span
                        className={[
                          'font-label text-label-lg',
                          active ? 'text-primary' : 'text-on-surface',
                        ].join(' ')}
                      >
                        {opt.label}
                      </span>
                      <span className="font-caption text-caption text-secondary-text tabular-nums">
                        {opt.priceDelta > 0
                          ? `+${formatVND(opt.priceDelta)}`
                          : 'Tiêu chuẩn (+0đ)'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* C & D. Sugar Level + Ice Level */}
          {product.hasSugarIce && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
              <section
                aria-label="Mức đường"
                className="bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-gutter-md"
              >
                <div className="flex items-center justify-between">
                  <h3 className="m-0 font-section text-section-heading text-on-surface">
                    Sugar Level
                  </h3>
                  <span className="font-label text-label-sm text-secondary-text">
                    Chọn 1
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-gutter-xs">
                  {SCR03_SUGAR_LEVELS.map((level) => {
                    const active = sugarLevel === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setSugarLevel(level)}
                        className={[
                          'py-2 px-2 rounded-[8px] border text-caption font-label transition-colors duration-state-change cursor-pointer',
                          active
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-border-default bg-surface-bg text-on-surface hover:bg-secondary-surface',
                        ].join(' ')}
                      >
                        {level}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section
                aria-label="Mức đá"
                className="bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-gutter-md"
              >
                <div className="flex items-center justify-between">
                  <h3 className="m-0 font-section text-section-heading text-on-surface">
                    Ice Level
                  </h3>
                  <span className="font-label text-label-sm text-secondary-text">
                    Chọn 1
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-gutter-xs">
                  {SCR03_ICE_LEVELS.map((level) => {
                    const active = iceLevel === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setIceLevel(level)}
                        className={[
                          'py-2 px-2 rounded-[8px] border text-caption font-label transition-colors duration-state-change cursor-pointer',
                          active
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-border-default bg-surface-bg text-on-surface hover:bg-secondary-surface',
                        ].join(' ')}
                      >
                        {level}
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* E. Toppings Selection (Multi-select + Quantity Stepper; hidden per E3 if unsupported) */}
          {showToppings && (
            <section
              aria-label="Chọn topping"
              className="bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-gutter-sm">
                  <SparklesIcon
                    className="w-5 h-5 text-primary shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="m-0 font-section text-section-heading text-on-surface">
                    Toppings Selection
                  </h3>
                </div>
                <span className="font-label text-label-sm text-secondary-text">
                  Tùy chọn · Chọn nhiều món &amp; số lượng
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                {product.toppings.map((tp) => {
                  const tQty = toppingQuantities[tp.id] ?? 0;
                  const active = tQty > 0;
                  return (
                    <div
                      key={tp.id}
                      className={[
                        'p-gutter-sm rounded-[8px] border flex items-center justify-between gap-gutter-sm transition-colors duration-state-change',
                        active
                          ? 'border-primary bg-primary-95/60'
                          : 'border-border-default bg-surface-bg hover:bg-secondary-surface',
                      ].join(' ')}
                    >
                      <button
                        type="button"
                        onClick={() => toggleTopping(tp.id)}
                        className="flex-1 text-left flex items-center justify-between gap-gutter-sm min-w-0 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-gutter-sm min-w-0">
                          <span
                            className={[
                              'w-4 h-4 rounded-sm border flex items-center justify-center shrink-0',
                              active
                                ? 'bg-primary border-primary text-on-primary'
                                : 'bg-surface border-border-default',
                            ].join(' ')}
                          >
                            {active && (
                              <CheckIcon
                                className="w-3 h-3"
                                aria-hidden="true"
                              />
                            )}
                          </span>
                          <span className="font-label text-caption text-on-surface truncate">
                            {tp.name}
                          </span>
                        </span>
                        <span className="font-caption text-label-sm text-primary tabular-nums whitespace-nowrap">
                          +{formatVND(tp.price)}
                        </span>
                      </button>

                      {active && (
                        <div className="inline-flex items-center gap-1 bg-surface border border-border-default rounded-full px-1 py-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => changeToppingQty(tp.id, -1)}
                            aria-label={`Giảm ${tp.name}`}
                            className="w-5 h-5 rounded-full flex items-center justify-center text-on-surface hover:bg-soft-beige cursor-pointer"
                          >
                            <MinusIcon className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <span className="w-4 text-center font-label text-caption tabular-nums">
                            {tQty}
                          </span>
                          <button
                            type="button"
                            onClick={() => changeToppingQty(tp.id, 1)}
                            aria-label={`Tăng ${tp.name}`}
                            className="w-5 h-5 rounded-full flex items-center justify-center text-on-surface hover:bg-soft-beige cursor-pointer"
                          >
                            <PlusIcon className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* F. Special Instructions / Notes */}
          <section
            aria-label="Ghi chú đặc biệt"
            className="bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-gutter-sm"
          >
            <div className="flex items-center gap-gutter-sm">
              <StickyNoteIcon
                className="w-5 h-5 text-primary shrink-0"
                aria-hidden="true"
              />
              <h3 className="m-0 font-section text-section-heading text-on-surface">
                Special Instructions / Notes
              </h3>
            </div>
            <textarea
              id="cust-notes"
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Nhập ghi chú đặc biệt (VD: Ít bọt, để riêng topping, không ống hút…)"
              className="w-full rounded-[8px] bg-surface-bg border border-border-default px-3 py-2 font-body text-body-md text-on-surface placeholder:text-muted-text outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none"
            />
          </section>
        </div>

        {/* RIGHT COLUMN (4 cols): Sticky Summary & 5-Line Price Breakdown */}
        <aside
          aria-label="Tính giá và xác nhận"
          className="lg:col-span-4 bg-surface border border-border-default rounded-md p-gutter-xl lg:sticky lg:top-0 flex flex-col gap-gutter-lg"
        >
          <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-border-default">
            <h3 className="m-0 font-section text-section-heading text-on-surface whitespace-nowrap">
              Tóm tắt
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-secondary-surface text-on-surface font-label text-label-sm tabular-nums whitespace-nowrap">
              {activeOrderLabel} · {currentCartItemCount} món
            </span>
          </div>

          {/* Live Cart Preview Box */}
          <div className="p-gutter-md rounded-[8px] bg-secondary-surface/60 border border-border-default flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-product text-product-name text-on-surface">
                {quantity}x {product.name}
              </span>
              <span className="font-label text-caption text-primary tabular-nums">
                {formatVND(totalItemPrice)}
              </span>
            </div>
            <p className="m-0 font-caption text-caption text-secondary-text leading-snug">
              {previewOptions.length > 0
                ? previewOptions.join(' · ')
                : 'Phần tiêu chuẩn'}
            </p>
            {note.trim() && (
              <p className="m-0 mt-1 px-2 py-1 rounded-[6px] bg-primary-95 text-primary font-caption text-label-sm">
                Note: {note.trim()}
              </p>
            )}
          </div>

          {/* 5-Line Price Calculation */}
          <div className="flex flex-col gap-gutter-sm text-body-md">
            <div className="flex items-center justify-between">
              <span className="font-body text-body-md text-secondary-text">
                Base Price
              </span>
              <span className="font-body text-body-md text-on-surface tabular-nums">
                {formatVND(product.basePrice)}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="font-body text-body-md text-secondary-text">
                Size Adjustment
              </span>
              <span className="font-body text-body-md text-on-surface tabular-nums">
                {sizeAdjustment > 0 ? `+${formatVND(sizeAdjustment)}` : '0đ'}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="font-body text-body-md text-secondary-text">
                Topping Subtotal
              </span>
              <span className="font-body text-body-md text-on-surface tabular-nums">
                {toppingSubtotal > 0 ? `+${formatVND(toppingSubtotal)}` : '0đ'}
              </span>
            </div>

            <div className="flex items-center justify-between pt-gutter-sm border-t border-border-default">
              <span className="font-label text-label-lg text-on-surface">
                Final Unit Price
              </span>
              <span className="font-label text-label-lg text-on-surface tabular-nums">
                {formatVND(finalUnitPrice)}
              </span>
            </div>

            <div className="flex items-baseline justify-between pt-gutter-sm border-t border-border-default">
              <span className="font-section text-section-heading text-on-surface">
                Total Item Price
              </span>
              <span className="font-page text-page-heading text-primary tabular-nums">
                {formatVND(totalItemPrice)}
              </span>
            </div>
          </div>

          {/* Primary Actions: Cancel & Add to Order */}
          <div className="grid grid-cols-3 gap-gutter-sm pt-gutter-xs">
            <button
              type="button"
              onClick={onClose}
              className="col-span-1 py-3 px-gutter-sm rounded-[8px] bg-surface border border-border-default text-on-surface font-label text-label-lg hover:bg-secondary-surface transition-colors duration-state-change cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() =>
                onConfirm(product, {
                  sizeCode,
                  sugarLevel: product.hasSugarIce ? sugarLevel : null,
                  iceLevel: product.hasSugarIce ? iceLevel : null,
                  toppingQuantities: showToppings ? toppingQuantities : {},
                  note: note.trim(),
                  quantity,
                })
              }
              className="col-span-2 inline-flex items-center justify-center gap-gutter-sm py-3 px-gutter-md rounded-[8px] bg-primary text-on-primary font-label text-label-lg hover:bg-sidebar-active transition-colors duration-state-change cursor-pointer"
            >
              <PlusCircleIcon
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              />
              <span>{mode === 'edit' ? 'Cập nhật món' : 'Add to Order'}</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

/**
 * SCR-03 · Product Customization Bento Modal (8/4 split, 5-line price breakdown,
 * multi-quantity toppings, E2 stock warning, and E3 conditional toppings).
 */
export function CustomizeItemModal({
  open,
  mode,
  product,
  availableProducts,
  activeOrderLabel,
  currentCartItemCount,
  initialDraft,
  onSelectProduct,
  onClose,
  onConfirm,
}: CustomizeItemModalProps) {
  return (
    <Modal
      open={open && Boolean(product)}
      onCancel={onClose}
      footer={null}
      closable={false}
      width={1080}
      centered
      destroyOnHidden
      styles={{ body: { padding: 0 } }}
    >
      {product && (
        <CustomizeItemModalBody
          key={`${mode}-${product.id}`}
          mode={mode}
          product={product}
          availableProducts={availableProducts}
          activeOrderLabel={activeOrderLabel}
          currentCartItemCount={currentCartItemCount}
          initialDraft={initialDraft}
          onSelectProduct={onSelectProduct}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      )}
    </Modal>
  );
}
