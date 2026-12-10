import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  OrderItemStatusEnum,
  OrderStatusEnum,
  OrderTypeEnum,
  type ICreateOrderDto,
  type IOrderDetail,
  type IPaymentCompletionResult,
  type IPosCategory,
  type IPosProduct,
  type IShiftInfo,
} from '@ipos/shared';
import { Alert, Button, Popconfirm, Spin } from 'antd';
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  CakeSliceIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ClockIcon,
  CoffeeIcon,
  CupSodaIcon,
  LayoutGridIcon,
  LeafIcon,
  PlusIcon,
  ScanBarcodeIcon,
  SearchIcon,
  SearchXIcon,
  SproutIcon,
  XIcon,
} from '../components/common/LucideIcons';
import { CheckoutModal } from '../components/pos/CheckoutModal';
import {
  CustomizeItemModal,
  type CustomizeItemDraft,
} from '../components/pos/CustomizeItemModal';
import {
  DeliveryInfoModal,
  parseDeliveryNameParts,
  type DeliveryRecipientDraft,
} from '../components/pos/DeliveryInfoModal';
import {
  calcDraftUnitPrice,
  PosCartPanel,
  type PosCartSummary,
  type PosDraftCartItem,
} from '../components/pos/PosCartPanel';
import { SavedOrdersModal } from '../components/pos/SavedOrdersModal';
import { ShiftModal } from '../components/pos/ShiftModal';
import { formatVND } from '../data/pos-catalog';
import { getApiErrorMessage } from '../services/api.service';
import { posApi } from '../services/pos.service';

type CustomizeModalState =
  | {
      mode: 'add';
      product: IPosProduct;
      draft: CustomizeItemDraft;
    }
  | {
      mode: 'edit';
      editUid: string;
      product: IPosProduct;
      draft: CustomizeItemDraft;
    }
  | null;

const SHIFT_TIME_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
});

function renderCategoryIcon(icon: string) {
  const cls = 'w-4 h-4 shrink-0';
  switch (icon) {
    case 'layout-grid':
      return <LayoutGridIcon className={cls} aria-hidden="true" />;
    case 'coffee':
      return <CoffeeIcon className={cls} aria-hidden="true" />;
    case 'leaf':
      return <LeafIcon className={cls} aria-hidden="true" />;
    case 'sprout':
      return <SproutIcon className={cls} aria-hidden="true" />;
    case 'cup-soda':
      return <CupSodaIcon className={cls} aria-hidden="true" />;
    case 'cake-slice':
      return <CakeSliceIcon className={cls} aria-hidden="true" />;
    default:
      return <ChevronDownIcon className={cls} aria-hidden="true" />;
  }
}

function parseInitialOrderType(rawType: string | null): OrderTypeEnum {
  if (rawType === 'takeaway') {
    return OrderTypeEnum.TAKEAWAY;
  }
  if (rawType === 'delivery') {
    return OrderTypeEnum.DELIVERY;
  }
  return OrderTypeEnum.DINE_IN;
}

/**
 * NOVA POS — Staff Order (Tạo đơn hàng) connected live to NestJS Backend:
 * - UC-05: Shift gate (E5), live menu, E1 unavailable, E2 stock warning, E3 no toppings, E4 exit guard.
 * - UC-06: Authoritative server-side total computation on save/checkout.
 * - UC-07 & UC-08: Cash & QR Transfer payment modal with bar ticket & receipt fulfillment.
 */
export function PosOrderPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialOrderType = parseInitialOrderType(searchParams.get('type'));
  const initialTableParam = searchParams.get('table');
  const initialCustomerName = searchParams.get('customerName')?.trim() ?? '';
  const initialPhone = searchParams.get('phone')?.trim() ?? '';
  const initialDeliveryName = [initialCustomerName, initialPhone]
    .filter(Boolean)
    .join(' · ');
  const initialDeliveryAddress = searchParams.get('address')?.trim() ?? '';
  const rawDeliveryFeeParam = searchParams.get('deliveryFee');
  const parsedInitialDeliveryFee = rawDeliveryFeeParam
    ? Math.max(0, Number.parseInt(rawDeliveryFeeParam, 10) || 0)
    : 0;
  const initialDeliveryNote = searchParams.get('deliveryNote')?.trim() ?? '';
  const resumeOrderIdParam = searchParams.get('orderId');
  const parsedResumeOrderId = resumeOrderIdParam
    ? Number.parseInt(resumeOrderIdParam, 10)
    : null;
  const restoredOrderIdRef = useRef<number | null>(null);

  // Live Backend state
  const [categories, setCategories] = useState<IPosCategory[]>([]);
  const [products, setProducts] = useState<IPosProduct[]>([]);
  const [currentShift, setCurrentShift] = useState<IShiftInfo | null>(null);
  const [unpaidOrders, setUnpaidOrders] = useState<IOrderDetail[]>([]);

  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoadingOrders, setIsLoadingOrders] = useState<boolean>(false);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState<boolean>(false);
  const [reloadTick, setReloadTick] = useState<number>(0);

  // Catalog filter state
  const [activeCategoryId, setActiveCategoryId] = useState<number | 'ALL'>(
    'ALL'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Current order draft state
  const [activeOrderId, setActiveOrderId] = useState<number | null>(null);
  const [activeOrderCode, setActiveOrderCode] = useState<string | null>(null);
  const [orderType, setOrderType] = useState<OrderTypeEnum>(initialOrderType);
  const [table, setTable] = useState<string>(initialTableParam || 'Bàn 05');
  const [deliveryName, setDeliveryName] = useState<string>(initialDeliveryName);
  const [deliveryAddress, setDeliveryAddress] = useState<string>(
    initialDeliveryAddress
  );
  const [deliveryFee, setDeliveryFee] = useState<number>(
    parsedInitialDeliveryFee
  );
  const [orderNote, setOrderNote] = useState<string>(initialDeliveryNote);
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [cart, setCart] = useState<PosDraftCartItem[]>([]);

  // Modals
  const [customizeState, setCustomizeState] =
    useState<CustomizeModalState>(null);
  const [checkoutOrder, setCheckoutOrder] = useState<IOrderDetail | null>(null);
  const [savedOrdersOpen, setSavedOrdersOpen] = useState<boolean>(false);
  const [shiftModalMode, setShiftModalMode] = useState<'open' | 'close' | null>(
    null
  );
  const [deliveryModalState, setDeliveryModalState] = useState<{
    open: boolean;
    requireForCheckout: boolean;
  }>({ open: false, requireForCheckout: false });

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((message: string): void => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setToastMessage(null);
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Load menu, active shift, and UNPAID held orders on mount / reload
  useEffect(() => {
    let ignore = false;

    async function loadWorkspace(): Promise<void> {
      setIsInitialLoading(true);
      setLoadError(null);
      try {
        const [menuRes, shiftRes, ordersRes] = await Promise.all([
          posApi.getMenu(),
          posApi.getCurrentShift(),
          posApi.listOrders({ status: OrderStatusEnum.UNPAID, page: 1, limit: 50 }),
        ]);

        if (ignore) {
          return;
        }
        setCategories(menuRes.categories);
        setProducts(menuRes.products);
        setCurrentShift(shiftRes);
        setUnpaidOrders(ordersRes.items);
      } catch (error) {
        if (!ignore) {
          setLoadError(
            getApiErrorMessage(
              error,
              'Không thể tải dữ liệu bán hàng POS từ máy chủ'
            )
          );
        }
      } finally {
        if (!ignore) {
          setIsInitialLoading(false);
        }
      }
    }

    void loadWorkspace();

    return () => {
      ignore = true;
    };
  }, [reloadTick]);

  // E4: Warn before closing/reloading browser tab if unsaved cart has items
  useEffect(() => {
    if (cart.length === 0) {
      return;
    }

    function handleBeforeUnload(event: BeforeUnloadEvent): void {
      event.preventDefault();
      event.returnValue = '';
    }

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [cart.length]);

  const refreshUnpaidOrders = useCallback(async (): Promise<void> => {
    setIsLoadingOrders(true);
    try {
      const res = await posApi.listOrders({
        status: OrderStatusEnum.UNPAID,
        page: 1,
        limit: 50,
      });
      setUnpaidOrders(res.items);
    } catch {
      // Keep previous list if refresh fails transiently
    } finally {
      setIsLoadingOrders(false);
    }
  }, []);

  const totals = useMemo<PosCartSummary>(() => {
    const subtotal = cart.reduce(
      (sum, item) => sum + calcDraftUnitPrice(item) * item.quantity,
      0
    );
    const discount =
      discountPercent > 0 ? Math.round((subtotal * discountPercent) / 100) : 0;
    const surcharge =
      orderType === OrderTypeEnum.DELIVERY && cart.length > 0
        ? Math.max(0, deliveryFee)
        : 0;
    const total = Math.max(0, subtotal - discount + surcharge);
    const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    return { subtotal, discount, surcharge, total, itemCount };
  }, [cart, deliveryFee, discountPercent, orderType]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((product) => {
      const matchCat =
        activeCategoryId === 'ALL' || product.categoryId === activeCategoryId;
      const matchQuery =
        !q ||
        product.name.toLowerCase().includes(q) ||
        product.code.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [products, activeCategoryId, searchQuery]);

  const inCartQtyByProductId = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of cart) {
      map.set(item.productId, (map.get(item.productId) ?? 0) + item.quantity);
    }
    return map;
  }, [cart]);

  function resetCurrentDraft(): void {
    setActiveOrderId(null);
    setActiveOrderCode(null);
    setCart([]);
    setDiscountPercent(0);
    setOrderNote('');
    setDeliveryName('');
    setDeliveryAddress('');
    setDeliveryFee(0);
  }

  function buildOrderPayload(override?: {
    deliveryName?: string;
    deliveryAddress?: string;
    deliveryFee?: number;
    orderNote?: string;
  }): ICreateOrderDto {
    const resolvedDeliveryName = override?.deliveryName ?? deliveryName;
    const resolvedDeliveryAddress =
      override?.deliveryAddress ?? deliveryAddress;
    const resolvedDeliveryFee = override?.deliveryFee ?? deliveryFee;
    const resolvedOrderNote = override?.orderNote ?? orderNote;

    return {
      orderType,
      tableLabel: orderType === OrderTypeEnum.DINE_IN ? table : null,
      deliveryName:
        orderType === OrderTypeEnum.DELIVERY
          ? resolvedDeliveryName.trim() || null
          : null,
      deliveryAddress:
        orderType === OrderTypeEnum.DELIVERY
          ? resolvedDeliveryAddress.trim() || null
          : null,
      deliveryFee:
        orderType === OrderTypeEnum.DELIVERY
          ? Math.max(0, Math.round(resolvedDeliveryFee))
          : undefined,
      note: resolvedOrderNote.trim() || null,
      discountPercent: discountPercent > 0 ? discountPercent : undefined,
      items: cart.map((item) => ({
        productId: item.productId,
        sizeCode: item.sizeCode,
        sugarLevel: item.sugarLevel,
        iceLevel: item.iceLevel,
        toppingIds: item.toppings.flatMap((t) =>
          Array.from({ length: t.quantity ?? 1 }, () => t.id)
        ),
        quantity: item.quantity,
        note: item.note.trim() || null,
      })),
    };
  }

  const persistCurrentOrder = useCallback(
    async (override?: {
      deliveryName?: string;
      deliveryAddress?: string;
      deliveryFee?: number;
      orderNote?: string;
    }): Promise<IOrderDetail | null> => {
      if (!currentShift) {
        showToast('Chưa có ca làm việc đang mở. Vui lòng mở ca trước.');
        setShiftModalMode('open');
        return null;
      }
      if (cart.length === 0) {
        showToast('Vui lòng thêm món trước khi thực hiện');
        return null;
      }

      setIsSubmittingOrder(true);
      try {
        const payload = buildOrderPayload(override);
        const saved = activeOrderId
          ? await posApi.updateOrder(activeOrderId, payload)
          : await posApi.createOrder(payload);

        setActiveOrderId(saved.id);
        setActiveOrderCode(saved.orderCode);
        if (saved.stockWarnings && saved.stockWarnings.length > 0) {
          showToast(saved.stockWarnings[0]);
        }
        await refreshUnpaidOrders();
        return saved;
      } catch (error) {
        showToast(
          getApiErrorMessage(error, 'Không thể lưu đơn hàng, vui lòng thử lại')
        );
        return null;
      } finally {
        setIsSubmittingOrder(false);
      }
    },
    [
      activeOrderId,
      cart,
      currentShift,
      deliveryAddress,
      deliveryFee,
      deliveryName,
      discountPercent,
      orderNote,
      orderType,
      refreshUnpaidOrders,
      showToast,
      table,
    ]
  );

  const handleCheckout = useCallback(async (): Promise<void> => {
    if (!currentShift) {
      showToast('Chưa có ca làm việc đang mở. Vui lòng mở ca trước.');
      setShiftModalMode('open');
      return;
    }
    if (cart.length === 0) {
      showToast('Vui lòng thêm món trước khi thanh toán');
      return;
    }
    if (
      orderType === OrderTypeEnum.DELIVERY &&
      (!deliveryName.trim() || !deliveryAddress.trim())
    ) {
      showToast(
        'Vui lòng nhập đầy đủ thông tin khách hàng trước khi thanh toán đơn giao hàng.'
      );
      setDeliveryModalState({ open: true, requireForCheckout: true });
      return;
    }

    const saved = await persistCurrentOrder();
    if (saved) {
      setCheckoutOrder(saved);
    }
  }, [
    cart.length,
    currentShift,
    deliveryAddress,
    deliveryName,
    orderType,
    persistCurrentOrder,
    showToast,
  ]);

  async function handleConfirmDeliveryModal(
    draft: DeliveryRecipientDraft
  ): Promise<void> {
    const nextDeliveryName = `${draft.customerName} · ${draft.phone}`;
    const nextDeliveryAddress = draft.address;
    const nextDeliveryFee = Math.max(0, Math.round(draft.deliveryFee));
    const nextOrderNote = draft.deliveryNote || orderNote;
    const shouldProceedCheckout = deliveryModalState.requireForCheckout;

    setDeliveryName(nextDeliveryName);
    setDeliveryAddress(nextDeliveryAddress);
    setDeliveryFee(nextDeliveryFee);
    if (draft.deliveryNote) {
      setOrderNote(draft.deliveryNote);
    }
    setDeliveryModalState({ open: false, requireForCheckout: false });

    if (shouldProceedCheckout) {
      const saved = await persistCurrentOrder({
        deliveryName: nextDeliveryName,
        deliveryAddress: nextDeliveryAddress,
        deliveryFee: nextDeliveryFee,
        orderNote: nextOrderNote,
      });
      if (saved) {
        setCheckoutOrder(saved);
      }
    } else {
      showToast('Đã cập nhật thông tin giao hàng');
    }
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'F9') {
        event.preventDefault();
        void handleCheckout();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleCheckout]);

  function ensureCanAddProduct(product: IPosProduct): boolean {
    if (!currentShift) {
      showToast('Chưa có ca đang mở — vui lòng mở ca để tạo đơn');
      setShiftModalMode('open');
      return false;
    }
    // E1: Discontinued product cannot be added
    if (!product.isAvailable) {
      showToast(`Sản phẩm "${product.name}" đã ngừng bán`);
      return false;
    }
    return true;
  }

  function handleQuickAdd(product: IPosProduct): void {
    if (!ensureCanAddProduct(product)) {
      return;
    }

    const defaultSize =
      product.sizes.find((s) => s.isDefault) ?? product.sizes[0];
    const sizeCode = defaultSize?.code ?? 'M';
    const sizePriceDelta = defaultSize?.priceDelta ?? 0;
    const defaultSugar = product.hasSugarIce ? '70%' : null;
    const defaultIce = product.hasSugarIce ? 'Bình thường' : null;

    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (item) =>
          item.productId === product.id &&
          item.sizeCode === sizeCode &&
          item.sugarLevel === defaultSugar &&
          item.iceLevel === defaultIce &&
          item.toppings.length === 0 &&
          !item.note
      );

      if (existingIdx !== -1) {
        return prev.map((item, idx) =>
          idx === existingIdx ? { ...item, quantity: item.quantity + 1 } : item
        );
      }

      const newItem: PosDraftCartItem = {
        uid: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: product.id,
        productCode: product.code,
        name: product.name,
        imageUrl: product.imageUrl,
        basePrice: product.basePrice,
        sizeCode,
        sizePriceDelta,
        sugarLevel: defaultSugar,
        iceLevel: defaultIce,
        toppings: [],
        note: '',
        status: OrderItemStatusEnum.NEW,
        quantity: 1,
      };
      return [...prev, newItem];
    });

    if (product.isOutOfStock) {
      showToast(`Cảnh báo tồn kho: "${product.name}" sắp/hết nguyên liệu`);
    } else {
      showToast(`Đã thêm ${product.name}`);
    }
  }

  function handleOpenAddModal(product: IPosProduct): void {
    if (!ensureCanAddProduct(product)) {
      return;
    }

    const defaultSize =
      product.sizes.find((s) => s.isDefault) ?? product.sizes[0];
    setCustomizeState({
      mode: 'add',
      product,
      draft: {
        sizeCode: defaultSize?.code ?? 'M',
        sugarLevel: product.hasSugarIce ? '75%' : null,
        iceLevel: product.hasSugarIce ? 'Bình thường' : null,
        toppingQuantities: {},
        note: '',
        quantity: 1,
      },
    });
  }

  function handleOpenEditModal(item: PosDraftCartItem): void {
    const product = products.find((p) => p.id === item.productId);
    if (!product) {
      return;
    }
    const toppingQuantities: Record<number, number> = {};
    for (const tp of item.toppings) {
      toppingQuantities[tp.id] = tp.quantity ?? 1;
    }
    setCustomizeState({
      mode: 'edit',
      editUid: item.uid,
      product,
      draft: {
        sizeCode: item.sizeCode,
        sugarLevel: item.sugarLevel,
        iceLevel: item.iceLevel,
        toppingQuantities,
        note: item.note,
        quantity: item.quantity,
      },
    });
  }

  function handleConfirmCustomize(
    product: IPosProduct,
    draft: CustomizeItemDraft
  ): void {
    if (!customizeState) {
      return;
    }

    const selectedSize =
      product.sizes.find((s) => s.code === draft.sizeCode) ?? product.sizes[0];
    const selectedToppings = product.hasToppings
      ? product.toppings
          .filter((t) => (draft.toppingQuantities[t.id] ?? 0) > 0)
          .map((t) => ({ ...t, quantity: draft.toppingQuantities[t.id] }))
      : [];

    if (customizeState.mode === 'edit') {
      setCart((prev) =>
        prev.map((item) =>
          item.uid === customizeState.editUid
            ? {
                ...item,
                sizeCode: selectedSize?.code ?? draft.sizeCode,
                sizePriceDelta: selectedSize?.priceDelta ?? 0,
                sugarLevel: draft.sugarLevel,
                iceLevel: draft.iceLevel,
                toppings: selectedToppings,
                note: draft.note,
                quantity: draft.quantity,
              }
            : item
        )
      );
      showToast(`Đã cập nhật ${product.name}`);
    } else {
      const newItem: PosDraftCartItem = {
        uid: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: product.id,
        productCode: product.code,
        name: product.name,
        imageUrl: product.imageUrl,
        basePrice: product.basePrice,
        sizeCode: selectedSize?.code ?? draft.sizeCode,
        sizePriceDelta: selectedSize?.priceDelta ?? 0,
        sugarLevel: draft.sugarLevel,
        iceLevel: draft.iceLevel,
        toppings: selectedToppings,
        note: draft.note,
        status: OrderItemStatusEnum.NEW,
        quantity: draft.quantity,
      };
      setCart((prev) => [...prev, newItem]);
      showToast(`Đã thêm ${product.name} vào đơn`);
    }

    setCustomizeState(null);
  }

  async function handleSaveOrderOnly(): Promise<void> {
    const saved = await persistCurrentOrder();
    if (saved) {
      showToast(`Đã lưu đơn ${saved.orderCode} (UNPAID)`);
      resetCurrentDraft();
    }
  }

  const handleRestoreOrder = useCallback(
    (order: IOrderDetail): void => {
      setActiveOrderId(order.id);
      setActiveOrderCode(order.orderCode);
      setOrderType(order.orderType);
      setTable(order.tableLabel ?? 'Bàn 05');
      setDeliveryName(order.deliveryName ?? '');
      setDeliveryAddress(order.deliveryAddress ?? '');
      setDeliveryFee(order.surchargeAmount ?? 0);
      setOrderNote(order.note ?? '');
      setDiscountPercent(
        order.subtotal > 0 && order.discountAmount > 0
          ? Math.round((order.discountAmount / order.subtotal) * 100)
          : 0
      );

      const restoredItems: PosDraftCartItem[] = order.items.map((item) => {
        const prod = products.find((p) => p.id === item.productId);
        return {
          uid: `order-item-${item.id}`,
          productId: item.productId,
          productCode: item.productCode,
          name: item.productName,
          imageUrl: prod?.imageUrl ?? null,
          basePrice: item.basePrice,
          sizeCode: item.sizeCode,
          sizePriceDelta: item.sizePriceDelta,
          sugarLevel: item.sugarLevel,
          iceLevel: item.iceLevel,
          toppings: item.toppings.map((t) => ({
            id: t.id,
            code: t.code,
            name: t.name,
            price: t.price,
            isAvailable: true,
            sortOrder: 0,
            quantity: t.quantity ?? 1,
          })),
          note: item.note ?? '',
          status: item.itemStatus,
          quantity: item.quantity,
        };
      });

      setCart(restoredItems);
      setSavedOrdersOpen(false);
      showToast(`Đã mở lại đơn ${order.orderCode}`);
    },
    [products, showToast]
  );

  // Auto-restore occupied table's UNPAID order when navigating from TableSelectionPage
  useEffect(() => {
    if (
      isInitialLoading ||
      !parsedResumeOrderId ||
      Number.isNaN(parsedResumeOrderId) ||
      restoredOrderIdRef.current === parsedResumeOrderId
    ) {
      return;
    }

    const matchingOrder = unpaidOrders.find(
      (order) => order.id === parsedResumeOrderId
    );
    if (matchingOrder) {
      restoredOrderIdRef.current = parsedResumeOrderId;
      handleRestoreOrder(matchingOrder);
    }
  }, [isInitialLoading, parsedResumeOrderId, unpaidOrders, handleRestoreOrder]);

  async function handleCancelUnpaidOrder(orderId: number): Promise<void> {
    try {
      const cancelled = await posApi.cancelOrder(orderId);
      if (activeOrderId === orderId) {
        resetCurrentDraft();
      }
      await refreshUnpaidOrders();
      showToast(`Đã hủy đơn ${cancelled.orderCode}`);
    } catch (error) {
      showToast(getApiErrorMessage(error, 'Không thể hủy đơn hàng'));
    }
  }

  function handlePaymentCompleted(result: IPaymentCompletionResult): void {
    resetCurrentDraft();
    void refreshUnpaidOrders();
    showToast(
      result.printWarning
        ? `Đã thanh toán ${result.order.orderCode} (lỗi máy in)`
        : `Thanh toán thành công đơn ${result.order.orderCode}`
    );
  }

  async function handleShiftSubmit(
    cashAmount: number,
    note: string | null
  ): Promise<void> {
    if (shiftModalMode === 'open') {
      const opened = await posApi.openShift({ openingCash: cashAmount, note });
      setCurrentShift(opened);
      showToast(`Đã mở ca làm việc #${opened.id}`);
    } else if (shiftModalMode === 'close' && currentShift) {
      await posApi.closeShift(currentShift.id, {
        closingCash: cashAmount,
        note,
      });
      setCurrentShift(null);
      showToast(`Đã đóng ca làm việc #${currentShift.id}`);
    }
  }

  const openedAtLabel = currentShift
    ? SHIFT_TIME_FORMATTER.format(new Date(currentShift.openedAt))
    : null;

  return (
    <div className="flex flex-col gap-gutter-md w-full">
      {/* Shift Status Bar (UC-05 Precondition & E5) */}
      {!isInitialLoading && (
        <div
          className={[
            'flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-lg py-gutter-sm rounded-md border',
            currentShift
              ? 'bg-surface border-border-default'
              : 'bg-primary-95 border-primary/40',
          ].join(' ')}
        >
          <div className="flex items-center gap-gutter-sm">
            <span
              className={
                currentShift
                  ? 'w-2.5 h-2.5 rounded-full bg-success shrink-0'
                  : 'w-2.5 h-2.5 rounded-full bg-warning shrink-0'
              }
              aria-hidden="true"
            />
            <ClockIcon
              className="w-4 h-4 text-primary shrink-0"
              aria-hidden="true"
            />
            {currentShift ? (
              <span className="font-caption text-caption text-on-surface">
                <strong className="font-label">Ca #{currentShift.id} đang mở</strong>
                {openedAtLabel ? ` · từ ${openedAtLabel}` : ''}
                {currentShift.openedByName
                  ? ` · ${currentShift.openedByName}`
                  : ''}
                {` · Quỹ đầu ca: ${formatVND(currentShift.openingCash)}`}
              </span>
            ) : (
              <span className="font-label text-caption text-on-surface">
                Chưa có ca làm việc đang mở — Vui lòng mở ca trước khi tạo đơn
                hàng (UC-05 E5).
              </span>
            )}
          </div>

          <div>
            {currentShift ? (
              <button
                type="button"
                onClick={() => setShiftModalMode('close')}
                className="px-3 py-1 rounded-[8px] border border-border-default bg-surface-bg text-secondary-text font-label text-caption hover:bg-secondary-surface hover:text-on-surface transition-colors cursor-pointer"
              >
                Đóng ca
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShiftModalMode('open')}
                className="px-3.5 py-1.5 rounded-[8px] bg-primary text-on-primary font-label text-caption hover:bg-sidebar-active transition-colors cursor-pointer"
              >
                Mở ca làm việc
              </button>
            )}
          </div>
        </div>
      )}

      {loadError && (
        <Alert
          type="error"
          showIcon
          title={loadError}
          action={
            <Button
              size="small"
              onClick={() => setReloadTick((prev) => prev + 1)}
            >
              Thử lại
            </Button>
          }
        />
      )}

      <div className="flex flex-col lg:flex-row items-stretch gap-gutter-xl w-full">
        {/* LEFT MAIN PRODUCT AREA */}
        <section className="flex-1 min-w-0 flex flex-col gap-gutter-md">
          {/* Header + Search Row */}
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
              {cart.length > 0 ? (
                <Popconfirm
                  title="Quay lại chọn lại hình thức?"
                  description="Các món chưa lưu trong giỏ hiện tại sẽ bị xóa khi bạn rời màn hình."
                  okText="Quay lại"
                  cancelText="Ở lại"
                  onConfirm={() => navigate('/pos')}
                >
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-surface border border-border-default text-on-surface font-label text-caption hover:border-terracotta hover:bg-secondary-surface transition-colors duration-state-change cursor-pointer"
                  >
                    <ArrowLeftIcon
                      className="w-4 h-4 text-terracotta shrink-0"
                      aria-hidden="true"
                    />
                    <span>Quay lại</span>
                  </button>
                </Popconfirm>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('/pos')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-surface border border-border-default text-on-surface font-label text-caption hover:border-terracotta hover:bg-secondary-surface transition-colors duration-state-change cursor-pointer"
                >
                  <ArrowLeftIcon
                    className="w-4 h-4 text-terracotta shrink-0"
                    aria-hidden="true"
                  />
                  <span>Quay lại</span>
                </button>
              )}
              <div className="flex items-center gap-gutter-sm">
                <CoffeeIcon
                  className="w-5 h-5 text-dark-brown shrink-0"
                  aria-hidden="true"
                />
                <h1 className="m-0 font-section text-section-heading text-on-surface leading-tight">
                  Tạo đơn hàng
                </h1>
              </div>
            </div>

            <div className="relative flex-1 min-w-[240px] max-w-xl">
              <SearchIcon
                className="w-4 h-4 text-secondary-text absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Tìm tên món, mã món…"
                aria-label="Tìm tên món, mã món"
                className="w-full pl-10 pr-20 py-2 rounded-md bg-surface border border-border-default text-body-md text-on-surface placeholder:text-secondary-text outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-11 top-1/2 -translate-y-1/2 p-1 rounded-[6px] text-secondary-text hover:text-on-surface hover:bg-secondary-surface cursor-pointer"
                >
                  <XIcon className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                title="Quét mã sản phẩm"
                aria-label="Quét mã sản phẩm"
                onClick={() => {
                  const firstAvailable = products.find((p) => p.isAvailable);
                  if (firstAvailable) {
                    handleQuickAdd(firstAvailable);
                  }
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-[6px] text-on-surface hover:bg-secondary-surface transition-colors duration-state-change cursor-pointer"
              >
                <ScanBarcodeIcon
                  className="w-5 h-5 text-primary"
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          {/* Category Tabs */}
          <div
            role="tablist"
            aria-label="Danh mục thực đơn"
            className="flex items-center gap-gutter-sm overflow-x-auto pos-scroll pb-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeCategoryId === 'ALL'}
              onClick={() => setActiveCategoryId('ALL')}
              className={[
                'inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded-[8px] font-label text-caption whitespace-nowrap transition-colors duration-state-change cursor-pointer',
                activeCategoryId === 'ALL'
                  ? 'bg-primary text-on-primary'
                  : 'bg-soft-beige text-on-surface hover:bg-secondary-surface',
              ].join(' ')}
            >
              {renderCategoryIcon('layout-grid')}
              <span>Tất cả</span>
            </button>

            {categories.map((category) => {
              const isActive = activeCategoryId === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveCategoryId(category.id)}
                  className={[
                    'inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded-[8px] font-label text-caption whitespace-nowrap transition-colors duration-state-change cursor-pointer',
                    isActive
                      ? 'bg-primary text-on-primary'
                      : 'bg-soft-beige text-on-surface hover:bg-secondary-surface',
                  ].join(' ')}
                >
                  {renderCategoryIcon(category.icon)}
                  <span>{category.name}</span>
                </button>
              );
            })}
          </div>

          {/* Product Grid */}
          <Spin spinning={isInitialLoading}>
            <div aria-label="Danh sách món" className="flex-1 flex flex-col">
              {!isInitialLoading && filteredProducts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-section px-gutter-xl rounded-md bg-surface border border-border-default text-center">
                  <div className="w-12 h-12 rounded-full bg-secondary-surface flex items-center justify-center text-primary mb-gutter-md">
                    <SearchXIcon className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <p className="m-0 font-section text-section-heading text-on-surface mb-1">
                    Không tìm thấy món phù hợp
                  </p>
                  <p className="m-0 text-body-md text-secondary-text mb-gutter-lg">
                    Thử tìm với tên khác, mã món (VD: CF01) hoặc xóa bộ lọc.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCategoryId('ALL');
                      setSearchQuery('');
                    }}
                    className="px-gutter-lg py-gutter-sm rounded-[8px] bg-primary text-on-primary font-label text-label-lg hover:bg-sidebar-active cursor-pointer"
                  >
                    Xem tất cả món
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-gutter-md items-stretch">
                  {filteredProducts.map((product) => {
                    const inCartQty = inCartQtyByProductId.get(product.id) ?? 0;
                    const disabled = !product.isAvailable;

                    return (
                      <article
                        key={product.id}
                        onClick={() => handleOpenAddModal(product)}
                        className={[
                          'bg-surface border border-border-default rounded-md overflow-hidden flex flex-col transition-all duration-state-change',
                          disabled
                            ? 'opacity-60 cursor-not-allowed'
                            : 'cursor-pointer hover:shadow-md hover:border-soft-brown hover:-translate-y-0.5',
                        ].join(' ')}
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-secondary-surface">
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center font-section text-secondary-text">
                              {product.code}
                            </div>
                          )}

                          {/* E1: Discontinued badge */}
                          {!product.isAvailable ? (
                            <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full bg-danger text-on-primary text-label-sm shadow-sm">
                              Ngừng bán
                            </span>
                          ) : product.isOutOfStock ? (
                            /* E2: Out-of-stock warning badge */
                            <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-warning text-on-primary text-label-sm shadow-sm">
                              <AlertCircleIcon
                                className="w-3 h-3"
                                aria-hidden="true"
                              />
                              Hết nguyên liệu
                            </span>
                          ) : product.badge ? (
                            <span
                              className={[
                                'absolute top-2 left-2 px-2.5 py-0.5 rounded-full text-label-sm shadow-sm',
                                product.badge === 'Best Seller'
                                  ? 'bg-primary text-on-primary'
                                  : 'bg-success text-on-success',
                              ].join(' ')}
                            >
                              {product.badge}
                            </span>
                          ) : null}

                          {inCartQty > 0 && (
                            <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-dark-brown text-on-dark-brown text-label-sm tabular-nums shadow-sm">
                              x{inCartQty}
                            </span>
                          )}
                        </div>

                        <div className="p-gutter-md flex flex-col gap-gutter-sm flex-1 justify-between">
                          <h3 className="m-0 font-product text-product-name text-on-surface leading-snug">
                            {product.name}
                          </h3>
                          <footer className="flex items-center justify-between pt-1">
                            <span className="font-product text-product-price text-primary tabular-nums">
                              {formatVND(product.basePrice)}
                            </span>
                            <button
                              type="button"
                              disabled={disabled}
                              aria-label={`Thêm nhanh ${product.name}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                handleQuickAdd(product);
                              }}
                              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-primary text-on-primary hover:bg-sidebar-active disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-state-change cursor-pointer"
                            >
                              <PlusIcon className="w-5 h-5" aria-hidden="true" />
                            </button>
                          </footer>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </Spin>
        </section>

        {/* RIGHT STICKY ORDER CART */}
        <PosCartPanel
          activeOrderCode={activeOrderCode}
          orderType={orderType}
          table={table}
          deliveryName={deliveryName}
          deliveryAddress={deliveryAddress}
          orderNote={orderNote}
          discountPercent={discountPercent}
          savedOrdersCount={unpaidOrders.length}
          hasOpenShift={Boolean(currentShift)}
          isSubmittingOrder={isSubmittingOrder}
          cart={cart}
          totals={totals}
          onBackToOrderType={() => navigate('/pos')}
          onEditDeliveryInfo={() =>
            setDeliveryModalState({ open: true, requireForCheckout: false })
          }
          onChangeOrderNote={setOrderNote}
          onToggleDiscount={() =>
            setDiscountPercent((prev) => (prev === 0 ? 10 : 0))
          }
          onClearCart={() => {
            resetCurrentDraft();
            showToast('Đã làm mới giỏ hàng');
          }}
          onIncrementItem={(uid) =>
            setCart((prev) =>
              prev.map((i) =>
                i.uid === uid ? { ...i, quantity: i.quantity + 1 } : i
              )
            )
          }
          onDecrementItem={(uid) =>
            setCart((prev) =>
              prev.flatMap((i) => {
                if (i.uid !== uid) return [i];
                return i.quantity > 1
                  ? [{ ...i, quantity: i.quantity - 1 }]
                  : [];
              })
            )
          }
          onRemoveItem={(uid) =>
            setCart((prev) => prev.filter((i) => i.uid !== uid))
          }
          onEditItem={handleOpenEditModal}
          onSaveItemNote={(uid, note) => {
            setCart((prev) =>
              prev.map((i) => (i.uid === uid ? { ...i, note } : i))
            );
            showToast(note ? 'Đã lưu ghi chú món' : 'Đã xóa ghi chú món');
          }}
          onRemoveItemNote={(uid) => {
            setCart((prev) =>
              prev.map((i) => (i.uid === uid ? { ...i, note: '' } : i))
            );
            showToast('Đã xóa ghi chú món');
          }}
          onOpenSavedOrders={() => {
            setSavedOrdersOpen(true);
            void refreshUnpaidOrders();
          }}
          onSaveOrder={() => void handleSaveOrderOnly()}
          onCheckout={() => void handleCheckout()}
        />
      </div>

      {/* Modals */}
      <CustomizeItemModal
        open={Boolean(customizeState)}
        mode={customizeState?.mode ?? 'add'}
        product={customizeState?.product ?? null}
        availableProducts={products}
        activeOrderLabel={activeOrderCode ? `đơn ${activeOrderCode}` : 'đơn mới'}
        currentCartItemCount={totals.itemCount}
        initialDraft={
          customizeState?.draft ?? {
            sizeCode: 'M',
            sugarLevel: '75%',
            iceLevel: 'Bình thường',
            toppingQuantities: {},
            note: '',
            quantity: 1,
          }
        }
        onSelectProduct={(nextProduct) => handleOpenAddModal(nextProduct)}
        onClose={() => setCustomizeState(null)}
        onConfirm={handleConfirmCustomize}
      />

      <CheckoutModal
        open={Boolean(checkoutOrder)}
        order={checkoutOrder}
        currentShift={currentShift}
        products={products}
        onClose={() => setCheckoutOrder(null)}
        onPaymentCompleted={handlePaymentCompleted}
        onReturnDashboard={() => navigate('/admin/dashboard')}
      />

      <SavedOrdersModal
        open={savedOrdersOpen}
        isLoading={isLoadingOrders}
        orders={unpaidOrders}
        onClose={() => setSavedOrdersOpen(false)}
        onRestore={handleRestoreOrder}
        onCancelOrder={(id) => void handleCancelUnpaidOrder(id)}
      />

      <DeliveryInfoModal
        open={deliveryModalState.open}
        requireForCheckout={deliveryModalState.requireForCheckout}
        initialDraft={{
          ...parseDeliveryNameParts(deliveryName),
          address: deliveryAddress,
          deliveryFee,
          deliveryNote: orderNote,
        }}
        onClose={() =>
          setDeliveryModalState({ open: false, requireForCheckout: false })
        }
        onConfirm={(draft) => void handleConfirmDeliveryModal(draft)}
      />

      <ShiftModal
        open={Boolean(shiftModalMode)}
        mode={shiftModalMode ?? 'open'}
        onClose={() => setShiftModalMode(null)}
        onSubmit={handleShiftSubmit}
      />

      {/* Floating Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-dark-brown text-on-dark-brown shadow-md"
        >
          <CheckCircle2Icon
            className="w-4 h-4 text-soft-brown shrink-0"
            aria-hidden="true"
          />
          <span className="font-label text-caption">{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
