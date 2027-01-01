import { apiSlice } from './apiSlice';

/**
 * Analytics data layer.
 *
 * The backend has no single "analytics" endpoint that covers revenue, collections, expenses by
 * category and per-event profit (the web analytics page computes all of it client-side from
 * /api/orders, /api/bills and /api/expenses). We do the same: fetch orders (each carries its
 * one-to-one `bill`, incl. paymentHistory) and expenses once, normalise them into lean records,
 * and derive everything in `src/utils/analyticsMath.ts`.
 *
 * Responses are slimmed in `transformResponse` so the (large) order payload with menu items is
 * not kept in the store.
 */

export type AnalyticsPayment = { amount: number; date: string };

export type AnalyticsBill = {
  id: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: string;
  createdAt: string | null;
  updatedAt: string | null;
  payments: AnalyticsPayment[];
};

export type AnalyticsOrder = {
  id: string;
  serialNumber: number | null;
  status: string; // lower-case: pending | in_progress | completed | cancelled | quotation ...
  eventName: string | null;
  eventDate: string | null;
  createdAt: string | null;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  totalAmount: number;
  advancePaid: number;
  remainingAmount: number;
  numberOfMembers: number;
  bill: AnalyticsBill | null;
};

export type AnalyticsExpenseAllocation = { orderId: string; amount: number };

export type AnalyticsExpense = {
  id: string;
  orderId: string | null;
  orderStatus: string | null;
  category: string;
  amount: number;
  paidAmount: number;
  paymentStatus: string;
  paymentDate: string | null;
  createdAt: string | null;
  recipient: string | null;
  description: string | null;
  isBulkExpense: boolean;
  allocations: AnalyticsExpenseAllocation[];
};

const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v));
const unwrap = (response: any): any[] => {
  const data = response?.data ?? response;
  return Array.isArray(data) ? data : [];
};

const toBill = (b: any): AnalyticsBill | null => {
  if (!b || typeof b !== 'object') return null;
  const history = Array.isArray(b.paymentHistory) ? b.paymentHistory : [];
  return {
    id: String(b.id ?? ''),
    totalAmount: num(b.totalAmount),
    paidAmount: num(b.paidAmount),
    remainingAmount: num(b.remainingAmount),
    status: String(b.status || 'pending').toLowerCase(),
    createdAt: str(b.createdAt),
    updatedAt: str(b.updatedAt),
    payments: history
      .map((e: any) => ({ amount: num(e?.amount), date: str(e?.date) || '' }))
      .filter((e: AnalyticsPayment) => {
        if (e.amount <= 0 || !e.date) return false;
        return !isNaN(new Date(e.date).getTime());
      }),
  };
};

const toOrder = (o: any): AnalyticsOrder => ({
  id: String(o.id),
  serialNumber: o.serialNumber != null ? num(o.serialNumber) : null,
  status: String(o.status || '').toLowerCase(),
  eventName: str(o.eventName),
  eventDate: str(o.eventDate),
  createdAt: str(o.createdAt),
  customerId: str(o.customer?.id ?? o.customerId),
  customerName: o.customer?.name || 'Unknown customer',
  customerPhone: o.customer?.phone || '',
  totalAmount: num(o.totalAmount),
  advancePaid: num(o.advancePaid),
  remainingAmount: num(o.remainingAmount),
  numberOfMembers: Math.max(0, Math.round(num(o.numberOfMembers))),
  bill: toBill(o.bill),
});

const toExpense = (e: any): AnalyticsExpense => {
  const amount = num(e.amount);
  const paymentStatus = String(e.paymentStatus || 'pending').toLowerCase();
  const hasExplicitPaid = e.paidAmount !== null && e.paidAmount !== undefined && e.paidAmount !== '';
  return {
    id: String(e.id),
    orderId: str(e.orderId),
    orderStatus: e.order?.status ? String(e.order.status).toLowerCase() : null,
    category: String(e.category || 'other').toLowerCase(),
    amount,
    paidAmount: hasExplicitPaid ? num(e.paidAmount) : paymentStatus === 'paid' ? amount : 0,
    paymentStatus,
    paymentDate: str(e.paymentDate),
    createdAt: str(e.createdAt),
    recipient: str(e.recipient),
    description: str(e.description),
    isBulkExpense: !!e.isBulkExpense,
    allocations: Array.isArray(e.bulkAllocations)
      ? e.bulkAllocations
          .filter((a: any) => a && a.orderId)
          .map((a: any) => ({ orderId: String(a.orderId), amount: num(a.amount) }))
      : [],
  };
};

export const analyticsApi = apiSlice.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    /** GET /api/orders → every order with customer + bill (incl. paymentHistory). */
    getAnalyticsOrders: builder.query<AnalyticsOrder[], void>({
      query: () => 'orders',
      keepUnusedDataFor: 300,
      providesTags: ['Order', 'Analytics'],
      transformResponse: (response: any) => unwrap(response).filter((o) => o && o.id).map(toOrder),
    }),
    /** GET /api/expenses → every expense with its order (status) and bulk allocations. */
    getAnalyticsExpenses: builder.query<AnalyticsExpense[], void>({
      query: () => 'expenses',
      keepUnusedDataFor: 300,
      providesTags: ['Expense', 'Analytics'],
      transformResponse: (response: any) => unwrap(response).filter((e) => e && e.id).map(toExpense),
    }),
  }),
});

export const { useGetAnalyticsOrdersQuery, useGetAnalyticsExpensesQuery } = analyticsApi;

/** Convenience hook: both datasets with combined loading / error / refetch state. */
export const useAnalyticsData = () => {
  const ordersQ = useGetAnalyticsOrdersQuery(undefined, { refetchOnMountOrArgChange: 120 });
  const expensesQ = useGetAnalyticsExpensesQuery(undefined, { refetchOnMountOrArgChange: 120 });
  return {
    orders: ordersQ.data,
    expenses: expensesQ.data,
    isLoading: ordersQ.isLoading || expensesQ.isLoading,
    isFetching: ordersQ.isFetching || expensesQ.isFetching,
    isError: ordersQ.isError || expensesQ.isError,
    refetch: () => {
      ordersQ.refetch();
      expensesQ.refetch();
    },
  };
};
