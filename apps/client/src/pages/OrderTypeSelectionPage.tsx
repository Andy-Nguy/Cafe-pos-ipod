import { useNavigate } from 'react-router-dom';
import {
  ArmchairIcon,
  ArrowRightIcon,
  BikeIcon,
  ShoppingBagIcon,
} from '../components/common/LucideIcons';

interface OrderTypeOption {
  id: 'dine-in' | 'takeaway' | 'delivery';
  title: string;
  subtitle: string;
  description: string;
  targetPath: string;
}

const ORDER_TYPE_OPTIONS: readonly OrderTypeOption[] = [
  {
    id: 'dine-in',
    title: 'DINE IN',
    subtitle: 'Tại bàn',
    description: 'For customers consuming drinks at the café.',
    targetPath: '/pos/tables',
  },
  {
    id: 'takeaway',
    title: 'TAKEAWAY',
    subtitle: 'Mang đi',
    description: 'For customers ordering drinks to go.',
    targetPath: '/pos/order?type=takeaway',
  },
  {
    id: 'delivery',
    title: 'DELIVERY',
    subtitle: 'Giao hàng',
    description: 'For delivery orders dispatched to customer addresses.',
    targetPath: '/pos/delivery',
  },
];

function renderOrderTypeIcon(id: OrderTypeOption['id']) {
  const cls = 'w-8 h-8';
  switch (id) {
    case 'dine-in':
      return <ArmchairIcon className={cls} aria-hidden="true" />;
    case 'takeaway':
      return <ShoppingBagIcon className={cls} aria-hidden="true" />;
    case 'delivery':
      return <BikeIcon className={cls} aria-hidden="true" />;
  }
}

/**
 * Screen 1 — Dedicated Order Type Selection for NOVA POS.
 * Minimal entry screen focused strictly on DINE IN, TAKEAWAY, and DELIVERY
 * (no tables, product categories, cart, or order details).
 */
export function OrderTypeSelectionPage() {
  const navigate = useNavigate();

  return (
    <section
      aria-label="Order Type Selection"
      className="w-full min-h-[calc(100vh-140px)] flex flex-col items-center justify-center py-8 px-4"
    >
      <div className="w-full max-w-5xl flex flex-col gap-8">
        {/* Clean Minimal Brand & Screen Heading */}
        <header className="text-center flex flex-col items-center gap-2">
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-slate-100 border border-slate-200 font-label text-label-sm uppercase tracking-[0.14em] text-terracotta">
            NOVA POS · ORDER TYPE
          </span>
          <h1 className="m-0 font-page text-page-heading text-on-surface tracking-tight">
            Select Order Type
          </h1>
          <p className="m-0 font-body text-body-md text-secondary-text max-w-md">
            Choose how the customer will enjoy their drinks to start a new order.
          </p>
        </header>

        {/* Three Large Selection Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {ORDER_TYPE_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => navigate(option.targetPath)}
              aria-label={`${option.title} — ${option.description}`}
              className="group text-left bg-surface border border-slate-200 rounded-2xl p-7 flex flex-col justify-between gap-8 min-h-[290px] hover:border-terracotta hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2 focus-visible:ring-offset-surface-bg transition-colors duration-state-change cursor-pointer"
            >
              <div className="flex flex-col gap-5">
                {/* Subtle Slate Surface Icon Container */}
                <div className="flex items-center justify-between gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200/80 text-dark-brown group-hover:bg-primary-95 group-hover:border-terracotta/30 group-hover:text-terracotta flex items-center justify-center transition-colors duration-state-change shrink-0">
                    {renderOrderTypeIcon(option.id)}
                  </div>
                  <span className="px-3 py-1 rounded-full bg-slate-100 border border-slate-200 font-label text-caption text-slate-600">
                    {option.subtitle}
                  </span>
                </div>

                {/* Card Title & Description */}
                <div className="flex flex-col gap-2">
                  <h2 className="m-0 font-page text-[24px] leading-8 font-bold tracking-tight text-on-surface">
                    {option.title}
                  </h2>
                  <p className="m-0 font-body text-body-md text-secondary-text leading-relaxed">
                    {option.description}
                  </p>
                </div>
              </div>

              {/* Primary Action Bar */}
              <div className="pt-5 border-t border-slate-200/80 flex items-center justify-between gap-3">
                <span className="inline-flex items-center justify-center gap-2 w-full py-3 px-5 rounded-[10px] bg-terracotta text-on-primary font-label text-label-lg group-hover:bg-sidebar-active transition-colors duration-state-change">
                  <span>Select</span>
                  <ArrowRightIcon
                    className="w-4 h-4 shrink-0"
                    aria-hidden="true"
                  />
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
