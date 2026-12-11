import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  BikeIcon,
} from '../components/common/LucideIcons';
import {
  QUICK_DELIVERY_FEES,
  validateDeliveryRecipient,
  type DeliveryFormErrors,
} from '../components/pos/DeliveryInfoModal';
import { formatVND } from '../data/pos-catalog';

/**
 * Screen 2B — Dedicated Delivery Information form shown before StaffOrder
 * when staff selects DELIVERY on OrderTypeSelectionPage.
 */
export function DeliveryInfoPage() {
  const navigate = useNavigate();

  const [customerName, setCustomerName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [address, setAddress] = useState<string>('');
  const [deliveryFeeInput, setDeliveryFeeInput] = useState<string>('');
  const [deliveryNote, setDeliveryNote] = useState<string>('');
  const [errors, setErrors] = useState<DeliveryFormErrors>({});

  const parsedDeliveryFee =
    deliveryFeeInput.trim() === ''
      ? 0
      : Number.parseInt(deliveryFeeInput, 10);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const numericFee = Number.isNaN(parsedDeliveryFee) ? -1 : parsedDeliveryFee;
    const validationErrors = validateDeliveryRecipient({
      customerName,
      phone,
      address,
      deliveryFee: numericFee,
      deliveryNote,
    });
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const params = new URLSearchParams({
      type: 'delivery',
      customerName: customerName.trim(),
      phone: phone.trim(),
      address: address.trim(),
      deliveryFee: String(numericFee),
    });
    if (deliveryNote.trim()) {
      params.set('deliveryNote', deliveryNote.trim());
    }
    navigate(`/pos/order?${params.toString()}`);
  }

  return (
    <section
      aria-label="Thông tin giao hàng"
      className="w-full min-h-[calc(100vh-140px)] flex flex-col items-center justify-center py-6 px-4"
    >
      <div className="w-full max-w-2xl flex flex-col gap-6">
        {/* Top Navigation + Screen Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('/pos')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] bg-surface border border-slate-200 text-on-surface font-label text-caption hover:border-terracotta hover:bg-slate-50 transition-colors duration-state-change cursor-pointer"
            >
              <ArrowLeftIcon
                className="w-4 h-4 text-terracotta shrink-0"
                aria-hidden="true"
              />
              <span>Quay lại</span>
            </button>

            <div className="flex flex-col">
              <span className="font-label text-label-sm uppercase tracking-[0.14em] text-terracotta">
                DELIVERY ORDER
              </span>
              <h1 className="m-0 font-page text-page-heading text-on-surface leading-tight">
                Thông tin giao hàng
              </h1>
            </div>
          </div>

          <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 text-terracotta flex items-center justify-center shrink-0">
            <BikeIcon className="w-6 h-6" aria-hidden="true" />
          </div>
        </header>

        {/* Recipient Form Card */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-surface border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col gap-6"
        >
          <div className="pb-4 border-b border-slate-200/80 flex items-center justify-between gap-2">
            <div>
              <h2 className="m-0 font-section text-section-heading text-on-surface">
                Thông tin người nhận
              </h2>
              <p className="m-0 font-caption text-caption text-secondary-text mt-0.5">
                Có thể nhập ngay hoặc bỏ qua để chọn món trước — bắt buộc điền
                đầy đủ trước khi thanh toán.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 font-label text-label-sm text-slate-600 whitespace-nowrap">
              Phí ship theo địa điểm
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Tên khách hàng * */}
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-caption text-on-surface">
                Tên khách hàng <span className="text-danger">*</span>
              </span>
              <input
                id="delivery-customer-name"
                type="text"
                autoComplete="name"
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
                  <AlertCircleIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.customerName}</span>
                </span>
              )}
            </label>

            {/* Số điện thoại * */}
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-caption text-on-surface">
                Số điện thoại <span className="text-danger">*</span>
              </span>
              <input
                id="delivery-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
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
                  <AlertCircleIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.phone}</span>
                </span>
              )}
            </label>
          </div>

          {/* Địa chỉ giao hàng * */}
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-caption text-on-surface">
              Địa chỉ giao hàng <span className="text-danger">*</span>
            </span>
            <input
              id="delivery-address"
              type="text"
              autoComplete="street-address"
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
                <AlertCircleIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.address}</span>
              </span>
            )}
          </label>

          {/* Phí giao hàng (VNĐ) */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="delivery-fee"
              className="font-label text-caption text-on-surface"
            >
              Phí giao hàng (VNĐ)
            </label>
            <input
              id="delivery-fee"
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
              placeholder="Nhân viên kiểm tra phí ship rồi nhập (VD: 20000)"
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
                const isSelected = parsedDeliveryFee === fee;
                return (
                  <button
                    key={fee}
                    type="button"
                    onClick={() => {
                      setDeliveryFeeInput(fee === 0 ? '0' : String(fee));
                      if (errors.deliveryFee) {
                        setErrors((prev) => ({
                          ...prev,
                          deliveryFee: undefined,
                        }));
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

          {/* Ghi chú giao hàng */}
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-caption text-on-surface">
              Ghi chú giao hàng
            </span>
            <textarea
              id="delivery-note"
              rows={3}
              value={deliveryNote}
              onChange={(event) => setDeliveryNote(event.target.value)}
              placeholder="Ví dụ: Gọi trước khi giao..."
              className="w-full px-3.5 py-2.5 rounded-[10px] bg-surface-bg border border-slate-200 font-body text-body-md text-on-surface placeholder:text-muted-text outline-none focus:border-terracotta focus:ring-1 focus:ring-terracotta resize-none"
            />
          </label>

          {/* Actions */}
          <div className="pt-4 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate('/pos/order?type=delivery')}
              className="px-4 py-2.5 rounded-[10px] bg-slate-100 border border-slate-200 text-on-surface font-label text-caption hover:border-terracotta hover:text-terracotta transition-colors duration-state-change cursor-pointer"
            >
              Chọn món trước, nhập sau
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/pos')}
                className="px-5 py-2.5 rounded-[10px] bg-surface border border-slate-200 text-on-surface font-label text-label-lg hover:bg-slate-50 transition-colors duration-state-change cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-[10px] bg-terracotta text-on-primary font-label text-label-lg hover:bg-sidebar-active transition-colors duration-state-change cursor-pointer"
              >
                <span>Tiếp tục chọn món</span>
                <ArrowRightIcon
                  className="w-4 h-4 shrink-0"
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}

