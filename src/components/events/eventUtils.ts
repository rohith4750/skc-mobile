/**
 * Pure helpers for the Events & Kitchen feature area.
 *
 * Data source: the raw orders returned by GET /api/orders (see orderApi.getOrders).
 * An order can span several days: `mealTypeAmounts` (a.k.a. `events`) is a map of
 * sessionKey -> { menuType, date, time, venue, eventName, numberOfPlates | numberOfMembers, ... }
 * and every OrderItem.mealType points at one of those session keys. These helpers mirror the
 * web app's logic (lib/order-pdf-html.ts, app/api/reports/prep-list) but attribute every
 * session to its own date instead of only the order's first `eventDate`.
 */
import { sanitizeMealLabel } from '../../utils/utils';

/* ------------------------------------------------------------------ */
/* Date keys (YYYY-MM-DD, device-local)                                */
/* ------------------------------------------------------------------ */

const pad = (n: number) => String(n).padStart(2, '0');

export const toDateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const keyToDate = (key: string) => {
  const [y, m, d] = key.split('-').map((p) => parseInt(p, 10));
  return new Date(y, (m || 1) - 1, d || 1);
};

export const todayKey = () => toDateKey(new Date());

export const addDaysToKey = (key: string, days: number) => {
  const d = keyToDate(key);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
};

/**
 * Normalises any stored date into a local YYYY-MM-DD key.
 * Date-only strings and UTC-midnight timestamps (how the web app stores picked dates)
 * are taken literally so they never shift a day; real timestamps are converted to local time.
 */
export const parseDateKey = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null;
  const s = String(value).trim();
  const literal = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?$)/);
  if (literal) return `${literal[1]}-${literal[2]}-${literal[3]}`;
  const d = new Date(s);
  if (isNaN(d.getTime())) return null;
  return toDateKey(d);
};

export const formatDayLong = (key: string) =>
  keyToDate(key).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export const formatDayShort = (key: string) =>
  keyToDate(key).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export const relativeDayLabel = (key: string) => {
  const t = todayKey();
  if (key === t) return 'Today';
  if (key === addDaysToKey(t, 1)) return 'Tomorrow';
  if (key === addDaysToKey(t, -1)) return 'Yesterday';
  return null;
};

/** "13:30" -> "1:30 PM"; anything else is returned as typed. */
export const formatTime = (value?: string | null) => {
  if (!value) return '';
  const s = String(value).trim();
  const m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!m) return s;
  const h = parseInt(m[1], 10);
  if (h > 23) return s;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m[2]} ${suffix}`;
};

/* ------------------------------------------------------------------ */
/* Meal sessions                                                       */
/* ------------------------------------------------------------------ */

const MEAL_PRIORITY: Record<string, number> = {
  breakfast: 1,
  lunch: 2,
  'hi-tea': 3,
  'hi tea': 3,
  snacks: 4,
  tiffin: 5,
  dinner: 6,
  special_order: 7,
  'special order': 7,
  special: 7,
  stalls: 8,
  session: 9,
  other: 10,
};

export const mealPriority = (type?: string) => MEAL_PRIORITY[(type || '').toLowerCase()] || 99;

export type MealSession = {
  key: string;
  /** normalised meal type, e.g. "breakfast", "lunch", "dinner", "special_order" */
  type: string;
  label: string;
  dateKey: string | null;
  time: string;
  venue: string;
  eventName: string;
  plates: number;
  description: string;
  isRetail: boolean;
};

const toNumber = (v: unknown) => {
  const n = Number(v);
  return isFinite(n) ? n : 0;
};

const mealTypeFromKey = (key: string) => {
  const label = sanitizeMealLabel(key);
  return label && label !== 'Meal' ? label.toLowerCase() : 'other';
};

/** Reads `mealTypeAmounts` (falls back to `events`) into a list of sessions. */
export const getOrderSessions = (order: any): MealSession[] => {
  const raw = order?.mealTypeAmounts || order?.events;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  const orderDateKey = parseDateKey(order?.eventDate);
  return Object.entries(raw)
    .filter(([, data]) => data && typeof data === 'object')
    .map(([key, data]: [string, any]) => {
      const menuType = String(data.menuType || '').trim();
      const type = (menuType || mealTypeFromKey(key)).toLowerCase();
      return {
        key,
        type,
        label: sanitizeMealLabel(menuType || key) || 'Meal',
        dateKey: parseDateKey(data.date) || orderDateKey,
        time: String(data.time || '').trim(),
        venue: String(data.venue || '').trim(),
        eventName: String(data.eventName || '').trim(),
        plates: toNumber(data.numberOfPlates || data.numberOfMembers || data.count),
        description: String(data.description || '').trim(),
        isRetail: type === 'saree',
      };
    });
};

const timeMinutes = (value?: string | null): number => {
  if (!value) return 24 * 60;
  const s = String(value).trim();
  const m = s.match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(AM|PM)?$/i);
  if (!m) return 24 * 60;
  let h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  const ampm = m[3]?.toUpperCase();
  if (ampm === 'PM' && h < 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  if (h > 23 || min > 59) return 24 * 60;
  return h * 60 + min;
};

const compareTimes = (a?: string | null, b?: string | null) => {
  const ma = timeMinutes(a);
  const mb = timeMinutes(b);
  if (ma !== mb) return ma - mb;
  if (!a && b) return 1;
  if (a && !b) return -1;
  return String(a || '').localeCompare(String(b || ''));
};

export const sortSessions = <T extends { type: string; time?: string }>(list: T[]) =>
  [...list].sort((a, b) => {
    const pa = mealPriority(a.type);
    const pb = mealPriority(b.type);
    if (pa !== pb) return pa - pb;
    return compareTimes(a.time, b.time);
  });

/* ------------------------------------------------------------------ */
/* Calendar entries                                                    */
/* ------------------------------------------------------------------ */

export type CalendarEntry = {
  /** unique per order + day */
  id: string;
  dateKey: string;
  order: any;
  status: string;
  title: string;
  subtitle: string;
  venue: string;
  plates: number;
  /** meal sessions held on this day, sorted breakfast -> dinner */
  sessions: MealSession[];
  /** earliest time on this day (for ordering within a day) */
  sortTime: string;
};

export const normaliseStatus = (status?: string) => (status || '').toLowerCase().replace(/\s+/g, '_');

/**
 * One entry per order per day it is catered on. Orders without any event/session date fall back
 * to `createdAt`, like the web app's getOrderDate().
 */
export const buildCalendarEntries = (orders: any[]): CalendarEntry[] => {
  const entries: CalendarEntry[] = [];
  (orders || []).forEach((order) => {
    if (!order?.id) return;
    const sessions = getOrderSessions(order).filter((s) => !s.isRetail);
    const byDay = new Map<string, MealSession[]>();
    sessions.forEach((s) => {
      if (!s.dateKey) return;
      byDay.set(s.dateKey, [...(byDay.get(s.dateKey) || []), s]);
    });
    if (byDay.size === 0) {
      const fallback = parseDateKey(order.eventDate) || parseDateKey(order.createdAt);
      if (!fallback) return;
      byDay.set(fallback, sessions.filter((s) => !s.dateKey));
    }

    const customerName = order.customer?.name || order.customerContactName || '';
    byDay.forEach((daySessions, dateKey) => {
      const sorted = sortSessions(daySessions);
      const sessionPlates = sorted.reduce((sum, s) => sum + s.plates, 0);
      const sessionEvent = sorted.find((s) => s.eventName)?.eventName || '';
      const title = order.eventName || sessionEvent || customerName || 'Catering event';
      const venue =
        sorted.find((s) => s.venue)?.venue || order.venue || order.venueAddress || order.city || '';
      entries.push({
        id: `${order.id}:${dateKey}`,
        dateKey,
        order,
        status: order.status || '',
        title,
        subtitle: title !== customerName ? customerName : order.eventType || '',
        venue,
        plates: sessionPlates || toNumber(order.numberOfMembers),
        sessions: sorted,
        sortTime: sorted.find((s) => s.time)?.time || order.timeSlot || '',
      });
    });
  });
  return entries.sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
    const pa = mealPriority(a.sessions[0]?.type);
    const pb = mealPriority(b.sessions[0]?.type);
    if (pa !== pb) return pa - pb;
    return compareTimes(a.sortTime, b.sortTime);
  });
};

/* ------------------------------------------------------------------ */
/* Kitchen prep                                                        */
/* ------------------------------------------------------------------ */

/** Same statuses the web prep list (GET /api/reports/prep-list) cooks for. */
export const PREP_STATUSES = ['pending', 'in_progress', 'quotation'];

export type PrepOrderLine = {
  orderId: string;
  order: any;
  serialNumber?: number;
  customerName: string;
  eventName: string;
  mealLabel: string;
  quantity: number;
  plates: number;
  customization: string;
  time: string;
  venue: string;
  status: string;
};

export type PrepItem = {
  menuItemId: string;
  name: string;
  nameTelugu: string;
  unit: string;
  categories: string[];
  totalQuantity: number;
  /** plates this dish has to cover (sum of the sessions it is served in) */
  totalPlates: number;
  orders: PrepOrderLine[];
};

export type PrepMeal = {
  type: string;
  label: string;
  plates: number;
  items: PrepItem[];
  events: { orderId: string; order: any; title: string; time: string; venue: string; plates: number; status: string }[];
};

export type PrepSheet = {
  dateKey: string;
  meals: PrepMeal[];
  /** all items across meals, sorted like the web prep list (quantity desc, then name) */
  items: PrepItem[];
  orderCount: number;
  totalPlates: number;
};

const sortPrepItems = (items: PrepItem[]) =>
  items.sort((a, b) => {
    if (b.totalPlates !== a.totalPlates) return b.totalPlates - a.totalPlates;
    if (b.totalQuantity !== a.totalQuantity) return b.totalQuantity - a.totalQuantity;
    return a.name.localeCompare(b.name);
  });

const addLine = (map: Map<string, PrepItem>, item: any, line: PrepOrderLine, sessionKey: string, countedDishSessions: Set<string>) => {
  const menuItem = item.menuItem || {};
  const id = menuItem.id || item.menuItemId || item.name || 'unknown';
  let entry = map.get(id);
  if (!entry) {
    entry = {
      menuItemId: id,
      name: menuItem.name || item.name || 'Item',
      nameTelugu: menuItem.nameTelugu || '',
      unit: menuItem.unit || '',
      categories: Array.isArray(menuItem.type) ? menuItem.type : menuItem.type ? [String(menuItem.type)] : [],
      totalQuantity: 0,
      totalPlates: 0,
      orders: [],
    };
    map.set(id, entry);
  }
  entry.totalQuantity += line.quantity;
  const dishSessionId = `${id}::${line.orderId}::${sessionKey}`;
  if (!countedDishSessions.has(dishSessionId)) {
    countedDishSessions.add(dishSessionId);
    entry.totalPlates += line.plates;
  }
  entry.orders.push(line);
};

/**
 * Aggregates what the kitchen must cook on `dateKey`.
 * Mirrors GET /api/reports/prep-list (statuses pending/in_progress/quotation, quantity defaults
 * to 1, items sorted by total quantity then name), grouped per meal session, with each item
 * attributed to its own session date. Retail "saree" sessions are excluded.
 */
export const buildPrepSheet = (orders: any[], dateKey: string, opts: { includeQuotations: boolean }): PrepSheet => {
  const allowed = opts.includeQuotations ? PREP_STATUSES : PREP_STATUSES.filter((s) => s !== 'quotation');
  const meals = new Map<string, { meal: PrepMeal; itemMap: Map<string, PrepItem>; sessionIds: Set<string> }>();
  const allItems = new Map<string, PrepItem>();
  const orderIds = new Set<string>();
  const countedSessions = new Set<string>();
  const countedMealDishSessions = new Set<string>();
  const countedAllDishSessions = new Set<string>();
  let totalPlates = 0;

  (orders || []).forEach((order) => {
    const status = normaliseStatus(order?.status);
    if (!order?.id || !allowed.includes(status)) return;
    const sessions = getOrderSessions(order);
    const sessionByKey = new Map(sessions.map((s) => [s.key, s]));
    const orderDateKey = parseDateKey(order.eventDate);
    const customerName = order.customer?.name || order.customerContactName || 'Customer';

    (order.items || []).forEach((item: any) => {
      const sessionKey = item.mealType || 'other';
      const session = sessionByKey.get(sessionKey);
      if (session?.isRetail || String(sessionKey).trim().toLowerCase() === 'saree') return;
      const itemDateKey = session?.dateKey || orderDateKey;
      if (itemDateKey !== dateKey) return;

      const type = session?.type || mealTypeFromKey(sessionKey);
      const label = session?.label || sanitizeMealLabel(sessionKey) || 'Other';
      const plates = session?.plates || toNumber(order.numberOfMembers);
      const line: PrepOrderLine = {
        orderId: order.id,
        order,
        serialNumber: order.serialNumber,
        customerName,
        eventName: session?.eventName || order.eventName || '',
        mealLabel: label,
        quantity: toNumber(item.quantity) || 1,
        plates,
        customization: String(item.customization || '').trim(),
        time: session?.time || order.timeSlot || '',
        venue: session?.venue || order.venue || '',
        status,
      };

      const groupKey = type;
      let group = meals.get(groupKey);
      if (!group) {
        group = {
          meal: { type, label, plates: 0, items: [], events: [] },
          itemMap: new Map(),
          sessionIds: new Set(),
        };
        meals.set(groupKey, group);
      }
      const sessionId = `${order.id}:${sessionKey}`;
      if (!group.sessionIds.has(sessionId)) {
        group.sessionIds.add(sessionId);
        group.meal.plates += plates;
        group.meal.events.push({
          orderId: order.id,
          order,
          title: line.eventName || customerName,
          time: line.time,
          venue: line.venue,
          plates,
          status,
        });
      }
      if (!countedSessions.has(sessionId)) {
        countedSessions.add(sessionId);
        totalPlates += plates;
      }
      orderIds.add(order.id);
      addLine(group.itemMap, item, line, sessionKey, countedMealDishSessions);
      addLine(allItems, item, line, sessionKey, countedAllDishSessions);
    });
  });

  const mealList = sortSessions(
    Array.from(meals.values()).map(({ meal, itemMap }) => ({
      ...meal,
      time: meal.events.map((e) => e.time).filter(Boolean).sort(compareTimes)[0] || '',
      items: sortPrepItems(Array.from(itemMap.values())),
      events: [...meal.events].sort((a, b) => compareTimes(a.time, b.time)),
    }))
  ).map(({ time: _time, ...meal }) => meal);

  return {
    dateKey,
    meals: mealList,
    items: sortPrepItems(Array.from(allItems.values())),
    orderCount: orderIds.size,
    totalPlates,
  };
};

/** Short "450 plates" / "2 kg" style quantity line for an item. */
export const describePrepQuantity = (item: PrepItem) => {
  const parts: string[] = [];
  if (item.totalPlates > 0) parts.push(`${item.totalPlates.toLocaleString('en-IN')} plates`);
  if (item.unit || item.totalQuantity > item.orders.length) {
    parts.push(`${item.totalQuantity.toLocaleString('en-IN')} ${item.unit || 'qty'}`);
  }
  return parts.join(' · ');
};
