import { useMemo } from 'react';
import { apiSlice } from './apiSlice';
import { useGetOrdersQuery } from './orderApi';
import { buildCalendarEntries, buildPrepSheet } from '../components/events/eventUtils';

/* ------------------------------------------------------------------ */
/* Server prep list — GET /api/reports/prep-list?date=YYYY-MM-DD       */
/* (exact shape returned by the web KDS page)                          */
/* ------------------------------------------------------------------ */

export interface ServerPrepOrder {
  orderId: string;
  serialNumber: number;
  customerName: string;
  eventDate: string | null;
  quantity: number;
  /** OrderItem.mealType — the session key inside order.mealTypeAmounts */
  mealType: string | null;
  customization: string | null;
  numberOfMembers: number | null;
}

export interface ServerPrepItem {
  menuItem: {
    id: string;
    name: string;
    nameTelugu?: string | null;
    type: string[];
    price: number | null;
    unit: string | null;
  };
  totalQuantity: number;
  orders: ServerPrepOrder[];
}

export const eventsApi = apiSlice.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    /**
     * Web KDS aggregation. Note the backend filters on the order's first `eventDate` only, so
     * later days of multi-day orders are missed — the screens use the session-aware
     * `useKitchenPrep` below instead; this endpoint is kept for parity/other consumers.
     */
    getKitchenPrepList: builder.query<ServerPrepItem[], string | void>({
      query: (date) => (date ? `reports/prep-list?date=${encodeURIComponent(date)}` : 'reports/prep-list'),
      transformResponse: (response: any) => {
        const data = response?.data ?? response;
        return Array.isArray(data) ? data : [];
      },
      providesTags: (_result, _error, date) => [{ type: 'KitchenPrep', id: date || 'ALL' }, 'Order', 'Product'],
    }),
  }),
});

export const { useGetKitchenPrepListQuery } = eventsApi;

/* ------------------------------------------------------------------ */
/* Derived hooks — reuse the shared GET /api/orders cache              */
/* ------------------------------------------------------------------ */

/** Calendar entries (one per order per catered day) derived from GET /api/orders. */
export const useEventCalendar = () => {
  const query = useGetOrdersQuery(undefined, { refetchOnMountOrArgChange: 60 });
  const entries = useMemo(() => buildCalendarEntries(query.data || []), [query.data]);
  return { ...query, entries };
};

/** Session-aware kitchen prep sheet for one day, derived from GET /api/orders. */
export const useKitchenPrep = (dateKey: string, includeQuotations: boolean) => {
  const query = useGetOrdersQuery(undefined, { refetchOnMountOrArgChange: 60 });
  const sheet = useMemo(
    () => buildPrepSheet(query.data || [], dateKey, { includeQuotations }),
    [query.data, dateKey, includeQuotations]
  );
  return { ...query, sheet };
};
