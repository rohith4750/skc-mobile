import { Order } from '../../types';

/**
 * A "stop" is one trip the delivery team has to make. Catering orders can have
 * several sessions (breakfast, lunch, dinner…) on different days and venues,
 * stored in `order.mealTypeAmounts`, so one order may produce several stops.
 */
export type DeliveryStop = {
  key: string;
  order: Order;
  status: string;
  customerName: string;
  phone?: string;
  sessionLabel?: string;
  eventName?: string;
  /** Local calendar day, YYYY-MM-DD, or null when the order has no date at all. */
  dateKey: string | null;
  date: Date | null;
  timeLabel?: string;
  /** Minutes after midnight, for sorting; null when no time was entered. */
  timeMinutes: number | null;
  /** Venue name as entered for the session/order (shown as the card title). */
  venue?: string;
  /** Extra address line, when it adds something beyond the venue. */
  addressLine?: string;
  /** Best string to hand to Google Maps. */
  routeQuery?: string;
  guests?: number;
};

/**
 * Backend statuses are lowercase (`pending`, `in_progress`, …). Older builds used
 * CONFIRMED / PREPARING / OUT_FOR_DELIVERY, so both are accepted.
 */
const ACTIVE_STATUSES = new Set(['PENDING', 'CONFIRMED', 'PREPARING', 'IN_PROGRESS', 'IN PROGRESS', 'OUT_FOR_DELIVERY']);

export const normalizeStatus = (status?: string) => (status || '').toUpperCase().trim();
export const isActiveDeliveryStatus = (status?: string) => ACTIVE_STATUSES.has(normalizeStatus(status));
export const isOutForDelivery = (status?: string) => normalizeStatus(status) === 'OUT_FOR_DELIVERY';

const MENU_TYPE_LABELS: Record<string, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  'hi-tea': 'Hi-Tea',
  snacks: 'Snacks',
  tiffin: 'Tiffin',
  dinner: 'Dinner',
  saree: 'Saree / Extra',
  session: 'Session',
};

const pad = (n: number) => String(n).padStart(2, '0');
export const toDateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "2026-11-28" and UTC-midnight ISO strings are parsed as literal local dates so they never shift a day. */
export const parseDate = (value?: string | null): Date | null => {
  if (!value || typeof value !== 'string') return null;
  const s = value.trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?$)/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
};

/** Accepts exact "7:30 AM", "07:30", "19:30", "7 PM". */
export const parseTimeToMinutes = (value?: string | null): number | null => {
  if (!value || typeof value !== 'string') return null;
  const m = value.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  const ampm = m[3]?.toUpperCase();
  if (ampm === 'PM' && h < 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
};

export const formatTimeLabel = (value?: string | null) => {
  const mins = parseTimeToMinutes(value);
  if (mins === null) return value?.trim() || undefined;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const h12 = h % 12 || 12;
  return `${h12}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`;
};

const str = (v: any): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

const sameText = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

export const buildDeliveryStops = (orders: Order[]): DeliveryStop[] => {
  if (!Array.isArray(orders)) return [];
  const stops: DeliveryStop[] = [];

  orders.forEach((order) => {
    if (!isActiveDeliveryStatus(order.status)) return;
    const o = order as any;
    const customerName = order.customer?.name || str(o.customerContactName) || 'Customer';
    const phone = str(o.customerContactPhone) || str(order.customer?.phone);
    const orderVenue = str(order.venue);
    const venueAddress = str(o.venueAddress);
    const legacyAddress = str(order.address);
    const customerAddress = str(order.customer?.address);
    const orderDate = str(order.eventDate) || str(order.deliveryDate);

    const rawSessions = o.mealTypeAmounts || o.events;
    const sessions: any[] =
      rawSessions && typeof rawSessions === 'object' && !Array.isArray(rawSessions)
        ? Object.entries(rawSessions)
            .filter(([, s]) => s && typeof s === 'object' && !Array.isArray(s))
            .map(([id, s]: [string, any]) => ({ id, ...s }))
            .filter((s: any) => String(s.menuType || '').trim().toLowerCase() !== 'saree')
        : [];

    const makeStop = (key: string, s: any | null): DeliveryStop => {
      const venue = str(s?.venue) || orderVenue || venueAddress || legacyAddress;
      // Only show the customer's own address when there is no venue at all —
      // otherwise it would send the driver to the customer's home instead of the hall.
      const addressLine =
        venueAddress && !sameText(venueAddress, venue) ? venueAddress : !venue ? customerAddress : undefined;
      const routeQuery = venue
        ? venueAddress && !sameText(venueAddress, venue) ? `${venue}, ${venueAddress}` : venue
        : customerAddress;
      const dateStr = str(s?.date) || orderDate || str(order.createdAt);
      const date = parseDate(dateStr);
      const rawTime = str(s?.time) || str(o.timeSlot);
      const guests = Number(s?.numberOfPlates || s?.numberOfMembers || s?.count || o.numberOfMembers || 0) || undefined;
      const menuType = str(s?.menuType);
      return {
        key,
        order,
        status: order.status,
        customerName,
        phone,
        sessionLabel: menuType ? MENU_TYPE_LABELS[menuType.toLowerCase()] || menuType : undefined,
        eventName: str(s?.eventName) || str(order.eventName),
        date,
        dateKey: date ? toDateKey(date) : null,
        timeLabel: formatTimeLabel(rawTime),
        timeMinutes: parseTimeToMinutes(rawTime),
        venue,
        addressLine,
        routeQuery,
        guests,
      };
    };

    if (sessions.length > 0) {
      sessions.forEach((s) => stops.push(makeStop(`${order.id}:${s.id}`, s)));
    } else {
      stops.push(makeStop(order.id, null));
    }
  });

  return stops;
};

const compareStops = (a: DeliveryStop, b: DeliveryStop) => {
  // Trucks already on the road come first, then by date, then by time.
  const outA = isOutForDelivery(a.status) ? 0 : 1;
  const outB = isOutForDelivery(b.status) ? 0 : 1;
  if (outA !== outB) return outA - outB;
  if (a.dateKey !== b.dateKey) {
    if (!a.dateKey) return 1;
    if (!b.dateKey) return -1;
    return a.dateKey < b.dateKey ? -1 : 1;
  }
  const tA = a.timeMinutes ?? 24 * 60;
  const tB = b.timeMinutes ?? 24 * 60;
  return tA - tB;
};

export const groupDeliveryStops = (stops: DeliveryStop[], now = new Date()) => {
  const todayKey = toDateKey(now);
  const today: DeliveryStop[] = [];
  const upcoming: DeliveryStop[] = [];
  const past: DeliveryStop[] = [];
  stops.forEach((s) => {
    if (s.dateKey === todayKey) today.push(s);
    else if (!s.dateKey || s.dateKey > todayKey) upcoming.push(s);
    else past.push(s);
  });
  today.sort(compareStops);
  upcoming.sort(compareStops);
  // Keep OUT_FOR_DELIVERY on top; sort the rest most recent first.
  past.sort((a, b) => {
    const outA = isOutForDelivery(a.status) ? 0 : 1;
    const outB = isOutForDelivery(b.status) ? 0 : 1;
    if (outA !== outB) return outA - outB;
    if (a.dateKey !== b.dateKey) {
      if (!a.dateKey) return 1;
      if (!b.dateKey) return -1;
      return a.dateKey < b.dateKey ? 1 : -1;
    }
    return (b.timeMinutes ?? -1) - (a.timeMinutes ?? -1);
  });
  return { today, upcoming, past, todayKey };
};

export const formatDayLabel = (date: Date | null, todayKey: string) => {
  if (!date) return 'No date';
  const key = toDateKey(date);
  if (key === todayKey) return 'Today';
  const tomorrow = parseDate(todayKey)!;
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (key === toDateKey(tomorrow)) return 'Tomorrow';
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};
