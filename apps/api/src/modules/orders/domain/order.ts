export type DeliveryState = 'delivered' | 'overdue' | 'due_today' | 'upcoming' | 'unscheduled';

export type DeliveryCountdown = {
  state: DeliveryState;
  /** Negative once overdue; null once delivered or when nothing is scheduled yet. */
  daysRemaining: number | null;
  label: string;
};

function daysBetweenYmd(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split('-').map(Number);
  const [ty, tm, td] = toYmd.split('-').map(Number);
  const fromUtc = Date.UTC(fy!, fm! - 1, fd!);
  const toUtc = Date.UTC(ty!, tm! - 1, td!);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

function displayDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d}-${months[m! - 1]}-${y}`;
}

/** Pure — the only clock input is `todayYmd`, computed by the caller in the tenant's timezone. */
export function computeDeliveryCountdown(
  expectedDeliveryOn: string | null,
  actualDeliveryOn: string | null,
  todayYmd: string,
): DeliveryCountdown {
  if (actualDeliveryOn) {
    return { state: 'delivered', daysRemaining: null, label: `Delivered on ${displayDate(actualDeliveryOn)}` };
  }
  if (!expectedDeliveryOn) {
    return { state: 'unscheduled', daysRemaining: null, label: 'Not scheduled' };
  }
  const days = daysBetweenYmd(todayYmd, expectedDeliveryOn);
  if (days > 0) {
    return { state: 'upcoming', daysRemaining: days, label: `${days} day${days === 1 ? '' : 's'} remaining` };
  }
  if (days === 0) {
    return { state: 'due_today', daysRemaining: 0, label: 'Due Today' };
  }
  return { state: 'overdue', daysRemaining: days, label: `Overdue by ${-days} day${-days === 1 ? '' : 's'}` };
}

export const ORDER_DELIVERY_FILTERS = ['upcoming', 'due_today', 'overdue', 'delivered', 'unscheduled'] as const;
export type OrderDeliveryFilter = (typeof ORDER_DELIVERY_FILTERS)[number];
