import {
  ChefHat,
  Flame,
  HardHat,
  Leaf,
  Package,
  Shirt,
  Store,
  Truck,
  UserCog,
} from 'lucide-react-native';
import { Colors } from '../../theme/colors';

/* ------------------------------------------------------------------ */
/* Categories                                                          */
/* ------------------------------------------------------------------ */

export type CategoryMeta = {
  id: string;
  label: string;
  icon: any;
  color: string;
  bg: string;
};

/** Fixed categories the app offers when recording an expense (ids are what the backend stores). */
export const EXPENSE_CATEGORIES: CategoryMeta[] = [
  { id: 'supervisor', label: 'Supervisor', icon: UserCog, color: Colors.info, bg: Colors.infoLight },
  { id: 'chef', label: 'Chef', icon: ChefHat, color: Colors.primary, bg: Colors.primaryLight },
  { id: 'labours', label: 'Labours', icon: HardHat, color: Colors.warning, bg: Colors.warningLight },
  { id: 'boys', label: 'Boys', icon: Shirt, color: Colors.purple, bg: Colors.purpleLight },
  { id: 'transport', label: 'Transport', icon: Truck, color: Colors.secondary, bg: Colors.accentLight },
  { id: 'gas', label: 'Gas & Fuel', icon: Flame, color: Colors.error, bg: Colors.errorLight },
  { id: 'pan', label: 'Pan', icon: Leaf, color: Colors.success, bg: Colors.successLight },
  { id: 'store', label: 'Store', icon: Store, color: Colors.primaryDark, bg: Colors.primarySoft },
  { id: 'other', label: 'Other', icon: Package, color: Colors.textSecondary, bg: Colors.surfaceSubtle },
];

const CATEGORY_BY_ID: Record<string, CategoryMeta> = EXPENSE_CATEGORIES.reduce(
  (acc, c) => ({ ...acc, [c.id]: c }),
  {} as Record<string, CategoryMeta>
);

/** Normalised key used for filtering / grouping. Uncategorised records fall into "other". */
export const categoryKey = (category?: string | null) => String(category || '').trim().toLowerCase() || 'other';

const titleCase = (s: string) =>
  s
    .replace(/[_-]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

/**
 * Display meta for any category string. Known ids map exactly; custom categories created on the
 * web app keep their own label and borrow an icon when the name hints at a known one.
 */
export const getCategoryMeta = (category?: string | null): CategoryMeta => {
  const key = categoryKey(category);
  if (CATEGORY_BY_ID[key]) return CATEGORY_BY_ID[key];
  const hint =
    (key.includes('supervisor') && CATEGORY_BY_ID.supervisor) ||
    (key.includes('chef') && CATEGORY_BY_ID.chef) ||
    (key.includes('labour') && CATEGORY_BY_ID.labours) ||
    (key.includes('boy') && CATEGORY_BY_ID.boys) ||
    (key.includes('transport') && CATEGORY_BY_ID.transport) ||
    ((key.includes('gas') || key.includes('fuel')) && CATEGORY_BY_ID.gas) ||
    (key.includes('store') && CATEGORY_BY_ID.store) ||
    CATEGORY_BY_ID.other;
  return { ...hint, id: key, label: titleCase(String(category || 'Other')) };
};

/* ------------------------------------------------------------------ */
/* Periods                                                             */
/* ------------------------------------------------------------------ */

export type PeriodId = 'all' | 'month' | 'lastMonth' | 'year';

export const PERIODS: { id: PeriodId; label: string }[] = [
  { id: 'all', label: 'All time' },
  { id: 'month', label: 'This month' },
  { id: 'lastMonth', label: 'Last month' },
  { id: 'year', label: 'This year' },
];

export const isInPeriod = (value: string | undefined | null, period: PeriodId, now = new Date()) => {
  if (period === 'all') return true;
  if (!value) return false;
  const d = new Date(value);
  if (isNaN(d.getTime())) return false;
  if (period === 'year') return d.getFullYear() === now.getFullYear();
  if (period === 'month') return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return d.getFullYear() === last.getFullYear() && d.getMonth() === last.getMonth();
};

/* ------------------------------------------------------------------ */
/* Expense helpers                                                     */
/* ------------------------------------------------------------------ */

export type PaymentStatus = 'paid' | 'partial' | 'pending';

export const getExpenseId = (e: any): string => e?.id || e?._id;

export const getExpenseOrderId = (e: any): string | undefined =>
  e?.orderId || e?.order?.id || (typeof e?.order === 'string' ? e.order : undefined);

export const getBulkAllocations = (e: any): { orderId: string; amount: number }[] =>
  e?.isBulkExpense && Array.isArray(e?.bulkAllocations) ? e.bulkAllocations : [];

/** True when the expense belongs to the event — directly, or through a bulk (split) allocation. */
export const matchesOrder = (e: any, orderId: string) =>
  getExpenseOrderId(e) === orderId || getBulkAllocations(e).some((a) => a?.orderId === orderId);

export const getPaidAmount = (e: any) => {
  const amount = Number(e?.amount) || 0;
  if (e?.paidAmount !== undefined && e?.paidAmount !== null) return Number(e.paidAmount) || 0;
  return e?.paymentStatus === 'paid' ? amount : 0;
};

export const derivePaymentStatus = (paid: number, amount: number): PaymentStatus => {
  if (paid <= 0) return 'pending';
  if (paid >= amount) return 'paid';
  return 'partial';
};

/**
 * Amounts for one expense. When viewing a single event, a bulk expense only counts the share that
 * was allocated to that event (paid is pro-rated the same way).
 */
export const getExpenseAmounts = (e: any, scopedOrderId?: string) => {
  const total = Number(e?.amount) || 0;
  const totalPaid = getPaidAmount(e);
  let amount = total;
  let paid = totalPaid;
  let isShare = false;
  if (scopedOrderId && getExpenseOrderId(e) !== scopedOrderId) {
    const alloc = getBulkAllocations(e).find((a) => a?.orderId === scopedOrderId);
    if (alloc) {
      amount = Number(alloc.amount) || 0;
      paid = total > 0 ? (totalPaid * amount) / total : 0;
      isShare = true;
    }
  }
  return { amount, paid, balance: Math.max(0, amount - paid), total, isShare };
};

/** Short human description of how the amount was calculated (set by the web app's calculators). */
export const describeCalculation = (details: any): string | null => {
  if (!details || typeof details !== 'object') return null;
  const n = (v: any) => Number(v) || 0;
  const money = (v: any) => `₹${n(v).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  if (n(details.plates) > 0 && n(details.perPlateAmount) > 0) {
    return `${n(details.plates)} plates × ${money(details.perPlateAmount)}`;
  }
  if (n(details.numberOfLabours) > 0 && n(details.perUnitAmount) > 0) {
    return `${n(details.numberOfLabours)} labours × ${money(details.perUnitAmount)}`;
  }
  const boys = n(details.dressedBoys) + n(details.nonDressedBoys);
  if (boys > 0) return `${boys} boys`;
  return null;
};

/* ------------------------------------------------------------------ */
/* Orders (events)                                                     */
/* ------------------------------------------------------------------ */

export const getOrderLabel = (o: any) =>
  o?.eventName || o?.customer?.name || (o?.id ? `Order #${String(o.id).slice(-4)}` : 'Event');

export const getOrderSubtitle = (o: any) => {
  const date = o?.eventDate
    ? new Date(o.eventDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : 'No date';
  return `${o?.customer?.name || 'No client'} · ${date}`;
};

/** Events closest to today first (upcoming and just-finished events are what expenses get logged against). */
export const sortOrdersByProximity = (orders: any[]) => {
  const now = Date.now();
  const dist = (o: any) => {
    const t = o?.eventDate ? new Date(o.eventDate).getTime() : NaN;
    return isNaN(t) ? Number.MAX_SAFE_INTEGER : Math.abs(t - now);
  };
  return [...orders].sort((a, b) => dist(a) - dist(b));
};

export const orderMatchesQuery = (o: any, query: string) => {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [o?.eventName, o?.customer?.name, o?.customer?.phone, o?.venue, o?.id]
    .filter(Boolean)
    .some((v) => String(v).toLowerCase().includes(q));
};

/* ------------------------------------------------------------------ */
/* Date grouping                                                       */
/* ------------------------------------------------------------------ */

export const dayKey = (value?: string | null) => {
  if (!value) return 'none';
  const d = new Date(value);
  if (isNaN(d.getTime())) return 'none';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const dayLabel = (key: string) => {
  if (key === 'none') return 'No date';
  const [y, m, d] = key.split('-').map((p) => parseInt(p, 10));
  const date = new Date(y, m - 1, d);
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const diffDays = Math.round((startOfToday - date.getTime()) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== today.getFullYear() ? { year: 'numeric' as const } : {}),
  });
};
