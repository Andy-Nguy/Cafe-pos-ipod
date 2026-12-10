import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  OrderStatusEnum,
  OrderTypeEnum,
  PaymentMethodEnum,
  PaymentStatusEnum,
  PermissionCodeEnum,
  type IOrderDetail,
  type IPaymentCompletionResult,
  type IPosProduct,
  type IQrInitiateResponse,
  type IShiftInfo,
  type IUserProfile,
} from '@ipos/shared';
import { Alert, Modal, Spin } from 'antd';
import { useAuth } from '../../contexts/AuthContext';
import { formatVND } from '../../data/pos-catalog';
import { getApiErrorMessage } from '../../services/api.service';
import { posApi } from '../../services/pos.service';
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  BadgeCheckIcon,
  BanknoteIcon,
  CheckIcon,
  InfoIcon,
  LockIcon,
  PrinterIcon,
  QrCodeIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  StickyNoteIcon,
  UserCheckIcon,
} from '../common/LucideIcons';
import {
  CashierAuthModal,
  type CashierAuthModalMode,
} from './CashierAuthModal';

const DATE_TIME_VN_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const TIME_VN_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
});

const STANDARD_CASH_BILLS: readonly number[] = [
  100000, 150000, 200000, 500000, 1000000,
];

function formatDateTimeVN(isoDate: string | Date): string {
  const date = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return DATE_TIME_VN_FORMATTER.format(date);
}

function getInitials(fullName: string | undefined): string {
  if (!fullName) {
    return 'NV';
  }
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'NV';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function buildQuickCashAmounts(totalDue: number): number[] {
  const amounts: number[] = [totalDue];
  for (const bill of STANDARD_CASH_BILLS) {
    if (amounts.length >= 4) {
      break;
    }
    if (bill > totalDue && !amounts.includes(bill)) {
      amounts.push(bill);
    }
  }
  let nextStep = Math.ceil((totalDue + 50000) / 50000) * 50000;
  while (amounts.length < 4) {
    if (!amounts.includes(nextStep)) {
      amounts.push(nextStep);
    }
    nextStep += 50000;
  }
  return amounts;
}

function formatPaymentMethodLabel(method: PaymentMethodEnum | undefined): string {
  if (method === PaymentMethodEnum.CASH) {
    return 'Cash';
  }
  if (method === PaymentMethodEnum.QR_TRANSFER) {
    return 'QR Bank Transfer';
  }
  return '—';
}

export interface CheckoutModalProps {
  open: boolean;
  order: IOrderDetail | null;
  currentShift?: IShiftInfo | null;
  products?: readonly IPosProduct[];
  onClose: () => void;
  onPaymentCompleted: (result: IPaymentCompletionResult) => void;
  onReturnDashboard?: () => void;
}

interface CheckoutModalBodyProps {
  order: IOrderDetail;
  currentShift?: IShiftInfo | null;
  products?: readonly IPosProduct[];
  onClose: () => void;
  onPaymentCompleted: (result: IPaymentCompletionResult) => void;
  onReturnDashboard?: () => void;
}

function CheckoutModalBody({
  order,
  currentShift,
  products,
  onClose,
  onPaymentCompleted,
  onReturnDashboard,
}: CheckoutModalBodyProps) {
  const { user, hasPermission } = useAuth();

  // Payment method & UC-07 Cash state
  const [method, setMethod] = useState<PaymentMethodEnum>(
    PaymentMethodEnum.CASH
  );
  const [cashReceived, setCashReceived] = useState<string>(
    String(order.totalAmount)
  );
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inlineToast, setInlineToast] = useState<string | null>(null);

  // UC-08 QR Transfer state
  const [qrData, setQrData] = useState<IQrInitiateResponse | null>(null);
  const [isLoadingQr, setIsLoadingQr] = useState<boolean>(false);
  const [qrInitError, setQrInitError] = useState<string | null>(null);
  const [qrImgFailed, setQrImgFailed] = useState<boolean>(false);
  const [qrReloadTick, setQrReloadTick] = useState<number>(0);
  const [qrReferenceInput, setQrReferenceInput] = useState<string>('');
  const [qrPaidAmountInput, setQrPaidAmountInput] = useState<string>(
    String(order.totalAmount)
  );
  const [bankTxIdInput, setBankTxIdInput] = useState<string>('');

  // Completed summary (shows Bar Ticket & print status / printer warning)
  const [completedResult, setCompletedResult] =
    useState<IPaymentCompletionResult | null>(null);

  // Cashier session lock & auto-lock controls (SCR-04)
  const [isSessionLocked, setIsSessionLocked] = useState<boolean>(false);
  const [autoLockMinutes, setAutoLockMinutes] = useState<number>(5);
  const [authModalState, setAuthModalState] = useState<{
    open: boolean;
    mode: CashierAuthModalMode;
    subtitle?: string;
  }>({ open: false, mode: 'switch' });

  // Live Transaction & Cashier Audit Log (real Backend PAID orders)
  const [paidOrders, setPaidOrders] = useState<IOrderDetail[]>([]);
  const [isLoadingAuditLog, setIsLoadingAuditLog] = useState<boolean>(true);
  const [auditReloadTick, setAuditReloadTick] = useState<number>(0);

  const canProcessPayment = hasPermission([PermissionCodeEnum.PROCESS_PAYMENT]);

  const productImageById = useMemo(() => {
    const map = new Map<number, string | null>();
    if (products) {
      for (const product of products) {
        map.set(product.id, product.imageUrl);
      }
    }
    return map;
  }, [products]);

  const quickCashAmounts = useMemo(
    () => buildQuickCashAmounts(order.totalAmount),
    [order.totalAmount]
  );

  // Load recent real PAID orders for Section 4 Audit Log
  useEffect(() => {
    let ignore = false;
    setIsLoadingAuditLog(true);

    async function loadPaidTransactions(): Promise<void> {
      try {
        const res = await posApi.listOrders({
          status: OrderStatusEnum.PAID,
          page: 1,
          limit: 10,
        });
        if (!ignore) {
          setPaidOrders(res.items);
        }
      } catch {
        if (!ignore) {
          setPaidOrders([]);
        }
      } finally {
        if (!ignore) {
          setIsLoadingAuditLog(false);
        }
      }
    }

    void loadPaidTransactions();

    return () => {
      ignore = true;
    };
  }, [auditReloadTick]);

  // UC-08: Initiate QR payment on tab selection
  useEffect(() => {
    if (method !== PaymentMethodEnum.QR_TRANSFER || qrData) {
      return;
    }

    let ignore = false;
    setIsLoadingQr(true);
    setQrInitError(null);
    setQrImgFailed(false);
    setErrorMsg(null);

    async function loadQr(): Promise<void> {
      try {
        const res = await posApi.initiateQrPayment(order.id);
        if (!ignore) {
          setQrData(res);
          setQrReferenceInput(res.payment.referenceCode ?? '');
          setQrPaidAmountInput(String(res.payment.amountDue));
        }
      } catch (error) {
        if (!ignore) {
          const msg = getApiErrorMessage(
            error,
            'Không thể khởi tạo mã QR chuyển khoản'
          );
          setQrInitError(msg);
          setErrorMsg(msg);
        }
      } finally {
        if (!ignore) {
          setIsLoadingQr(false);
        }
      }
    }

    void loadQr();

    return () => {
      ignore = true;
    };
  }, [method, order.id, qrData, qrReloadTick]);

  const lockSession = useCallback((isAuto: boolean): void => {
    setIsSessionLocked(true);
    setAuthModalState({
      open: true,
      mode: 'lock',
      subtitle: isAuto
        ? 'Phiên tự động khóa do không thao tác'
        : 'Quầy thu ngân đã được khóa thủ công',
    });
  }, []);

  // Configurable auto-lock inactivity timer
  useEffect(() => {
    if (isSessionLocked || completedResult) {
      return;
    }

    let timerId = window.setTimeout(() => {
      lockSession(true);
    }, autoLockMinutes * 60 * 1000);

    function resetTimer(): void {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        lockSession(true);
      }, autoLockMinutes * 60 * 1000);
    }

    window.addEventListener('mousedown', resetTimer);
    window.addEventListener('keydown', resetTimer);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('mousedown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [autoLockMinutes, isSessionLocked, completedResult, lockSession]);

  const receivedNum = Number.parseInt(cashReceived || '0', 10) || 0;
  const cashShortage = Math.max(0, order.totalAmount - receivedNum);
  const changeAmount = Math.max(0, receivedNum - order.totalAmount);

  const qrPaidNum = Number.parseInt(qrPaidAmountInput || '0', 10) || 0;
  const isQrReconciled =
    Boolean(qrData) &&
    qrReferenceInput.trim().length > 0 &&
    qrPaidNum >= order.totalAmount;

  const totalItemCount = useMemo(
    () => order.items.reduce((sum, item) => sum + item.quantity, 0),
    [order.items]
  );

  const orderMetaLabel =
    order.orderType === OrderTypeEnum.DINE_IN
      ? `Tại bàn · ${order.tableLabel ?? 'Bàn 01'}`
      : order.orderType === OrderTypeEnum.TAKEAWAY
        ? 'Mang đi'
        : 'Giao hàng';

  const cashierName = user?.fullName || 'Chưa xác định';
  const cashierEmail = user?.email || '—';
  const primaryRoleName = user?.roles[0]?.displayName ?? 'Staff';

  const shiftLabel = currentShift
    ? `Ca #${currentShift.id} · mở lúc ${TIME_VN_FORMATTER.format(
        new Date(currentShift.openedAt)
      )}`
    : `Ca #${order.shiftId}`;

  // Confirmation readiness state
  let confirmBadgeLabel = 'Ready';
  let confirmBadgeClasses = 'bg-primary-95 text-primary';
  let confirmStatusText = 'Ready to Confirm';
  let canConfirm = true;

  if (isSessionLocked) {
    confirmBadgeLabel = 'Locked';
    confirmBadgeClasses = 'bg-secondary-surface text-secondary-text';
    confirmStatusText = 'Session Locked';
    canConfirm = false;
  } else if (!canProcessPayment) {
    confirmBadgeLabel = 'No Access';
    confirmBadgeClasses = 'bg-primary-95 text-danger';
    confirmStatusText = 'Restricted Role';
    canConfirm = false;
  } else if (method === PaymentMethodEnum.CASH) {
    if (cashShortage > 0) {
      confirmBadgeLabel = 'Insufficient';
      confirmBadgeClasses = 'bg-primary-95 text-danger';
      confirmStatusText = `Thiếu ${formatVND(cashShortage)}`;
      canConfirm = false;
    }
  } else if (isLoadingQr) {
    confirmBadgeLabel = 'Loading QR';
    confirmBadgeClasses = 'bg-secondary-surface text-secondary-text';
    confirmStatusText = 'Đang khởi tạo VietQR';
    canConfirm = false;
  } else if (!isQrReconciled) {
    confirmBadgeLabel = 'Pending QR';
    confirmBadgeClasses = 'bg-secondary-surface text-warning';
    confirmStatusText = 'Chờ đối chiếu chuyển khoản';
    canConfirm = false;
  }

  async function handleConfirmPayment(): Promise<void> {
    if (isSessionLocked) {
      lockSession(false);
      return;
    }
    if (!canProcessPayment) {
      setErrorMsg(
        'Tài khoản hiện tại không có quyền xác nhận thanh toán (PROCESS_PAYMENT).'
      );
      return;
    }

    if (method === PaymentMethodEnum.CASH) {
      if (receivedNum < order.totalAmount) {
        setErrorMsg(
          `Khách đưa thiếu ${formatVND(order.totalAmount - receivedNum)}. Không thể xác nhận thanh toán.`
        );
        return;
      }

      setErrorMsg(null);
      setIsSubmitting(true);
      try {
        const result = await posApi.payByCash(order.id, {
          amountReceived: receivedNum,
        });
        setCompletedResult(result);
        setAuditReloadTick((prev) => prev + 1);
        onPaymentCompleted(result);
      } catch (error) {
        setErrorMsg(
          getApiErrorMessage(
            error,
            'Thanh toán tiền mặt thất bại, vui lòng thử lại'
          )
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // UC-08 QR Transfer confirmation
    if (!qrReferenceInput.trim()) {
      setErrorMsg('Vui lòng nhập mã tham chiếu giao dịch để đối chiếu.');
      return;
    }
    if (qrPaidNum < order.totalAmount) {
      setErrorMsg(
        `Số tiền thực nhận chưa đủ (${formatVND(qrPaidNum)} / ${formatVND(order.totalAmount)}). Đơn hàng vẫn ở trạng thái UNPAID.`
      );
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const result = await posApi.confirmQrPayment(order.id, {
        paymentId: qrData?.payment.id,
        referenceCode: qrReferenceInput.trim(),
        paidAmount: qrPaidNum,
        bankTransactionId: bankTxIdInput.trim() || null,
      });
      setCompletedResult(result);
      setAuditReloadTick((prev) => prev + 1);
      onPaymentCompleted(result);
    } catch (error) {
      setErrorMsg(
        getApiErrorMessage(
          error,
          'Không thể xác nhận chuyển khoản QR, vui lòng kiểm tra lại giao dịch'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleCashierAuthenticated(authenticatedUser: IUserProfile): void {
    setIsSessionLocked(false);
    setAuthModalState((prev) => ({ ...prev, open: false }));
    setErrorMsg(null);
    setInlineToast(
      `Đã xác thực thu ngân: ${authenticatedUser.fullName} (${
        authenticatedUser.roles[0]?.displayName ?? 'Staff'
      }).`
    );
  }

  function handlePrintReceipt(): void {
    setInlineToast(
      `Đã gửi lệnh in hóa đơn ${completedResult?.order.orderCode ?? order.orderCode}.`
    );
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      try {
        window.print();
      } catch {
        // Ignore print failures in headless/jsdom environments
      }
    }
  }

  return (
    <div className="bg-surface-bg text-on-surface rounded-md overflow-hidden border border-border-default flex flex-col max-h-[92vh]">
      {/* CONTEXTUAL TOPBAR (SCR-04) */}
      <header className="w-full shrink-0 bg-surface-bg border-b border-border-default px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-md">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded-[8px] bg-surface border border-border-default text-on-surface font-label text-caption hover:bg-secondary-surface transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeftIcon
              className="w-4 h-4 text-primary shrink-0"
              aria-hidden="true"
            />
            <span>Quay lại đơn {order.orderCode}</span>
          </button>
          <span className="font-caption text-caption text-secondary-text hidden sm:inline">
            SCR-04 · Thanh toán đơn hàng
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          {/* Active Cashier Badge */}
          <div className="inline-flex items-center gap-2 px-gutter-sm py-1 rounded-full bg-surface border border-border-default">
            <span className="w-6 h-6 rounded-full bg-primary text-on-primary font-label text-label-sm flex items-center justify-center shrink-0">
              {getInitials(user?.fullName)}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-label text-caption text-on-surface whitespace-nowrap">
                {isSessionLocked ? 'Quầy đang khóa' : cashierName}
              </span>
              <span className="font-caption text-label-sm text-secondary-text hidden xl:inline">
                {cashierEmail}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-primary-95 text-primary font-label text-label-sm whitespace-nowrap">
                {primaryRoleName}
              </span>
            </div>
          </div>

          {/* Active Shift & Session Status */}
          <span className="inline-flex items-center gap-1.5 px-gutter-sm py-1 rounded-full bg-secondary-surface border border-border-default font-caption text-label-sm text-on-surface whitespace-nowrap">
            <span
              className={[
                'w-2 h-2 rounded-full shrink-0',
                isSessionLocked ? 'bg-warning' : 'bg-success',
              ].join(' ')}
              aria-hidden="true"
            />
            <span>
              {isSessionLocked ? 'Đã khóa phiên · Cần xác thực' : shiftLabel}
            </span>
          </span>

          {/* Configurable Auto-Lock */}
          <label className="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] bg-surface border border-border-default text-label-sm text-secondary-text">
            <ShieldCheckIcon
              className="w-3.5 h-3.5 text-primary shrink-0"
              aria-hidden="true"
            />
            <span className="sr-only">Thời gian tự động khóa</span>
            <select
              aria-label="Thời gian tự động khóa"
              value={String(autoLockMinutes)}
              onChange={(event) => {
                const nextMins = Number.parseInt(event.target.value, 10) || 5;
                setAutoLockMinutes(nextMins);
                setInlineToast(
                  `Đã đặt tự động khóa quầy sau ${nextMins} phút không thao tác.`
                );
              }}
              className="bg-transparent border-0 p-0 pr-1 font-caption text-label-sm text-on-surface outline-none cursor-pointer"
            >
              <option value="2">Auto-lock: 2p</option>
              <option value="5">Auto-lock: 5p</option>
              <option value="10">Auto-lock: 10p</option>
            </select>
          </label>

          {/* Lock & Switch Cashier Controls */}
          <button
            type="button"
            onClick={() => lockSession(false)}
            className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-[8px] bg-surface border border-border-default text-on-surface font-label text-label-sm hover:bg-secondary-surface transition-colors duration-state-change whitespace-nowrap cursor-pointer"
          >
            <LockIcon
              className="w-3.5 h-3.5 text-primary shrink-0"
              aria-hidden="true"
            />
            <span>Khóa quầy</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setAuthModalState({
                open: true,
                mode: 'switch',
                subtitle: 'Đăng nhập tài khoản thu ngân khác cho ca hiện tại',
              })
            }
            className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-[8px] bg-primary text-on-primary font-label text-label-sm hover:bg-sidebar-active transition-colors duration-state-change whitespace-nowrap cursor-pointer"
          >
            <UserCheckIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Đổi thu ngân</span>
          </button>
        </div>
      </header>

      {/* MAIN 3-SECTION BENTO GRID + AUDIT LOG */}
      <div className="flex-1 overflow-y-auto pos-scroll p-gutter-lg">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* 1. ORDER SUMMARY (4 cols) */}
          <section
            aria-label="Order Summary"
            className="lg:col-span-4 bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-start justify-between gap-gutter-sm pb-gutter-sm border-b border-border-default">
              <div>
                <h2 className="m-0 font-section text-section-heading text-on-surface">
                  Order Summary
                </h2>
                <p className="m-0 font-caption text-caption text-secondary-text tabular-nums">
                  {order.orderCode} · {formatDateTimeVN(order.createdAt)}
                </p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-primary-95 text-primary font-label text-label-sm whitespace-nowrap">
                {orderMetaLabel}
              </span>
            </div>

            {/* Itemized Products */}
            <div className="flex flex-col divide-y divide-border-default max-h-[340px] overflow-y-auto pos-scroll pr-1">
              {order.items.map((item) => {
                const imgUrl = productImageById.get(item.productId) ?? null;
                const optionParts: string[] = [`Size ${item.sizeCode}`];
                if (item.sugarLevel) {
                  optionParts.push(`${item.sugarLevel} đường`);
                }
                if (item.iceLevel) {
                  optionParts.push(item.iceLevel);
                }
                if (item.toppings.length > 0) {
                  optionParts.push(
                    item.toppings
                      .map((tp) =>
                        tp.quantity && tp.quantity > 1
                          ? `${tp.name} x${tp.quantity}`
                          : tp.name
                      )
                      .join(', ')
                  );
                }

                return (
                  <div
                    key={item.id}
                    className="py-gutter-sm first:pt-0 flex items-start justify-between gap-gutter-sm"
                  >
                    <div className="flex items-start gap-gutter-sm min-w-0">
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={item.productName}
                          className="w-10 h-10 rounded-[8px] object-cover border border-border-default shrink-0 bg-secondary-surface"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-[8px] border border-border-default bg-secondary-surface flex items-center justify-center font-label text-label-sm text-secondary-text shrink-0">
                          {item.productCode}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="m-0 font-product text-caption font-semibold text-on-surface">
                          {item.quantity}x {item.productName}
                        </p>
                        <p className="m-0 font-caption text-label-sm text-secondary-text">
                          {optionParts.join(' · ')}
                        </p>
                        {item.note && (
                          <p className="m-0 mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary-95 text-primary font-caption text-label-sm">
                            <StickyNoteIcon
                              className="w-3 h-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{item.note}</span>
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="font-label text-caption text-on-surface tabular-nums shrink-0">
                      {formatVND(item.lineTotal)}
                    </span>
                  </div>
                );
              })}
            </div>

            {order.note && (
              <div className="px-gutter-sm py-1.5 rounded-[8px] bg-secondary-surface border border-border-default font-caption text-label-sm text-secondary-text">
                Ghi chú đơn: <span className="text-on-surface">{order.note}</span>
              </div>
            )}

            {/* Totals (UC-06 authoritative values from Backend) */}
            <div className="pt-gutter-sm border-t border-border-default flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-body-md">
                <span className="font-body text-body-md text-secondary-text">
                  Subtotal ({totalItemCount} món)
                </span>
                <span className="font-body text-body-md text-on-surface tabular-nums">
                  {formatVND(order.subtotal)}
                </span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex items-center justify-between text-body-md">
                  <span className="font-body text-body-md text-secondary-text">
                    Giảm giá
                  </span>
                  <span className="font-body text-body-md text-primary tabular-nums">
                    -{formatVND(order.discountAmount)}
                  </span>
                </div>
              )}
              {order.surchargeAmount > 0 && (
                <div className="flex items-center justify-between text-body-md">
                  <span className="font-body text-body-md text-secondary-text">
                    Phí giao hàng
                  </span>
                  <span className="font-body text-body-md text-on-surface tabular-nums">
                    +{formatVND(order.surchargeAmount)}
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between pt-gutter-sm border-t border-border-default">
                <span className="font-section text-section-heading text-on-surface">
                  Final Amount Due
                </span>
                <span className="font-page text-page-heading text-primary tabular-nums">
                  {formatVND(order.totalAmount)}
                </span>
              </div>
            </div>
          </section>

          {/* 2. PAYMENT METHOD SELECTION (4 cols) */}
          <section
            aria-label="Payment Method"
            className="lg:col-span-4 bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div>
              <h2 className="m-0 font-section text-section-heading text-on-surface">
                Payment Method
              </h2>
              <p className="m-0 font-caption text-caption text-secondary-text">
                Chọn tiền mặt (UC-07) hoặc chuyển khoản VietQR (UC-08)
              </p>
            </div>

            {/* Method Switcher */}
            <div
              role="tablist"
              aria-label="Phương thức thanh toán"
              className="grid grid-cols-2 gap-gutter-sm"
            >
              <button
                type="button"
                role="tab"
                aria-selected={method === PaymentMethodEnum.CASH}
                disabled={Boolean(completedResult)}
                onClick={() => {
                  setMethod(PaymentMethodEnum.CASH);
                  setErrorMsg(null);
                }}
                className={[
                  'p-gutter-md rounded-[8px] flex flex-col items-center gap-1 transition-colors duration-state-change cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed',
                  method === PaymentMethodEnum.CASH
                    ? 'border-2 border-primary bg-primary-95 text-on-surface'
                    : 'border border-border-default bg-surface-bg text-on-surface hover:bg-secondary-surface',
                ].join(' ')}
              >
                <BanknoteIcon
                  className="w-5 h-5 text-primary"
                  aria-hidden="true"
                />
                <span className="font-label text-caption">Cash · Tiền mặt</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={method === PaymentMethodEnum.QR_TRANSFER}
                disabled={Boolean(completedResult)}
                onClick={() => {
                  setMethod(PaymentMethodEnum.QR_TRANSFER);
                  setErrorMsg(null);
                }}
                className={[
                  'p-gutter-md rounded-[8px] flex flex-col items-center gap-1 transition-colors duration-state-change cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed',
                  method === PaymentMethodEnum.QR_TRANSFER
                    ? 'border-2 border-primary bg-primary-95 text-on-surface'
                    : 'border border-border-default bg-surface-bg text-on-surface hover:bg-secondary-surface',
                ].join(' ')}
              >
                <QrCodeIcon
                  className="w-5 h-5 text-primary"
                  aria-hidden="true"
                />
                <span className="font-label text-caption">
                  QR Bank Transfer · Chuyển khoản QR
                </span>
              </button>
            </div>

            {/* A. Cash Payment Panel (UC-07) */}
            {method === PaymentMethodEnum.CASH && (
              <div className="flex flex-col gap-gutter-md">
                <div className="p-gutter-md rounded-[8px] bg-secondary-surface border border-border-default flex items-center justify-between">
                  <span className="font-label text-caption text-secondary-text">
                    Total Due
                  </span>
                  <span className="font-section text-section-heading text-on-surface tabular-nums">
                    {formatVND(order.totalAmount)}
                  </span>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-caption text-on-surface">
                    Tiền khách đưa (VND)
                  </span>
                  <input
                    id="cash-received"
                    type="number"
                    step={1000}
                    min={0}
                    disabled={Boolean(completedResult)}
                    value={cashReceived}
                    onChange={(event) => {
                      setCashReceived(event.target.value);
                      setErrorMsg(null);
                    }}
                    className="w-full rounded-[8px] bg-surface-bg border border-border-default px-3 py-2 font-section text-section-heading text-on-surface tabular-nums outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60"
                  />
                </label>

                {/* Quick Cash Buttons */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-xs">
                  {quickCashAmounts.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      disabled={Boolean(completedResult)}
                      onClick={() => {
                        setCashReceived(String(amount));
                        setErrorMsg(null);
                      }}
                      className={[
                        'py-1.5 px-1.5 rounded-[8px] font-label text-label-sm tabular-nums transition-colors duration-state-change cursor-pointer disabled:opacity-50',
                        receivedNum === amount
                          ? 'bg-primary text-on-primary'
                          : 'bg-soft-beige text-on-surface hover:bg-primary-90',
                      ].join(' ')}
                    >
                      {formatVND(amount)}
                    </button>
                  ))}
                </div>

                {/* Change / Shortage Balance Box */}
                {cashShortage > 0 ? (
                  <div
                    role="alert"
                    className="p-gutter-md rounded-[8px] bg-primary-95 border border-danger/40 flex items-center justify-between gap-2"
                  >
                    <span className="inline-flex items-center gap-1.5 font-label text-caption text-danger">
                      <AlertCircleIcon
                        className="w-4 h-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Khách đưa thiếu</span>
                    </span>
                    <span className="font-section text-section-heading text-danger tabular-nums">
                      {formatVND(cashShortage)}
                    </span>
                  </div>
                ) : (
                  <div className="p-gutter-md rounded-[8px] bg-secondary-surface/60 border border-border-default flex items-center justify-between">
                    <span className="font-label text-body-md text-secondary-text">
                      Change to Return
                    </span>
                    <span className="font-section text-section-heading text-success tabular-nums">
                      {formatVND(changeAmount)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* B. QR Bank Transfer Panel (UC-08) */}
            {method === PaymentMethodEnum.QR_TRANSFER && (
              <div className="flex flex-col gap-gutter-md">
                {isLoadingQr ? (
                  <div className="flex flex-col items-center justify-center py-8 gap-2 rounded-[8px] bg-surface-bg border border-border-default">
                    <Spin />
                    <span className="font-caption text-caption text-secondary-text">
                      Đang khởi tạo mã VietQR thanh toán…
                    </span>
                  </div>
                ) : qrInitError && !qrData ? (
                  <div className="p-gutter-md rounded-[8px] bg-primary-95 border border-danger/40 flex flex-col items-center gap-gutter-sm text-center">
                    <span className="font-caption text-caption text-danger">
                      {qrInitError}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQrReloadTick((prev) => prev + 1)}
                      className="px-gutter-md py-1.5 rounded-[8px] bg-primary text-on-primary font-label text-caption hover:bg-sidebar-active cursor-pointer"
                    >
                      Thử tạo lại mã QR
                    </button>
                  </div>
                ) : qrData ? (
                  <>
                    <div className="p-gutter-md rounded-[8px] bg-surface-bg border border-border-default flex flex-col items-center gap-gutter-sm text-center">
                      <div className="p-gutter-sm rounded-[8px] bg-surface border border-border-default">
                        {qrData.payment.qrPayload && !qrImgFailed ? (
                          <img
                            src={qrData.payment.qrPayload}
                            alt={`Mã VietQR thanh toán đơn ${order.orderCode}`}
                            onError={() => setQrImgFailed(true)}
                            className="w-36 h-36 object-contain"
                          />
                        ) : (
                          <svg
                            viewBox="0 0 120 120"
                            className="w-36 h-36 text-on-surface"
                            aria-label={`Mã VietQR thanh toán đơn ${order.orderCode}`}
                          >
                            <rect x="8" y="8" width="28" height="28" rx="3" fill="none" stroke="currentColor" strokeWidth="5" />
                            <rect x="16" y="16" width="12" height="12" fill="currentColor" />
                            <rect x="84" y="8" width="28" height="28" rx="3" fill="none" stroke="currentColor" strokeWidth="5" />
                            <rect x="92" y="16" width="12" height="12" fill="currentColor" />
                            <rect x="8" y="84" width="28" height="28" rx="3" fill="none" stroke="currentColor" strokeWidth="5" />
                            <rect x="16" y="92" width="12" height="12" fill="currentColor" />
                            <rect x="46" y="12" width="8" height="8" fill="currentColor" />
                            <rect x="62" y="12" width="10" height="8" fill="currentColor" />
                            <rect x="46" y="28" width="14" height="8" fill="currentColor" />
                            <rect x="12" y="48" width="12" height="8" fill="currentColor" />
                            <rect x="32" y="48" width="18" height="10" fill="currentColor" />
                            <rect x="58" y="46" width="12" height="12" fill="currentColor" />
                            <rect x="80" y="48" width="14" height="8" fill="currentColor" />
                            <rect x="102" y="48" width="8" height="16" fill="currentColor" />
                            <rect x="48" y="68" width="16" height="8" fill="currentColor" />
                            <rect x="72" y="66" width="10" height="14" fill="currentColor" />
                            <rect x="90" y="72" width="18" height="8" fill="currentColor" />
                            <rect x="48" y="86" width="10" height="22" fill="currentColor" />
                            <rect x="68" y="88" width="14" height="10" fill="currentColor" />
                            <rect x="90" y="90" width="18" height="18" fill="currentColor" />
                          </svg>
                        )}
                      </div>
                      <div className="text-caption text-secondary-text flex flex-col gap-0.5">
                        <span className="font-label text-on-surface">
                          {qrData.bankName} · {qrData.accountName}
                        </span>
                        <span className="tabular-nums">
                          STK: {qrData.accountNo} · Nội dung:{' '}
                          <strong className="text-primary">
                            {qrData.payment.referenceCode}
                          </strong>
                        </span>
                        <span className="font-label text-primary tabular-nums">
                          Số tiền: {formatVND(qrData.payment.amountDue)}
                        </span>
                      </div>
                    </div>

                    {/* Live QR Verification Status Pill */}
                    <div className="px-gutter-md py-gutter-sm rounded-[8px] bg-secondary-surface border border-border-default flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 font-label text-caption text-on-surface">
                        <span
                          className={[
                            'w-2.5 h-2.5 rounded-full shrink-0',
                            completedResult
                              ? 'bg-success'
                              : isQrReconciled
                                ? 'bg-primary'
                                : 'bg-warning',
                          ].join(' ')}
                          aria-hidden="true"
                        />
                        <span>
                          {completedResult
                            ? 'Payment Successful (PAID)'
                            : isQrReconciled
                              ? 'Sẵn sàng đối chiếu · Đơn đang UNPAID'
                              : 'Waiting for Payment (UNPAID)'}
                        </span>
                      </span>
                      <span className="font-caption text-label-sm text-secondary-text">
                        UC-08
                      </span>
                    </div>

                    {/* UC-08 Bank Reconciliation Inputs */}
                    <div className="flex flex-col gap-gutter-sm">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-caption text-secondary-text">
                          Mã tham chiếu đối chiếu
                        </span>
                        <input
                          id="qr-reference-code"
                          type="text"
                          disabled={Boolean(completedResult)}
                          value={qrReferenceInput}
                          onChange={(event) => {
                            setQrReferenceInput(event.target.value);
                            setErrorMsg(null);
                          }}
                          className="w-full px-3 py-2 rounded-[8px] bg-surface-bg border border-border-default text-caption font-label text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60"
                        />
                      </label>

                      <div className="grid grid-cols-2 gap-gutter-sm">
                        <label className="flex flex-col gap-1">
                          <span className="font-label text-caption text-secondary-text">
                            Số tiền thực nhận
                          </span>
                          <input
                            id="qr-paid-amount"
                            type="number"
                            min={0}
                            step={1000}
                            disabled={Boolean(completedResult)}
                            value={qrPaidAmountInput}
                            onChange={(event) => {
                              setQrPaidAmountInput(event.target.value);
                              setErrorMsg(null);
                            }}
                            className="w-full px-3 py-2 rounded-[8px] bg-surface-bg border border-border-default text-caption font-label text-on-surface tabular-nums outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="font-label text-caption text-secondary-text">
                            Mã GD ngân hàng (tùy chọn)
                          </span>
                          <input
                            id="qr-bank-tx-id"
                            type="text"
                            disabled={Boolean(completedResult)}
                            value={bankTxIdInput}
                            onChange={(event) =>
                              setBankTxIdInput(event.target.value)
                            }
                            placeholder="VD: FT261210..."
                            className="w-full px-3 py-2 rounded-[8px] bg-surface-bg border border-border-default text-caption text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60"
                          />
                        </label>
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            )}
          </section>

          {/* 3. PAYMENT CONFIRMATION / SUCCESS PANEL (4 cols) */}
          <section
            aria-label="Payment Confirmation"
            className="lg:col-span-4 bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-gutter-md"
          >
            {!completedResult ? (
              /* Confirmation State */
              <div className="flex flex-col gap-gutter-md">
                <div className="pb-gutter-sm border-b border-border-default flex items-center justify-between gap-2">
                  <h2 className="m-0 font-section text-section-heading text-on-surface">
                    Payment Confirmation
                  </h2>
                  <span
                    className={[
                      'px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap',
                      confirmBadgeClasses,
                    ].join(' ')}
                  >
                    {confirmBadgeLabel}
                  </span>
                </div>

                <div className="flex flex-col gap-gutter-sm text-caption">
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">Order ID</span>
                    <span className="font-label text-on-surface tabular-nums">
                      {order.orderCode}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">Payment Method</span>
                    <span className="font-label text-on-surface">
                      {formatPaymentMethodLabel(method)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">Total Amount</span>
                    <span className="font-label text-on-surface tabular-nums">
                      {formatVND(order.totalAmount)}
                    </span>
                  </div>
                  {method === PaymentMethodEnum.CASH ? (
                    <>
                      <div className="flex justify-between gap-2">
                        <span className="text-secondary-text">
                          Received Amount
                        </span>
                        <span className="font-label text-on-surface tabular-nums">
                          {formatVND(receivedNum)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-secondary-text">
                          Change Amount
                        </span>
                        <span className="font-label text-primary tabular-nums">
                          {formatVND(changeAmount)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between gap-2">
                        <span className="text-secondary-text">
                          Transaction Ref
                        </span>
                        <span className="font-label text-on-surface tabular-nums">
                          {qrReferenceInput.trim() || '—'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-secondary-text">
                          Received Amount
                        </span>
                        <span className="font-label text-on-surface tabular-nums">
                          {formatVND(qrPaidNum)}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">Timestamp</span>
                    <span className="font-body text-on-surface tabular-nums">
                      {formatDateTimeVN(order.updatedAt)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">Payment Status</span>
                    <span className="font-label text-on-surface">
                      {confirmStatusText}
                    </span>
                  </div>
                </div>

                {/* Cashier Identification & RBAC Verification Block */}
                <div className="p-gutter-sm rounded-[8px] bg-secondary-surface border border-border-default flex flex-col gap-1.5 text-caption">
                  <div className="flex items-center justify-between pb-1 border-b border-border-default">
                    <span className="font-label text-label-sm text-on-surface inline-flex items-center gap-1.5">
                      <BadgeCheckIcon
                        className="w-3.5 h-3.5 text-primary shrink-0"
                        aria-hidden="true"
                      />
                      <span>Cashier Verification</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-surface border border-border-default font-label text-label-sm text-on-surface">
                      {isSessionLocked
                        ? 'Locked'
                        : canProcessPayment
                          ? 'Authorized'
                          : 'Restricted'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">Processed By</span>
                    <span className="font-label text-on-surface">
                      {cashierName}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">Account / Role</span>
                    <span className="font-label text-on-surface truncate max-w-[190px]">
                      {primaryRoleName} · {cashierEmail}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">Active Shift</span>
                    <span className="font-body text-on-surface">
                      {shiftLabel}
                    </span>
                  </div>
                </div>

                {/* RBAC / Lock Warning Box */}
                {(isSessionLocked || !canProcessPayment) && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 p-gutter-sm rounded-[8px] bg-primary-95 border border-border-default text-on-surface text-caption"
                  >
                    <ShieldAlertIcon
                      className="w-4 h-4 text-primary shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>
                      {isSessionLocked
                        ? 'Phiên làm việc đã bị khóa. Vui lòng xác thực thu ngân để tiếp tục thanh toán.'
                        : 'Tài khoản hiện tại không có quyền xác nhận thanh toán (PROCESS_PAYMENT). Vui lòng đổi sang Cashier hoặc Admin.'}
                    </span>
                  </div>
                )}

                {errorMsg && <Alert type="error" showIcon title={errorMsg} />}

                <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-border-default">
                  <button
                    type="button"
                    disabled={isSubmitting || !canConfirm}
                    onClick={() => void handleConfirmPayment()}
                    className="w-full py-3 px-gutter-md rounded-[8px] bg-primary text-on-primary font-label text-label-lg hover:bg-sidebar-active disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-state-change cursor-pointer"
                  >
                    {isSubmitting
                      ? method === PaymentMethodEnum.CASH
                        ? 'Đang xử lý...'
                        : 'Đang đối chiếu...'
                      : method === PaymentMethodEnum.CASH
                        ? 'Confirm Payment'
                        : 'Xác nhận đã nhận tiền'}
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={onClose}
                    className="w-full py-2.5 px-gutter-md rounded-[8px] bg-surface border border-border-default text-on-surface font-label text-label-lg hover:bg-secondary-surface transition-colors duration-state-change cursor-pointer"
                  >
                    Cancel Payment
                  </button>
                </div>
              </div>
            ) : (
              /* Success State (UC-07 / UC-08 receipt & bar ticket confirmation) */
              <div className="flex flex-col gap-gutter-md">
                <div className="p-gutter-md rounded-[8px] bg-secondary-surface border border-border-default flex items-center gap-gutter-md">
                  <div className="w-10 h-10 rounded-full bg-success text-on-primary flex items-center justify-center shrink-0">
                    <CheckIcon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="m-0 font-section text-section-heading text-on-surface">
                      Payment Successful
                    </h2>
                    <p className="m-0 font-caption text-caption text-secondary-text">
                      Đơn hàng {completedResult.order.orderCode} đã được đánh
                      dấu PAID
                    </p>
                  </div>
                </div>

                {completedResult.printWarning && (
                  <Alert
                    type="warning"
                    showIcon
                    title="Thanh toán thành công nhưng máy in gặp lỗi"
                    description={completedResult.printWarning}
                  />
                )}

                <div className="flex flex-col gap-gutter-sm text-caption">
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">Order ID</span>
                    <span className="font-label text-on-surface tabular-nums">
                      {completedResult.order.orderCode}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">Payment Method</span>
                    <span className="font-label text-on-surface">
                      {formatPaymentMethodLabel(completedResult.payment.method)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">
                      Total Paid Amount
                    </span>
                    <span className="font-section text-section-heading text-primary tabular-nums">
                      {formatVND(completedResult.payment.amountDue)}
                    </span>
                  </div>
                  {completedResult.payment.method ===
                    PaymentMethodEnum.CASH && (
                    <div className="flex justify-between gap-2">
                      <span className="text-secondary-text">Tiền thối lại</span>
                      <span className="font-label text-success tabular-nums">
                        {formatVND(completedResult.payment.changeAmount)}
                      </span>
                    </div>
                  )}
                  {completedResult.payment.referenceCode && (
                    <div className="flex justify-between gap-2">
                      <span className="text-secondary-text">
                        Transaction Ref
                      </span>
                      <span className="font-label text-on-surface tabular-nums">
                        {completedResult.payment.referenceCode}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">Processed By</span>
                    <span className="font-label text-on-surface">
                      {cashierName}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">Active Shift</span>
                    <span className="font-body text-on-surface">
                      {shiftLabel}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">Payment Time</span>
                    <span className="font-body text-on-surface tabular-nums">
                      {formatDateTimeVN(
                        completedResult.payment.confirmedAt ??
                          completedResult.order.paidAt ??
                          new Date()
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 pt-2 border-t border-border-default">
                    <span className="text-secondary-text">
                      Phiếu pha chế Bar
                    </span>
                    <span className="font-label text-on-surface tabular-nums">
                      {completedResult.barTicket.ticketCode}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-secondary-text">
                      Xuất kho &amp; Hàng đợi in
                    </span>
                    <span className="font-caption text-secondary-text">
                      {completedResult.inventoryDeductedCount} dòng xuất kho ·{' '}
                      {completedResult.printJobs.length} lệnh in
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-border-default">
                  <button
                    type="button"
                    onClick={handlePrintReceipt}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-gutter-sm rounded-[8px] bg-primary text-on-primary font-label text-caption hover:bg-sidebar-active cursor-pointer"
                  >
                    <PrinterIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Print Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="py-2 px-gutter-sm rounded-[8px] bg-secondary-surface border border-border-default text-on-surface font-label text-caption hover:bg-soft-beige cursor-pointer"
                  >
                    Create New Order
                  </button>
                  {onReturnDashboard && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onReturnDashboard();
                      }}
                      className="col-span-2 py-2 px-gutter-sm rounded-[8px] bg-surface border border-border-default text-on-surface font-label text-caption hover:bg-secondary-surface cursor-pointer"
                    >
                      Return to Dashboard
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Inline Status Feedback */}
            {inlineToast && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-[8px] bg-secondary-surface border border-border-default text-on-surface"
              >
                <InfoIcon
                  className="w-4 h-4 text-primary shrink-0"
                  aria-hidden="true"
                />
                <span className="font-caption text-caption text-on-surface">
                  {inlineToast}
                </span>
              </div>
            )}
          </section>

          {/* 4. TRANSACTION & CASHIER AUDIT LOG (12 cols — Live from Backend) */}
          <section
            aria-label="Transaction & Cashier Audit Log"
            className="lg:col-span-12 bg-surface border border-border-default rounded-md p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-border-default">
              <div>
                <h2 className="m-0 font-section text-section-heading text-on-surface">
                  Transaction &amp; Cashier Audit Log
                </h2>
                <p className="m-0 font-caption text-caption text-secondary-text">
                  Danh sách giao dịch đã thanh toán gần nhất được ghi nhận thực
                  tế từ hệ thống Backend
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-secondary-surface border border-border-default font-label text-label-sm text-on-surface tabular-nums">
                {paidOrders.length} giao dịch
              </span>
            </div>

            {isLoadingAuditLog ? (
              <div className="flex items-center justify-center py-6 gap-2 text-caption text-secondary-text">
                <Spin size="small" />
                <span>Đang tải nhật ký giao dịch…</span>
              </div>
            ) : paidOrders.length === 0 ? (
              <div className="py-6 text-center font-caption text-caption text-secondary-text">
                Chưa có giao dịch đã thanh toán nào được ghi nhận.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border-default text-secondary-text font-label text-label-sm">
                      <th className="py-2 pr-gutter-md">Transaction ID</th>
                      <th className="py-2 pr-gutter-md">Order ID</th>
                      <th className="py-2 pr-gutter-md">Method</th>
                      <th className="py-2 pr-gutter-md">Amount</th>
                      <th className="py-2 pr-gutter-md">Cashier</th>
                      <th className="py-2 pr-gutter-md">Timestamp</th>
                      <th className="py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-default font-body text-caption text-on-surface">
                    {paidOrders.map((paidOrder) => {
                      const payment =
                        paidOrder.payments?.find(
                          (p) => p.status === PaymentStatusEnum.CONFIRMED
                        ) ?? paidOrder.payments?.[0];
                      const txnId =
                        payment?.bankTransactionId ||
                        payment?.referenceCode ||
                        (payment ? `PAY-${payment.id}` : `ORD-${paidOrder.id}`);
                      const cashierDisplay =
                        user && paidOrder.cashierId === user.id
                          ? user.fullName
                          : paidOrder.cashierId.slice(0, 8);

                      return (
                        <tr key={paidOrder.id}>
                          <td className="py-2.5 pr-gutter-md font-label tabular-nums">
                            {txnId}
                          </td>
                          <td className="py-2.5 pr-gutter-md tabular-nums">
                            {paidOrder.orderCode}
                          </td>
                          <td className="py-2.5 pr-gutter-md">
                            {formatPaymentMethodLabel(payment?.method)}
                          </td>
                          <td className="py-2.5 pr-gutter-md font-label tabular-nums">
                            {formatVND(paidOrder.totalAmount)}
                          </td>
                          <td className="py-2.5 pr-gutter-md">
                            {cashierDisplay}
                          </td>
                          <td className="py-2.5 pr-gutter-md tabular-nums text-secondary-text">
                            {formatDateTimeVN(
                              payment?.confirmedAt ??
                                paidOrder.paidAt ??
                                paidOrder.updatedAt
                            )}
                          </td>
                          <td className="py-2.5 text-right">
                            <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface">
                              <span
                                className="w-2 h-2 rounded-full bg-success"
                                aria-hidden="true"
                              />
                              Paid
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Cashier Re-Auth / Switch Account Modal */}
      <CashierAuthModal
        open={authModalState.open}
        mode={authModalState.mode}
        subtitle={authModalState.subtitle}
        currentEmail={user?.email}
        onClose={() => setAuthModalState((prev) => ({ ...prev, open: false }))}
        onAuthenticated={handleCashierAuthenticated}
      />
    </div>
  );
}

/**
 * SCR-04 Payment modal implementing the 3-column Warm Café Bento workspace,
 * live Cashier RBAC/lock controls, Transaction Audit Log, and UC-07 / UC-08
 * payment execution against NestJS Backend APIs.
 */
export function CheckoutModal({
  open,
  order,
  currentShift,
  products,
  onClose,
  onPaymentCompleted,
  onReturnDashboard,
}: CheckoutModalProps) {
  return (
    <Modal
      open={open && Boolean(order)}
      onCancel={onClose}
      footer={null}
      closable={false}
      width={1220}
      style={{ maxWidth: '96vw', top: 20 }}
      destroyOnHidden
      styles={{ body: { padding: 0 } }}
    >
      {open && order && (
        <CheckoutModalBody
          key={order.id}
          order={order}
          currentShift={currentShift}
          products={products}
          onClose={onClose}
          onPaymentCompleted={onPaymentCompleted}
          onReturnDashboard={onReturnDashboard}
        />
      )}
    </Modal>
  );
}
