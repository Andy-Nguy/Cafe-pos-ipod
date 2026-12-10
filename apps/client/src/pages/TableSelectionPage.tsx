import { useEffect, useMemo, useState } from 'react';
import {
  OrderStatusEnum,
  OrderTypeEnum,
  type IOrderDetail,
} from '@ipos/shared';
import { Alert, Button, Spin } from 'antd';
import { useNavigate } from 'react-router-dom';
import {
  ArmchairIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  UsersIcon,
} from '../components/common/LucideIcons';
import {
  formatVND,
  POS_TABLE_SPOTS,
  type PosTableSpot,
} from '../data/pos-catalog';
import { getApiErrorMessage } from '../services/api.service';
import { posApi } from '../services/pos.service';

type TableZoneFilter = 'ALL' | PosTableSpot['zone'];

const ZONE_FILTERS: ReadonlyArray<{ id: TableZoneFilter; label: string }> = [
  { id: 'ALL', label: 'Tất cả khu vực' },
  { id: 'Tầng trệt', label: 'Tầng trệt' },
  { id: 'Ban công', label: 'Ban công' },
];

/**
 * Screen 2 — Dedicated Table Selection screen for DINE IN orders.
 * Cross-references live UNPAID dine-in orders from NestJS Backend so staff
 * can open a new order on an available table or resume an occupied table's order.
 */
export function TableSelectionPage() {
  const navigate = useNavigate();
  const [activeZone, setActiveZone] = useState<TableZoneFilter>('ALL');
  const [unpaidOrders, setUnpaidOrders] = useState<IOrderDetail[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  useEffect(() => {
    let ignore = false;
    setIsLoading(true);
    setLoadError(null);

    async function loadActiveTableOrders(): Promise<void> {
      try {
        const res = await posApi.listOrders({
          status: OrderStatusEnum.UNPAID,
          page: 1,
          limit: 50,
        });
        if (!ignore) {
          setUnpaidOrders(
            res.items.filter((order) => order.orderType === OrderTypeEnum.DINE_IN)
          );
        }
      } catch (error) {
        if (!ignore) {
          setLoadError(
            getApiErrorMessage(
              error,
              'Không thể đồng bộ trạng thái bàn đang phục vụ từ máy chủ'
            )
          );
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    void loadActiveTableOrders();

    return () => {
      ignore = true;
    };
  }, [reloadTick]);

  const activeOrderByTable = useMemo(() => {
    const map = new Map<string, IOrderDetail>();
    for (const order of unpaidOrders) {
      if (order.tableLabel && !map.has(order.tableLabel)) {
        map.set(order.tableLabel, order);
      }
    }
    return map;
  }, [unpaidOrders]);

  const filteredTables = useMemo(
    () =>
      activeZone === 'ALL'
        ? POS_TABLE_SPOTS
        : POS_TABLE_SPOTS.filter((spot) => spot.zone === activeZone),
    [activeZone]
  );

  const occupiedCount = useMemo(
    () =>
      POS_TABLE_SPOTS.filter((spot) => activeOrderByTable.has(spot.value))
        .length,
    [activeOrderByTable]
  );
  const availableCount = POS_TABLE_SPOTS.length - occupiedCount;

  function handleSelectTable(spot: PosTableSpot): void {
    const activeOrder = activeOrderByTable.get(spot.value);
    const params = new URLSearchParams({
      type: 'dine-in',
      table: spot.value,
    });
    if (activeOrder) {
      params.set('orderId', String(activeOrder.id));
    }
    navigate(`/pos/order?${params.toString()}`);
  }

  return (
    <section
      aria-label="Table Selection"
      className="w-full max-w-6xl mx-auto flex flex-col gap-6 py-2"
    >
      {/* Header Row */}
      <header className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-border-default">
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
            <span>Order Type</span>
          </button>

          <div className="flex flex-col">
            <span className="font-label text-label-sm uppercase tracking-[0.12em] text-terracotta">
              DINE IN · TABLE SELECTION
            </span>
            <h1 className="m-0 font-page text-page-heading text-on-surface leading-tight">
              Select a Table
            </h1>
          </div>
        </div>

        {/* Status Summary Pills */}
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface border border-slate-200 font-label text-caption text-on-surface tabular-nums">
            <span
              className="w-2 h-2 rounded-full bg-success shrink-0"
              aria-hidden="true"
            />
            Trống: {availableCount}
          </span>
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary-95 border border-terracotta/30 font-label text-caption text-terracotta tabular-nums">
            <span
              className="w-2 h-2 rounded-full bg-terracotta shrink-0"
              aria-hidden="true"
            />
            Đang phục vụ: {occupiedCount}
          </span>
        </div>
      </header>

      {/* Area Filter Tabs */}
      <div
        role="tablist"
        aria-label="Khu vực bàn"
        className="flex flex-wrap items-center gap-2"
      >
        {ZONE_FILTERS.map((zone) => {
          const isActive = activeZone === zone.id;
          return (
            <button
              key={zone.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveZone(zone.id)}
              className={[
                'px-4 py-2 rounded-[10px] font-label text-caption transition-colors duration-state-change cursor-pointer',
                isActive
                  ? 'bg-terracotta text-on-primary border border-terracotta'
                  : 'bg-surface text-secondary-text border border-slate-200 hover:bg-slate-50 hover:text-on-surface',
              ].join(' ')}
            >
              {zone.label}
            </button>
          );
        })}
      </div>

      {loadError && (
        <Alert
          type="warning"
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

      {/* Table Cards Grid */}
      <Spin spinning={isLoading}>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filteredTables.map((spot) => {
            const activeOrder = activeOrderByTable.get(spot.value);
            const isOccupied = Boolean(activeOrder);
            const itemCount = activeOrder
              ? activeOrder.items.reduce((sum, item) => sum + item.quantity, 0)
              : 0;

            return (
              <button
                key={spot.value}
                type="button"
                onClick={() => handleSelectTable(spot)}
                className={[
                  'group text-left rounded-2xl p-5 flex flex-col justify-between gap-5 min-h-[180px] border transition-colors duration-state-change cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta',
                  isOccupied
                    ? 'bg-primary-95/50 border-terracotta/45 hover:border-terracotta hover:bg-primary-95/80'
                    : 'bg-surface border-slate-200 hover:border-terracotta hover:bg-slate-50/70',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      className={[
                        'w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 transition-colors duration-state-change',
                        isOccupied
                          ? 'bg-terracotta text-on-primary border-terracotta'
                          : 'bg-slate-100 text-dark-brown border-slate-200 group-hover:bg-primary-95 group-hover:text-terracotta group-hover:border-terracotta/30',
                      ].join(' ')}
                    >
                      <ArmchairIcon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="m-0 font-section text-section-heading text-on-surface leading-snug">
                        {spot.value}
                      </h2>
                      <span className="font-caption text-label-sm text-secondary-text">
                        {spot.zone}
                      </span>
                    </div>
                  </div>

                  <span
                    className={[
                      'px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap',
                      isOccupied
                        ? 'bg-terracotta text-on-primary'
                        : 'bg-slate-100 text-slate-600 border border-slate-200',
                    ].join(' ')}
                  >
                    {isOccupied ? 'Đang phục vụ' : 'Trống'}
                  </span>
                </div>

                {activeOrder ? (
                  <div className="rounded-[10px] bg-surface border border-border-default px-3 py-2 flex items-center justify-between gap-2 text-caption">
                    <div className="flex flex-col min-w-0">
                      <span className="font-label text-on-surface tabular-nums truncate">
                        {activeOrder.orderCode}
                      </span>
                      <span className="font-caption text-label-sm text-secondary-text">
                        {itemCount} món · UNPAID
                      </span>
                    </div>
                    <span className="font-label text-terracotta tabular-nums shrink-0">
                      {formatVND(activeOrder.totalAmount)}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-caption text-secondary-text">
                    <UsersIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{spot.seats} chỗ ngồi</span>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between font-label text-caption text-terracotta">
                  <span>{isOccupied ? 'Mở lại đơn bàn này' : 'Chọn bàn'}</span>
                  <ArrowRightIcon
                    className="w-4 h-4 shrink-0"
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </Spin>
    </section>
  );
}
