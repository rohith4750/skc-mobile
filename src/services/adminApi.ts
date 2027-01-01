import { apiSlice } from './apiSlice';

const toArray = (response: any): any[] => {
  const data = response?.data ?? response;
  return Array.isArray(data) ? data : [];
};

export const adminApi = apiSlice.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getBills: builder.query<any[], void>({
      query: () => '/bills',
      providesTags: ['Order'], // Bills are often derived from orders
      transformResponse: toArray,
    }),
    getExpenses: builder.query<any[], void>({
      query: () => '/expenses',
      providesTags: ['Expense'],
      transformResponse: toArray,
    }),
    getMaterials: builder.query<any[], void>({
      query: () => '/stock', // Materials currently share the stock endpoint
      providesTags: ['Material'],
      transformResponse: toArray,
    }),
    getSupervisors: builder.query<any[], void>({
      query: () => '/supervisors',
      providesTags: ['Supervisor'],
      transformResponse: toArray,
    }),
    getWorkforce: builder.query<any[], void>({
      query: () => '/workforce',
      providesTags: ['Workforce' as any],
      transformResponse: (response: any) => {
        // The API returns { workforce: [...] }
        const data = response?.workforce ?? response?.data ?? response;
        return Array.isArray(data) ? data : [];
      },
    }),
    deleteExpense: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `/expenses/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Expense'],
    }),
    deleteSupervisor: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `/supervisors/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Supervisor'],
    }),
    getCustomers: builder.query<any[], void>({
      query: () => '/customers',
      providesTags: ['Customer'],
      transformResponse: toArray,
    }),
    createCustomer: builder.mutation<any, any>({
      query: (newCustomer) => ({
        url: '/customers',
        method: 'POST',
        body: newCustomer,
      }),
      invalidatesTags: ['Customer'],
    }),
    updateCustomer: builder.mutation<any, { id: string; body?: any; [key: string]: any }>({
      query: ({ id, body, ...patch }) => ({
        url: `/customers/${id}`,
        method: 'PUT',
        body: body && typeof body === 'object' ? body : patch,
      }),
      invalidatesTags: ['Customer'],
    }),
    deleteCustomer: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `/customers/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Customer'],
    }),
    createExpense: builder.mutation<any, any>({
      query: (newExpense) => ({
        url: '/expenses',
        method: 'POST',
        body: newExpense,
      }),
      invalidatesTags: ['Expense'],
    }),
    createWorkforce: builder.mutation<any, any>({
      query: (newMember) => ({
        url: '/workforce',
        method: 'POST',
        body: newMember,
      }),
      invalidatesTags: ['Workforce' as any],
    }),
    // Matches POST /api/workforce/payments (payments are per role; there is no member id)
    recordWorkforcePayment: builder.mutation<any, { amount: number; role: string; paymentMethod: string; notes?: string; paymentDate?: string }>({
      query: (payment) => ({
        url: '/workforce/payments',
        method: 'POST',
        body: payment,
      }),
      invalidatesTags: ['Workforce', 'WorkforcePayment'],
    }),
    createStockItem: builder.mutation<any, any>({
      query: (newItem) => ({
        url: '/stock',
        method: 'POST',
        body: newItem,
      }),
      invalidatesTags: ['Stock', 'Material'],
    }),
    // Backend accepts lowercase 'in' | 'out' only
    recordStockTransaction: builder.mutation<any, { id: string; type: 'in' | 'out'; quantity: number; price?: number }>({
      query: ({ id, ...body }) => ({
        url: `/stock/${id}/transactions`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Stock', 'Material'],
    }),
    updateStockPrice: builder.mutation<any, { id: string; price: number }>({
      query: ({ id, price }) => ({
        url: `/stock/${id}`,
        method: 'PUT',
        body: { price },
      }),
      invalidatesTags: ['Stock', 'Material'],
    }),
    getBillById: builder.query<any, string>({
      query: (id) => `/bills/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Order', id }],
    }),
    updateExpense: builder.mutation<any, { id: string; [key: string]: any }>({
      query: ({ id, ...body }) => ({
        url: `/expenses/${id}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: ['Expense'],
    }),
  }),
});

export const {
  useGetBillsQuery,
  useGetExpensesQuery,
  useGetMaterialsQuery,
  useGetSupervisorsQuery,
  useGetWorkforceQuery,
  useDeleteExpenseMutation,
  useDeleteSupervisorMutation,
  useGetCustomersQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
  useDeleteCustomerMutation,
  useCreateExpenseMutation,
  useUpdateExpenseMutation,
  useCreateWorkforceMutation,
  useRecordWorkforcePaymentMutation,
  useCreateStockItemMutation,
  useRecordStockTransactionMutation,
  useUpdateStockPriceMutation,
  useGetBillByIdQuery,
} = adminApi;
