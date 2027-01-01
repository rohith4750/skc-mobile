/**
 * Pure analytics derivations. Mirrors the web app's logic (D:\PORTFOLIO\skc\app\analytics\page.tsx
 * and app/api/dashboard/kpis/route.ts) so mobile and web agree:
 *  - orders:   excluded when cancelled; dated by eventDate || createdAt
 *  - bills:    excluded when the order is cancelled; dated by order.eventDate || bill.createdAt
 *  - expenses: excluded when the linked order is cancelled; dated by paymentDate || createdAt
 *  - billed = Σ bill.totalAmount, collected = Σ bill.paidAmount, expenses = Σ expense.amount
 *  - profit = billed − expenses, margin = profit / billed (same as dashboard KPI profitMargin)
 */
import type { AnalyticsExpense, AnalyticsOrder } from '../services/analyticsApi';
import { formatINR, formatINRCompact } from '../components/ui';

/* ------------------------------------------------------------------ */
/* Dates & periods                                                     */
/* ------------------------------------------------------------------ */

export const toDate = (v?: string | null): Date | null => {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
const startOfMonth = (y: number, m: number) => new Date(y, m, 1);
const endOfMonth = (y: number, m: number) => new Date(y, m + 1, 0, 23, 59, 59, 999);

export type PeriodKey = 'month' | 'quarter' | 'year' | 'all' | 'custom';

export type Period = {
  key: PeriodKey;
  label: string;
  start: Date;
  end: Date;
  /** Previous comparable window, or null (all time). */
  previous: { start: Date; end: Date; label: string } | null;
};

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const formatDay = (d: Date, withYear = false) =>
  `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`;

export const buildPeriod = (
  key: PeriodKey,
  opts: { now?: Date; customFrom?: Date; customTo?: Date; dataStart?: Date | null; dataEnd?: Date | null } = {}
): Period => {
  const now = opts.now || new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (key) {
    case 'month':
      return {
        key,
        label: 'This month',
        start: startOfMonth(y, m),
        end: endOfMonth(y, m),
        previous: { start: startOfMonth(y, m - 1), end: endOfMonth(y, m - 1), label: 'last month' },
      };
    case 'quarter':
      return {
        key,
        label: 'Last 3 months',
        start: startOfMonth(y, m - 2),
        end: endOfMonth(y, m),
        previous: { start: startOfMonth(y, m - 5), end: endOfMonth(y, m - 3), label: 'prior 3 months' },
      };
    case 'year':
      return {
        key,
        label: 'This year',
        start: new Date(y, 0, 1),
        end: new Date(y, 11, 31, 23, 59, 59, 999),
        previous: { start: new Date(y - 1, 0, 1), end: new Date(y - 1, 11, 31, 23, 59, 59, 999), label: 'last year' },
      };
    case 'custom': {
      let from = startOfDay(opts.customFrom || startOfMonth(y, m));
      let to = endOfDay(opts.customTo || now);
      if (from > to) [from, to] = [startOfDay(to), endOfDay(from)];
      const span = to.getTime() - from.getTime();
      const prevEnd = new Date(from.getTime() - 1);
      return {
        key,
        label: `${formatDay(from, from.getFullYear() !== to.getFullYear())} – ${formatDay(to, true)}`,
        start: from,
        end: to,
        previous: { start: new Date(prevEnd.getTime() - span), end: prevEnd, label: 'previous period' },
      };
    }
    case 'all':
    default: {
      const s = opts.dataStart ? startOfMonth(opts.dataStart.getFullYear(), opts.dataStart.getMonth()) : startOfMonth(y, m - 11);
      const e = opts.dataEnd && opts.dataEnd > now ? endOfMonth(opts.dataEnd.getFullYear(), opts.dataEnd.getMonth()) : endOfMonth(y, m);
      return { key: 'all', label: 'All time', start: s, end: e, previous: null };
    }
  }
};

const inRange = (d: Date | null, start: Date, end: Date) => !!d && d >= start && d <= end;

/* ------------------------------------------------------------------ */
/* Buckets (x-axis)                                                    */
/* ------------------------------------------------------------------ */

export type Bucket = { start: Date; end: Date; label: string; longLabel: string };

/**
 * Picks a granularity that keeps the x-axis legible on a 360dp phone:
 * ≤ 62 days → weekly, ≤ 12 months → monthly, ≤ 12 quarters → quarterly, else yearly.
 */
export type Granularity = 'week' | 'month' | 'quarter' | 'year';

export const granularity = (start: Date, end: Date): Granularity => {
  const days = (end.getTime() - start.getTime()) / 86400000;
  if (days <= 62) return 'week';
  const monthsSpan = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1;
  if (monthsSpan <= 12) return 'month';
  const qStartMonth = Math.floor(start.getMonth() / 3) * 3;
  const quarters = Math.ceil(((end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - qStartMonth + 1) / 3);
  return quarters <= 12 ? 'quarter' : 'year';
};

export const makeBuckets = (start: Date, end: Date): Bucket[] => {
  const g = granularity(start, end);
  const out: Bucket[] = [];
  if (g === 'week') {
    let cur = startOfDay(start);
    while (cur <= end) {
      const next = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 7);
      const bEnd = new Date(Math.min(next.getTime() - 1, end.getTime()));
      out.push({ start: cur, end: bEnd, label: formatDay(cur), longLabel: `${formatDay(cur)} – ${formatDay(bEnd, true)}` });
      cur = next;
    }
    return out;
  }
  const monthsSpan = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1;
  const clampBucket = (s: Date, e: Date) => ({
    start: s < start ? new Date(start.getTime()) : s,
    end: e > end ? new Date(end.getTime()) : e,
  });
  if (g === 'month') {
    for (let i = 0; i < monthsSpan; i++) {
      const s = startOfMonth(start.getFullYear(), start.getMonth() + i);
      const crossesYear = start.getFullYear() !== end.getFullYear();
      const clamped = clampBucket(s, endOfMonth(s.getFullYear(), s.getMonth()));
      out.push({
        start: clamped.start,
        end: clamped.end,
        label: crossesYear && s.getMonth() === 0 ? `Jan ’${String(s.getFullYear()).slice(2)}` : MONTHS_SHORT[s.getMonth()],
        longLabel: `${MONTHS_SHORT[s.getMonth()]} ${s.getFullYear()}`,
      });
    }
    return out;
  }
  const qStart = startOfMonth(start.getFullYear(), Math.floor(start.getMonth() / 3) * 3);
  const quarters = Math.ceil(((end.getFullYear() - qStart.getFullYear()) * 12 + end.getMonth() - qStart.getMonth() + 1) / 3);
  if (g === 'quarter') {
    for (let i = 0; i < quarters; i++) {
      const s = startOfMonth(qStart.getFullYear(), qStart.getMonth() + i * 3);
      const q = Math.floor(s.getMonth() / 3) + 1;
      const clamped = clampBucket(s, endOfMonth(s.getFullYear(), s.getMonth() + 2));
      out.push({
        start: clamped.start,
        end: clamped.end,
        label: `Q${q} ’${String(s.getFullYear()).slice(2)}`,
        longLabel: `Q${q} ${s.getFullYear()}`,
      });
    }
    return out;
  }
  for (let yy = start.getFullYear(); yy <= end.getFullYear(); yy++) {
    const clamped = clampBucket(new Date(yy, 0, 1), new Date(yy, 11, 31, 23, 59, 59, 999));
    out.push({ start: clamped.start, end: clamped.end, label: String(yy), longLabel: String(yy) });
  }
  return out;
};

const bucketIndex = (buckets: Bucket[], d: Date | null) => {
  if (!d) return -1;
  for (let i = 0; i < buckets.length; i++) if (d >= buckets[i].start && d <= buckets[i].end) return i;
  return -1;
};

/* ------------------------------------------------------------------ */
/* Row helpers (web parity)                                            */
/* ------------------------------------------------------------------ */

export const isCancelled = (status?: string | null) => {
  const s = (status || '').toLowerCase();
  return s === 'cancelled' || s === 'quotation';
};
const isExpenseExcluded = (e: AnalyticsExpense, orderStatusMap: Map<string, string>) => {
  if (e.orderStatus && isCancelled(e.orderStatus)) return true;
  if (e.orderId) {
    const st = orderStatusMap.get(e.orderId);
    if (st && isCancelled(st)) return true;
  }
  return false;
};
export const orderDate = (o: AnalyticsOrder) => toDate(o.eventDate) || toDate(o.createdAt);
export const billDate = (o: AnalyticsOrder) => toDate(o.eventDate) || toDate(o.bill?.createdAt) || toDate(o.createdAt);
export const expenseDate = (e: AnalyticsExpense) => toDate(e.paymentDate) || toDate(e.createdAt);

export const categoryLabel = (c: string) => {
  const s = (c || 'other').replace(/[_-]+/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Earliest / latest dated record, used to frame "All time". */
export const dataBounds = (orders: AnalyticsOrder[], expenses: AnalyticsExpense[]) => {
  let min: Date | null = null;
  let max: Date | null = null;
  const visit = (d: Date | null) => {
    if (!d) return;
    if (!min || d < min) min = d;
    if (!max || d > max) max = d;
  };
  orders.forEach((o) => {
    if (isCancelled(o.status)) return;
    visit(orderDate(o));
    if (o.bill) {
      visit(toDate(o.bill.createdAt));
      visit(toDate(o.bill.updatedAt));
      o.bill.payments.forEach((p) => visit(toDate(p.date)));
    }
  });
  expenses.forEach((e) => !isCancelled(e.orderStatus) && visit(expenseDate(e)));
  return { start: min as Date | null, end: max as Date | null };
};

/* ------------------------------------------------------------------ */
/* Summary KPIs                                                        */
/* ------------------------------------------------------------------ */

export type Summary = {
  billed: number;
  collected: number;
  outstanding: number;
  expenses: number;
  paidExpenses: number;
  profit: number;
  margin: number | null; // %, null when nothing billed
  cashProfit: number; // collected − paid expenses (web "Net profit (cash)")
  events: number;
  orderValue: number;
  avgOrderValue: number;
  collectionRate: number | null; // %
};

export const computeSummary = (orders: AnalyticsOrder[], expenses: AnalyticsExpense[], start: Date, end: Date): Summary => {
  let billed = 0;
  let collected = 0;
  let outstanding = 0;
  let events = 0;
  let orderValue = 0;
  orders.forEach((o) => {
    if (isCancelled(o.status)) return;
    if (inRange(orderDate(o), start, end)) {
      events += 1;
      orderValue += o.totalAmount;
    }
    if (o.bill && inRange(billDate(o), start, end)) {
      billed += o.bill.totalAmount;
      collected += o.bill.paidAmount;
      outstanding += Math.max(0, o.bill.totalAmount - o.bill.paidAmount);
    }
  });
  const orderStatusMap = new Map(orders.map((o) => [o.id, o.status]));
  let exp = 0;
  let paidExp = 0;
  expenses.forEach((e) => {
    if (isExpenseExcluded(e, orderStatusMap) || !inRange(expenseDate(e), start, end)) return;
    exp += e.amount;
    paidExp += e.paidAmount;
  });
  const profit = billed - exp;
  return {
    billed,
    collected,
    outstanding,
    expenses: exp,
    paidExpenses: paidExp,
    profit,
    margin: billed > 0 ? (profit / billed) * 100 : null,
    cashProfit: collected - paidExp,
    events,
    orderValue,
    avgOrderValue: events > 0 ? orderValue / events : 0,
    collectionRate: billed > 0 ? (collected / billed) * 100 : null,
  };
};

/** % change; null when there is no meaningful base. */
export const pctChange = (current: number, previous: number): number | null => {
  if (!previous) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
};

/* ------------------------------------------------------------------ */
/* Series                                                              */
/* ------------------------------------------------------------------ */

export type TrendPoint = { label: string; longLabel: string; revenue: number; expenses: number; received: number };

/**
 * Per-bucket revenue (billed, by event date — same as the KPI), expenses (by payment date) and
 * cash received (by the date each payment was recorded in the bill's paymentHistory).
 *
 * paymentHistory is reconciled against bill.paidAmount: if history sums to more than paidAmount
 * (an advance was later reduced) entries are scaled down; any unexplained remainder is placed on
 * the bill's last update (or creation) date.
 */
export const computeTrend = (orders: AnalyticsOrder[], expenses: AnalyticsExpense[], buckets: Bucket[]): TrendPoint[] => {
  const pts: TrendPoint[] = buckets.map((b) => ({ label: b.label, longLabel: b.longLabel, revenue: 0, expenses: 0, received: 0 }));
  orders.forEach((o) => {
    if (isCancelled(o.status) || !o.bill) return;
    const bi = bucketIndex(buckets, billDate(o));
    if (bi >= 0) pts[bi].revenue += o.bill.totalAmount;

    const paid = o.bill.paidAmount;
    if (paid <= 0) return;
    const hist = o.bill.payments;
    const histSum = hist.reduce((s, p) => s + p.amount, 0);
    const scale = histSum > paid ? paid / histSum : 1;
    hist.forEach((p) => {
      const i = bucketIndex(buckets, toDate(p.date));
      if (i >= 0) pts[i].received += p.amount * scale;
    });
    const remainder = paid - histSum * scale;
    if (remainder > 0.5) {
      const i = bucketIndex(buckets, toDate(o.bill.updatedAt) || toDate(o.bill.createdAt));
      if (i >= 0) pts[i].received += remainder;
    }
  });
  const orderStatusMap = new Map(orders.map((o) => [o.id, o.status]));
  expenses.forEach((e) => {
    if (isExpenseExcluded(e, orderStatusMap)) return;
    const i = bucketIndex(buckets, expenseDate(e));
    if (i >= 0) pts[i].expenses += e.amount;
  });
  return pts;
};

export type RankedItem = { key: string; label: string; value: number; count: number; share: number };

/** Expenses by category (amount), largest first. Tail beyond `limit` folds into "Other". */
export const computeExpenseBreakdown = (expenses: AnalyticsExpense[], start: Date, end: Date, limit = 7): RankedItem[] => {
  const map: Record<string, { value: number; count: number }> = {};
  let total = 0;
  expenses.forEach((e) => {
    if (isCancelled(e.orderStatus) || !inRange(expenseDate(e), start, end)) return;
    const k = e.category || 'other';
    map[k] = map[k] || { value: 0, count: 0 };
    map[k].value += e.amount;
    map[k].count += 1;
    total += e.amount;
  });
  const rows = Object.entries(map)
    .map(([key, v]) => ({ key, label: categoryLabel(key), value: v.value, count: v.count, share: total > 0 ? v.value / total : 0 }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);
  if (rows.length <= limit) return rows;
  const head = rows.slice(0, limit - 1);
  const tail = rows.slice(limit - 1);
  const other = tail.reduce(
    (acc, r) => ({ ...acc, value: acc.value + r.value, count: acc.count + r.count, share: acc.share + r.share }),
    { key: '__other', label: `Other (${tail.length})`, value: 0, count: 0, share: 0 }
  );
  return [...head, other];
};

/** Top customers by order value in the period (web "Top customers by revenue"). */
export const computeTopCustomers = (orders: AnalyticsOrder[], start: Date, end: Date, limit = 5): RankedItem[] => {
  const map: Record<string, { label: string; value: number; count: number }> = {};
  let total = 0;
  orders.forEach((o) => {
    if (isCancelled(o.status) || !inRange(orderDate(o), start, end)) return;
    const k = o.customerId || o.customerName;
    map[k] = map[k] || { label: o.customerName, value: 0, count: 0 };
    map[k].value += o.totalAmount;
    map[k].count += 1;
    total += o.totalAmount;
  });
  return Object.entries(map)
    .map(([key, v]) => ({ key, label: v.label, value: v.value, count: v.count, share: total > 0 ? v.value / total : 0 }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
};

/* ------------------------------------------------------------------ */
/* Per-event profitability                                             */
/* ------------------------------------------------------------------ */

export type EventFinancial = {
  id: string;
  title: string;
  customerName: string;
  customerPhone: string;
  serialNumber: number | null;
  status: string;
  date: Date | null;
  members: number;
  revenue: number;
  collected: number;
  balance: number;
  expenses: number;
  profit: number;
  margin: number | null;
  expenseByCategory: RankedItem[];
  expenseCount: number;
};

/**
 * One row per non-cancelled order. Revenue = order.totalAmount and cost = Σ linked expense amounts
 * (web "Order-wise P&L"). In addition to directly linked expenses, the order's share of bulk
 * expenses (bulkAllocations) is counted, matching /api/expenses?orderId=…&includeBulkAllocated=true.
 */
export const computeEventFinancials = (orders: AnalyticsOrder[], expenses: AnalyticsExpense[]): EventFinancial[] => {
  const byOrder: Record<string, { total: number; count: number; cats: Record<string, { value: number; count: number }> }> = {};
  const add = (orderId: string, category: string, amount: number) => {
    const slot = (byOrder[orderId] = byOrder[orderId] || { total: 0, count: 0, cats: {} });
    slot.total += amount;
    slot.count += 1;
    slot.cats[category] = slot.cats[category] || { value: 0, count: 0 };
    slot.cats[category].value += amount;
    slot.cats[category].count += 1;
  };
  expenses.forEach((e) => {
    if (e.isBulkExpense && e.allocations.length > 0) e.allocations.forEach((a) => add(a.orderId, e.category, a.amount));
    else if (e.orderId) add(e.orderId, e.category, e.amount);
  });

  return orders
    .filter((o) => !isCancelled(o.status))
    .map((o) => {
      const exp = byOrder[o.id];
      const expensesTotal = exp?.total || 0;
      const revenue = o.totalAmount;
      const collected = o.bill ? o.bill.paidAmount : o.advancePaid;
      const balance = Math.max(0, revenue - collected);
      const profit = revenue - expensesTotal;
      const cats = exp
        ? Object.entries(exp.cats)
            .map(([key, v]) => ({ key, label: categoryLabel(key), value: v.value, count: v.count, share: expensesTotal > 0 ? v.value / expensesTotal : 0 }))
            .sort((a, b) => b.value - a.value)
        : [];
      return {
        id: o.id,
        title: o.eventName || `Order #${o.serialNumber ?? o.id.slice(-6).toUpperCase()}`,
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        serialNumber: o.serialNumber,
        status: o.status,
        date: orderDate(o),
        members: o.numberOfMembers,
        revenue,
        collected,
        balance,
        expenses: expensesTotal,
        profit,
        margin: revenue > 0 ? (profit / revenue) * 100 : null,
        expenseByCategory: cats,
        expenseCount: exp?.count || 0,
      };
    });
};

/** ₹ with a real minus sign for losses: −₹12,500 (formatINR alone renders ₹-12,500). */
export const formatSignedINR = (v: number) => (v < 0 ? `−${formatINR(-v)}` : formatINR(v));
export const formatSignedINRCompact = (v: number) => (v < 0 ? `−${formatINRCompact(-v)}` : formatINRCompact(v));

export const formatPct = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined || !isFinite(v) ? '—' : `${v.toFixed(digits)}%`;
