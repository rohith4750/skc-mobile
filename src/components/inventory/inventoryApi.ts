import { apiSlice } from '../../services/apiSlice';

/**
 * Vessels / hardware inventory (GET /api/inventory). Kept next to the inventory UI because
 * src/services is shared; it shares the 'Material' tag so pull-to-refresh and stock
 * mutations refresh it alongside raw stock.
 */
export const vesselInventoryApi = apiSlice.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getVesselInventory: builder.query<any[], void>({
      query: () => '/inventory',
      providesTags: ['Material'],
      transformResponse: (response: any) => {
        const data = response?.data || response;
        return Array.isArray(data) ? data : [];
      },
    }),
  }),
});

export const { useGetVesselInventoryQuery } = vesselInventoryApi;
