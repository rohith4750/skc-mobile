/**
 * Helpers for "hall expenses" — small on-the-spot purchases at an event hall
 * (milk, ice, water cans, an auto...). They are ordinary expenses with category 'hall':
 * the item name lives in `description`, the quantity text in `notes`, the shop in `recipient`.
 */
import {
  Apple,
  Carrot,
  CarTaxiFront,
  Droplets,
  Flame,
  IceCreamBowl,
  Leaf,
  Milk,
  Package,
  Snowflake,
} from 'lucide-react-native';
import { Colors } from '../../theme/colors';
import {
  addDaysToKey,
  getOrderSessions,
  keyToDate,
  normaliseStatus,
  parseDateKey,
  relativeDayLabel,
  formatDayShort,
  todayKey,
  toDateKey,
} from '../events/eventUtils';

export const HALL_CATEGORY = 'hall';

export type HallItem = { id: string; label: string; icon: any; color: string; bg: string };

export const HALL_ITEMS: HallItem[] = [
  { id: 'milk', label: 'Milk', icon: Milk, color: Colors.info, bg: Colors.infoLight },
  { id: 'curd', label: 'Curd', icon: IceCreamBowl, color: Colors.purple, bg: Colors.purpleLight },
  { id: 'ice', label: 'Ice', icon: Snowflake, color: Colors.info, bg: Colors.infoLight },
  { id: 'vegetables', label: 'Vegetables', icon: Carrot, color: Colors.success, bg: Colors.successLight },
  { id: 'fruits', label: 'Fruits', icon: Apple, color: Colors.error, bg: Colors.errorLight },
  { id: 'water', label: 'Water cans', icon: Droplets, color: Colors.info, bg: Colors.infoLight },
  { id: 'leaves', label: 'Banana leaves', icon: Leaf, color: Colors.success, bg: Colors.successLight },
  { id: 'gas', label: 'Gas', icon: Flame, color: Colors.warning, bg: Colors.warningLight },
  { id: 'auto', label: 'Auto / transport', icon: CarTaxiFront, color: Colors.secondary, bg: Colors.accentLight },
  { id: 'other', label: 'Other', icon: Package, color: Colors.textSecondary, bg: Colors.surfaceSubtle },
];

const OTHER_ITEM = HALL_ITEMS[HALL_ITEMS.length - 1];

/** Icon/colour for a saved item name; free-text "Other" items fall back to the package icon. */
export const getHallItemMeta = (description?: string | null): HallItem => {
  const d = String(description || '').trim().toLowerCase();
  return HALL_ITEMS.find((i) => i.id !== 'other' && i.label.toLowerCase() === d) || OTHER_ITEM;
};

export const isHallExpense = (e: any) => String(e?.category || '').trim().toLowerCase() === HALL_CATEGORY;

/** Display name for a saved hall expense. */
export const getHallItemName = (e: any) => String(e?.description || '').trim() || 'Hall expense';

/** When the expense happened (paymentDate, falling back to createdAt). */
export const getExpenseTime = (e: any): Date | null => {
  const d = new Date(e?.paymentDate || e?.createdAt || '');
  return isNaN(d.getTime()) ? null : d;
};

export const formatClock = (d: Date | null) =>
  d ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }) : '';

/* ------------------------------------------------------------------ */
/* Orders → event options                                              */
/* ------------------------------------------------------------------ */

export const isCancelledOrder = (o: any) => normaliseStatus(o?.status) === 'cancelled';

/** Every day the order is catered on: eventDate plus each session date in mealTypeAmounts/events. */
export const getOrderDateKeys = (order: any): string[] => {
  const keys = new Set<string>();
  const main = parseDateKey(order?.eventDate);
  if (main) keys.add(main);
  getOrderSessions(order).forEach((s) => {
    if (s.dateKey && !s.isRetail) keys.add(s.dateKey);
  });
  return Array.from(keys).sort();
};

const dayDiff = (a: string, b: string) => Math.abs(keyToDate(a).getTime() - keyToDate(b).getTime());

/** The order's catering day closest to `refKey` (today by default). */
export const nearestOrderDateKey = (order: any, refKey = todayKey()): string | null => {
  const keys = getOrderDateKeys(order);
  if (!keys.length) return null;
  if (keys.includes(refKey)) return refKey;
  return keys.reduce((best, k) => (dayDiff(k, refKey) < dayDiff(best, refKey) ? k : best), keys[0]);
};

export const getOrderTitle = (order: any) => {
  const sessionEvent = getOrderSessions(order).find((s) => s.eventName)?.eventName;
  return (
    order?.eventName ||
    sessionEvent ||
    order?.customer?.name ||
    order?.customerContactName ||
    (order?.serialNumber ? `Order #${order.serialNumber}` : 'Catering event')
  );
};

export const dayLabel = (key: string | null) => (key ? relativeDayLabel(key) || formatDayShort(key) : 'No date');

export type EventOption = {
  id: string;
  order: any;
  title: string;
  subtitle: string;
  dateKey: string | null;
};

export const toEventOption = (order: any, refKey = todayKey()): EventOption => {
  const dateKey = nearestOrderDateKey(order, refKey);
  const customer = order?.customer?.name || order?.customerContactName || '';
  const title = getOrderTitle(order);
  const venue =
    getOrderSessions(order).find((s) => s.venue && (!dateKey || s.dateKey === dateKey))?.venue || order?.venue || '';
  const parts = [
    order?.serialNumber ? `#${order.serialNumber}` : '',
    customer && customer !== title ? customer : '',
    venue,
    dayLabel(dateKey),
  ].filter(Boolean);
  return { id: order.id, order, title, subtitle: parts.join(' · '), dateKey };
};

/** Today's events, then the next 3 days (non-cancelled). */
export const buildEventGroups = (orders: any[]) => {
  const t = todayKey();
  const soon = [1, 2, 3].map((n) => addDaysToKey(t, n));
  const today: EventOption[] = [];
  const upcoming: EventOption[] = [];
  (orders || []).forEach((o) => {
    if (!o?.id || isCancelledOrder(o)) return;
    const keys = getOrderDateKeys(o);
    if (keys.includes(t)) today.push(toEventOption(o, t));
    else {
      const next = soon.find((k) => keys.includes(k));
      if (next) upcoming.push(toEventOption(o, next));
    }
  });
  upcoming.sort((a, b) => String(a.dateKey).localeCompare(String(b.dateKey)));
  return { today, upcoming };
};

/** Search all non-cancelled orders by event name, customer or #serialNumber; nearest dates first. */
export const searchEvents = (orders: any[], query: string, limit = 30): EventOption[] => {
  const q = query.trim().toLowerCase().replace(/^#/, '');
  if (!q) return [];
  const t = todayKey();
  return (orders || [])
    .filter((o) => {
      if (!o?.id || isCancelledOrder(o)) return false;
      const sessionNames = getOrderSessions(o).map((s) => s.eventName);
      return [o.eventName, o.customer?.name, o.customerContactName, o.serialNumber, ...sessionNames]
        .filter((v) => v !== undefined && v !== null && v !== '')
        .some((v) => String(v).toLowerCase().includes(q));
    })
    .map((o) => toEventOption(o, t))
    .sort((a, b) => {
      const da = a.dateKey ? dayDiff(a.dateKey, t) : Number.MAX_SAFE_INTEGER;
      const db = b.dateKey ? dayDiff(b.dateKey, t) : Number.MAX_SAFE_INTEGER;
      return da - db;
    })
    .slice(0, limit);
};

/* ------------------------------------------------------------------ */
/* Period filter                                                       */
/* ------------------------------------------------------------------ */

export type HallPeriod = 'today' | 'week' | 'all';

export const HALL_PERIODS: { id: HallPeriod; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This week' },
  { id: 'all', label: 'All' },
];

/** Week starts on Monday. */
const startOfWeekKey = () => {
  const d = new Date();
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return toDateKey(d);
};

export const isInHallPeriod = (e: any, period: HallPeriod) => {
  if (period === 'all') return true;
  const d = getExpenseTime(e);
  if (!d) return false;
  const key = toDateKey(d);
  if (period === 'today') return key === todayKey();
  return key >= startOfWeekKey() && key <= todayKey();
};
