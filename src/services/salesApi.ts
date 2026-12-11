import { apiSlice } from './apiSlice';

/**
 * Sales pipeline: website enquiries + quotations.
 *
 * Backend (Next.js, read-only):
 *  - GET  /api/enquiry        → Enquiry[] (newest first). The Enquiry model has no status / notes
 *                               columns and there is no PUT/PATCH/DELETE route.
 *  - GET  /api/orders         → Order[] (all statuses). Quotations are orders with status 'quotation'
 *                               (enum OrderStatus: quotation | pending | in_progress | completed | cancelled).
 *  - PUT  /api/orders/:id     → body { status } (exactly one key) takes the status-only branch: updates the
 *                               status and creates the bill for pending/in_progress/completed.
 *                               Returns { order, bill, _billCreated, _billId, _billStatus }.
 */

export interface Enquiry {
  id: string;
  name: string;
  phone: string;
  email: string;
  subject: string;
  message: string;
  /** Normalised hostname of the submitting site (e.g. "skccaterers.in") or a free-form source, or "unknown". */
  source: string;
  createdAt: string;
}

export interface QuotationMealSession {
  date?: string;
  time?: string;
  menuType?: string;
  eventName?: string;
  numberOfMembers?: number | string;
  numberOfPlates?: number | string;
  amount?: number;
  [key: string]: any;
}

export interface QuotationOrder {
  id: string;
  serialNumber?: number;
  status: string;
  customerId: string;
  customer?: { id: string; name: string; phone: string; email?: string; address?: string } | null;
  eventName?: string | null;
  eventType?: string | null;
  eventDate?: string | null;
  venue?: string | null;
  orderType?: string | null;
  totalAmount: number | string;
  advancePaid?: number | string;
  remainingAmount?: number | string;
  numberOfMembers?: number | null;
  mealTypeAmounts?: Record<string, QuotationMealSession | number> | null;
  items: any[];
  createdAt: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface ConfirmQuotationResponse {
  order: QuotationOrder;
  bill: any | null;
  _billCreated?: boolean;
  _billId?: string;
  _billStatus?: string;
}

const asArray = (response: any) => {
  const data = response?.data ?? response;
  return Array.isArray(data) ? data : [];
};

const time = (value?: string | null) => {
  const t = value ? new Date(value).getTime() : NaN;
  return isNaN(t) ? 0 : t;
};

export const salesApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    listEnquiries: builder.query<Enquiry[], void>({
      query: () => 'enquiry',
      providesTags: ['Enquiry'],
      transformResponse: (response: any) =>
        (asArray(response) as Enquiry[]).sort((a, b) => time(b.createdAt) - time(a.createdAt)),
    }),

    listQuotations: builder.query<QuotationOrder[], void>({
      // Same source the web Quotations page uses: all orders, filtered client-side.
      query: () => 'orders',
      // 'Order' so any order mutation elsewhere in the app refreshes this list too.
      providesTags: ['Quotation', 'Order'],
      transformResponse: (response: any) =>
        (asArray(response) as QuotationOrder[])
          .filter((o) => String(o?.status || '').toLowerCase() === 'quotation')
          .sort((a, b) => time(b.createdAt) - time(a.createdAt)),
    }),

    /** Converts a quotation into a confirmed order — identical call to the web's "Convert to Confirmed Order". */
    confirmQuotation: builder.mutation<ConfirmQuotationResponse, string>({
      query: (id) => ({
        url: `orders/${id}`,
        method: 'PUT',
        body: { status: 'pending' },
      }),
      invalidatesTags: (_result, _error, id) => [{ type: 'Order', id }, 'Order', 'Quotation'],
    }),
  }),
});

export const { useListEnquiriesQuery, useListQuotationsQuery, useConfirmQuotationMutation } = salesApi;
