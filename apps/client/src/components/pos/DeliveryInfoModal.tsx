import { useState, type FormEvent } from 'react';
import { Modal } from 'antd';
import { formatVND } from '../../data/pos-catalog';
import {
  AlertCircleIcon,
  ArrowRightIcon,
  BikeIcon,
  XIcon,
} from '../common/LucideIcons';

export const QUICK_DELIVERY_FEES: readonly number[] = [0, 15000, 20000, 30000];

export interface DeliveryRecipientDraft {
  customerName: string;
  phone: string;
  address: string;
  deliveryFee: number;
  deliveryNote: string;
}

export interface DeliveryFormErrors {
  customerName?: string;
  phone?: string;
  address?: string;
  deliveryFee?: string;
}

export function validateDeliveryRecipient(
  draft: DeliveryRecipientDraft
): DeliveryFormErrors {
  const nextErrors: DeliveryFormErrors = {};
  if (!draft.customerName.trim()) {
    nextErrors.customerName = 'Vui lòng nhập tên người nhận.';
  }
  const normalizedPhone = draft.phone.replace(/[\s.-]/g, '');
  if (!normalizedPhone) {
    nextErrors.phone = 'Vui lòng nhập số điện thoại liên hệ.';
  } else if (!/^\+?\d{9,12}$/.test(normalizedPhone)) {
    nextErrors.phone = 'Số điện thoại không hợp lệ (cần 9–12 chữ số).';
  }
  if (!draft.address.trim()) {
    nextErrors.address = 'Vui lòng nhập địa chỉ giao hàng.';
  }
  if (!Number.isFinite(draft.deliveryFee) || draft.deliveryFee < 0) {
    nextErrors.deliveryFee = 'Phí giao hàng phải từ 0đ trở lên.';
  }
  return nextErrors;
}

export function parseDeliveryNameParts(deliveryName: string): {
  customerName: string;
  phone: string;
} {
  const parts = deliveryName
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return {
      customerName: parts[0],
      phone: parts.slice(1).join(' · '),
    };
  }
  return {
    customerName: deliveryName.trim(),
    phone: '',
  };
}

export interface DeliveryInfoModalProps {
  open: boolean;
  initialDraft: DeliveryRecipientDraft;
  requireForCheckout: boolean;
  onClose: () => void;
  onConfirm: (draft: DeliveryRecipientDraft) => void;
}

interface DeliveryInfoModalBodyProps {
  initialDraft: DeliveryRecipientDraft;
  requireForCheckout: boolean;
  onClose: () => void;
  onConfirm: (draft: DeliveryRecipientDraft) => void;
}

function DeliveryInfoModalBody({
  initialDraft,
  requireForCheckout,
  onClose,
  onConfirm,
}: DeliveryInfoModalBodyProps) {
  const [customerName, setCustomerName] = useState<string>(
    initialDraft.customerName
  );
  const [phone, setPhone] = useState<string>(initialDraft.phone);
  const [address, setAddress] = useState<string>(initialDraft.address);
  const [deliveryFeeInput, setDeliveryFeeInput] = useState<string>(
    initialDraft.deliveryFee > 0 ? String(initialDraft.deliveryFee) : ''
  );
  const [deliveryNote, setDeliveryNote] = useState<string>(
    initialDraft.deliveryNote
  );
  const [errors, setErrors] = useState<DeliveryFormErrors>({});

  const parsedDeliveryFee =
    deliveryFeeInput.trim() === ''
      ? 0
      : Number.parseInt(deliveryFeeInput, 10);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const draft: DeliveryRecipientDraft = {
      customerName: customerName.trim(),
      phone: phone.trim(),
      address: address.trim(),
      deliveryFee: Number.isNaN(parsedDeliveryFee) ? -1 : parsedDeliveryFee,
      deliveryNote: deliveryNote.trim(),
    };
    const validationErrors = validateDeliveryRecipient(draft);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    onConfirm(draft);
  }

  return (
    <div className="bg-surface rounded-2xl overflow-hidden border border-slate-200">
      <header className="flex items-start justify-between gap-3 px-6 py-5 border-b border-slate-200/80 bg-surface-bg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-95 border border-terracotta/30 text-terracotta flex items-center justify-center shrink-0">
            <BikeIcon className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <span className="block font-label text-label-sm uppercase tracking-[0.14em] text-terracotta">
              DELIVERY ORDER
            </span>
            <h2 className="m-0 font-section text-section-heading text-on-surface leading-tight">
              Thông tin người nhận
            </h2>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng thông tin giao hàng"
          className="p-1.5 rounded-[8px] text-secondary-text hover:text-on-surface hover:bg-secondary-surface transition-colors cursor-pointer"
        >
          <XIcon className="w-4 h-4" aria-hidden="true" />
        </button>
      </header>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="p-6 flex flex-col gap-4"
      >
        {requireForCheckout && (
          <div
            role="status"
            className="flex items-start gap-2 px-3.5 py-2.5 rounded-[10px] bg-primary-95 border border-terracotta/35 text-on-surface font-caption text-caption"
          >
            <AlertCircleIcon
              className="w-4 h-4 text-terracotta shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              Vui lòng điền đầy đủ thông tin khách hàng trước khi tiến hành thanh
              toán đơn giao hàng.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-caption text-on-surface">
              Tên khách hàng <span className="text-danger">*</span>
            </span>
            <input
              id="modal-delivery-customer-name"
              type="text"
              value={customerName}
              onChange={(event) => {
                setCustomerName(event.target.value);
                if (errors.customerName) {
                  setErrors((prev) => ({ ...prev, customerName: undefined }));
                }
              }}
              placeholder="Nhập tên người nhận"
              aria-invalid={Boolean(errors.customerName)}
              className={[
                'w-full px-3.5 py-2.5 rounded-[10px] bg-surface-bg border font-body text-body-md text-on-surface placeholder:text-muted-text outline-none transition-colors focus:ring-1',
                errors.customerName
                  ? 'border-danger focus:border-danger focus:ring-danger'
                  : 'border-slate-200 focus:border-terracotta focus:ring-terracotta',
              ].join(' ')}
            />
            {errors.customerName && (
              <span
                role="alert"
                className="inline-flex items-center gap-1 font-caption text-label-sm text-danger"
              >
                <AlertCircleIcon
                  className="w-3.5 h-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{errors.customerName}</span>
              </span>
            )}
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-caption text-on-surface">
              Số điện thoại <span className="text-danger">*</span>
            </span>
            <input
              id="modal-delivery-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
                if (errors.phone) {
                  setErrors((prev) => ({ ...prev, phone: undefined }));
                }
              }}
              placeholder="Nhập số điện thoại"
              aria-invalid={Boolean(errors.phone)}
              className={[
                'w-full px-3.5 py-2.5 rounded-[10px] bg-surface-bg border font-body text-body-md text-on-surface placeholder:text-muted-text tabular-nums outline-none transition-colors focus:ring-1',
                errors.phone
                  ? 'border-danger focus:border-danger focus:ring-danger'
                  : 'border-slate-200 focus:border-terracotta focus:ring-terracotta',
              ].join(' ')}
            />
            {errors.phone && (
              <span
                role="alert"
                className="inline-flex items-center gap-1 font-caption text-label-sm text-danger"
              >
                <AlertCircleIcon
                  className="w-3.5 h-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{errors.phone}</span>
              </span>
            )}
          </label>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="font-label text-caption text-on-surface">
            Địa chỉ giao hàng <span className="text-danger">*</span>
          </span>
          <input
            id="modal-delivery-address"
            type="text"
            value={address}
            onChange={(event) => {
              setAddress(event.target.value);
              if (errors.address) {
                setErrors((prev) => ({ ...prev, address: undefined }));
              }
            }}
            placeholder="Số nhà, đường, phường/xã..."
            aria-invalid={Boolean(errors.address)}
            className={[
              'w-full px-3.5 py-2.5 rounded-[10px] bg-surface-bg border font-body text-body-md text-on-surface placeholder:text-muted-text outline-none transition-colors focus:ring-1',
              errors.address
                ? 'border-danger focus:border-danger focus:ring-danger'
                : 'border-slate-200 focus:border-terracotta focus:ring-terracotta',
            ].join(' ')}
          />
          {errors.address && (
            <span
              role="alert"
              className="inline-flex items-center gap-1 font-caption text-label-sm text-danger"
            >
              <AlertCircleIcon
                className="w-3.5 h-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>{errors.address}</span>
            </span>
          )}
        </label>

        {/* Phí giao hàng (VNĐ) */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="modal-delivery-fee"
            className="font-label text-caption text-on-surface"
          >
            Phí giao hàng (VNĐ)
          </label>
          <input
            id="modal-delivery-fee"
            type="number"
            min={0}
            step={1000}
            value={deliveryFeeInput}
            onChange={(event) => {
              setDeliveryFeeInput(event.target.value);
              if (errors.deliveryFee) {
                setErrors((prev) => ({ ...prev, deliveryFee: undefined }));
              }
            }}
            placeholder="Nhập phí ship theo địa điểm (VD: 20000)"
            aria-invalid={Boolean(errors.deliveryFee)}
            className={[
              'w-full px-3.5 py-2.5 rounded-[10px] bg-surface-bg border font-body text-body-md text-on-surface placeholder:text-muted-text tabular-nums outline-none transition-colors focus:ring-1',
              errors.deliveryFee
                ? 'border-danger focus:border-danger focus:ring-danger'
                : 'border-slate-200 focus:border-terracotta focus:ring-terracotta',
            ].join(' ')}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_DELIVERY_FEES.map((fee) => {
              const isSelected =
                (fee === 0 && parsedDeliveryFee === 0) ||
                parsedDeliveryFee === fee;
              return (
                <button
                  key={fee}
                  type="button"
                  onClick={() => {
                    setDeliveryFeeInput(fee === 0 ? '0' : String(fee));
                    if (errors.deliveryFee) {
                      setErrors((prev) => ({ ...prev, deliveryFee: undefined }));
                    }
                  }}
                  className={[
                    'px-2.5 py-1 rounded-[8px] font-label text-label-sm tabular-nums transition-colors cursor-pointer',
                    isSelected
                      ? 'bg-terracotta text-on-primary'
                      : 'bg-slate-100 border border-slate-200 text-on-surface hover:border-terracotta',
                  ].join(' ')}
                >
                  {fee === 0 ? 'Miễn phí (0đ)' : formatVND(fee)}
                </button>
              );
            })}
          </div>
          {errors.deliveryFee && (
            <span
              role="alert"
              className="inline-flex items-center gap-1 font-caption text-label-sm text-danger"
            >
              <AlertCircleIcon
                className="w-3.5 h-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>{errors.deliveryFee}</span>
            </span>
          )}
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="font-label text-caption text-on-surface">
            Ghi chú giao hàng
          </span>
          <textarea
            id="modal-delivery-note"
            rows={2}
            value={deliveryNote}
            onChange={(event) => setDeliveryNote(event.target.value)}
            placeholder="Ví dụ: Gọi trước khi giao..."
            className="w-full px-3.5 py-2 rounded-[10px] bg-surface-bg border border-slate-200 font-body text-body-md text-on-surface placeholder:text-muted-text outline-none focus:border-terracotta focus:ring-1 focus:ring-terracotta resize-none"
          />
        </label>

        <footer className="pt-4 border-t border-slate-200/80 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-[10px] bg-surface border border-slate-200 text-on-surface font-label text-caption hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[10px] bg-terracotta text-on-primary font-label text-caption hover:bg-sidebar-active transition-colors cursor-pointer"
          >
            <span>
              {requireForCheckout
                ? 'Lưu & Tiếp tục thanh toán'
                : 'Lưu thông tin giao hàng'}
            </span>
            <ArrowRightIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        </footer>
      </form>
    </div>
  );
}

/**
 * Reusable modal allowing staff to add or edit delivery recipient details
 * inside StaffOrder, and enforcing mandatory customer info before checkout.
 */
export function DeliveryInfoModal({
  open,
  initialDraft,
  requireForCheckout,
  onClose,
  onConfirm,
}: DeliveryInfoModalProps) {
  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      closable={false}
      width={560}
      destroyOnHidden
      styles={{ body: { padding: 0 } }}
    >
      {open && (
        <DeliveryInfoModalBody
          key={`${requireForCheckout}-${initialDraft.customerName}-${initialDraft.phone}-${initialDraft.address}-${initialDraft.deliveryFee}`}
          initialDraft={initialDraft}
          requireForCheckout={requireForCheckout}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      )}
    </Modal>
  );
}
