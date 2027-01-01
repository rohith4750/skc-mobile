import { apiSlice } from './apiSlice';
import { Order } from '../types';

export const orderApi = apiSlice.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getOrders: builder.query<Order[], void>({
      query: () => 'orders',
      providesTags: ['Order'],
      transformResponse: (response: any) => {
        const data = response.data || response;
        return Array.isArray(data) ? data : [];
      },
    }),
    getOrderById: builder.query<Order, string>({
      query: (id) => `orders/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Order', id }],
    }),
    updateOrderStatus: builder.mutation<Order, { id: string; status: string }>({
      query: ({ id, status }) => ({
        url: `orders/${id}`,
        method: 'PUT',
        body: { status },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Order', id },
        'Order',
        'KitchenPrep',
        'Alert',
      ],
    }),
    createOrder: builder.mutation<Order, any>({
      query: (newOrder) => ({
        url: 'orders',
        method: 'POST',
        body: newOrder,
      }),
      invalidatesTags: ['Order', 'KitchenPrep', 'Alert'],
    }),
    updateOrder: builder.mutation<Order, { id: string; [key: string]: any }>({
      query: ({ id, ...patch }) => ({
        url: `orders/${id}`,
        method: 'PUT',
        body: patch,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Order', id },
        'Order',
        'KitchenPrep',
        'Alert',
      ],
    }),
    deleteOrder: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `orders/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Order', 'KitchenPrep', 'Alert'],
    }),
    sendOrderEmail: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `orders/${id}/send-email`,
        method: 'POST',
      }),
    }),
  }),
});

export const {
  useGetOrdersQuery,
  useGetOrderByIdQuery,
  useUpdateOrderStatusMutation,
  useCreateOrderMutation,
  useUpdateOrderMutation,
  useDeleteOrderMutation,
  useSendOrderEmailMutation,
} = orderApi;
