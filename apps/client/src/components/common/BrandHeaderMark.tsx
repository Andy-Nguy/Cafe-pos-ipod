import { CoffeeOutlined } from '@ant-design/icons';

interface BrandHeaderMarkProps {
  subtitle?: string;
}

/**
 * Shared Stitch brand badge displaying the espresso coffee emblem and NOVA POS title.
 */
export function BrandHeaderMark({
  subtitle = 'Cafe POS',
}: BrandHeaderMarkProps) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#63432D] text-white shadow-xs"
        aria-hidden="true"
      >
        <CoffeeOutlined className="text-lg" />
      </div>
      <div className="leading-tight">
        <div className="text-sm font-bold tracking-wide text-[#2B2118]">
          NOVA POS
        </div>
        <div className="text-xs font-medium text-[#6E655E]">{subtitle}</div>
      </div>
    </div>
  );
}

interface OnlineStatusBadgeProps {
  isOnline?: boolean;
}

/**
 * Reusable status pill reflecting live API connectivity in the Stitch top bar.
 */
export function OnlineStatusBadge({
  isOnline = true,
}: OnlineStatusBadgeProps) {
  return (
    <span
      className={
        isOnline
          ? 'inline-flex items-center gap-1.5 rounded-full bg-[#E8F7EE] px-3 py-1 text-xs font-semibold text-[#15803D]'
          : 'inline-flex items-center gap-1.5 rounded-full bg-[#FEF2F2] px-3 py-1 text-xs font-semibold text-[#B91C1C]'
      }
    >
      <span
        className={
          isOnline
            ? 'h-2 w-2 rounded-full bg-[#15803D]'
            : 'h-2 w-2 rounded-full bg-[#B91C1C]'
        }
        aria-hidden="true"
      />
      {isOnline ? 'Online' : 'Offline'}
    </span>
  );
}
