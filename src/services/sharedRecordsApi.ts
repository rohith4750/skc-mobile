import { apiSlice } from './apiSlice';

/** Records shared by every phone: vessel dispatches, client feedback, menu packages and prep ticks. */

export type VesselStatus = 'out' | 'returned' | 'missing';

export type VesselDispatch = {
  id: string;
  eventLabel: string;
  venue: string;
  orderId?: string | null;
  date: string;
  itemName: string;
  qtySent: number;
  qtyReturned: number;
  status: VesselStatus;
  note?: string | null;
};

export type FeedbackEntry = {
  id: string;
  orderId?: string | null;
  clientName: string;
  eventName: string;
  rating: number;
  highlight: string;
  improve: string;
  referralSource?: string | null;
  createdAt: string;
};

export type CateringPackage = {
  id: string;
  name: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snacks' | 'hi-tea';
  ratePerPlate: number;
  minGuests: number;
  description: string;
  menuItemIds: string[];
  createdAt: string;
};

export type DeviceRecordKind = 'vessels' | 'feedback' | 'packages' | 'prep';

const TAG_FOR_KIND = { vessels: 'Vessel', feedback: 'Feedback', packages: 'Package', prep: 'PrepTick' } as const;

const toList = (response: any) => {
  const data = response?.data ?? response;
  return Array.isArray(data) ? data : [];
};

/** The server's own message when it sent one, e.g. "This package was deleted". */
export const saveErrorText = (err: any, fallback: string): string =>
  err?.status === 'FETCH_ERROR' ? 'No internet connection. Nothing was saved.' : err?.data?.error || fallback;

export const sharedRecordsApi = apiSlice.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getVesselDispatches: builder.query<VesselDispatch[], void>({
      query: () => 'vessel-dispatches',
      providesTags: ['Vessel'],
      transformResponse: toList,
    }),
    addVesselDispatch: builder.mutation<VesselDispatch, Partial<VesselDispatch>>({
      query: (body) => ({ url: 'vessel-dispatches', method: 'POST', body }),
      invalidatesTags: ['Vessel'],
    }),
    setVesselStatus: builder.mutation<VesselDispatch, { id: string; status: VesselStatus }>({
      query: ({ id, status }) => ({ url: `vessel-dispatches/${id}`, method: 'PATCH', body: { status } }),
      invalidatesTags: ['Vessel'],
    }),
    deleteVesselDispatch: builder.mutation<void, string>({
      query: (id) => ({ url: `vessel-dispatches/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Vessel'],
    }),

    getFeedback: builder.query<FeedbackEntry[], void>({
      query: () => 'feedback',
      providesTags: ['Feedback'],
      transformResponse: toList,
    }),
    addFeedback: builder.mutation<FeedbackEntry, Partial<FeedbackEntry>>({
      query: (body) => ({ url: 'feedback', method: 'POST', body }),
      invalidatesTags: ['Feedback'],
    }),
    deleteFeedback: builder.mutation<void, string>({
      query: (id) => ({ url: `feedback/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Feedback'],
    }),

    getPackages: builder.query<CateringPackage[], void>({
      query: () => 'packages',
      providesTags: ['Package'],
      transformResponse: toList,
    }),
    /** Creates a package, or updates it when an id is given. */
    savePackage: builder.mutation<CateringPackage, Omit<CateringPackage, 'id' | 'createdAt'> & { id?: string }>({
      query: ({ id, ...body }) => ({ url: id ? `packages/${id}` : 'packages', method: id ? 'PUT' : 'POST', body }),
      invalidatesTags: ['Package'],
    }),
    deletePackage: builder.mutation<void, string>({
      query: (id) => ({ url: `packages/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Package'],
    }),

    /** Keys of the dishes ticked as ready on a day (YYYY-MM-DD) */
    getPrepTicks: builder.query<string[], string>({
      query: (dateKey) => `kitchen-prep-ticks?date=${dateKey}`,
      providesTags: ['PrepTick'],
      transformResponse: toList,
    }),
    setPrepTick: builder.mutation<void, { dateKey: string; itemKey: string; done: boolean }>({
      query: (body) => ({ url: 'kitchen-prep-ticks', method: 'PUT', body }),
      invalidatesTags: ['PrepTick'],
      // Show the tick at once, and take it back if the server could not save it
      async onQueryStarted({ dateKey, itemKey, done }, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          sharedRecordsApi.util.updateQueryData('getPrepTicks', dateKey, (keys) => {
            const others = keys.filter((k) => k !== itemKey);
            return done ? [...others, itemKey] : others;
          })
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),

    /** Carries over records that older app versions kept on this phone only. */
    importDeviceRecords: builder.mutation<{ saved: number; rejected: number }, { kind: DeviceRecordKind; records: object[] }>({
      query: (body) => ({ url: 'device-import', method: 'POST', body }),
      invalidatesTags: (_result, _error, { kind }) => [TAG_FOR_KIND[kind]],
    }),
  }),
});

export const {
  useGetVesselDispatchesQuery,
  useAddVesselDispatchMutation,
  useSetVesselStatusMutation,
  useDeleteVesselDispatchMutation,
  useGetFeedbackQuery,
  useAddFeedbackMutation,
  useDeleteFeedbackMutation,
  useGetPackagesQuery,
  useSavePackageMutation,
  useDeletePackageMutation,
  useGetPrepTicksQuery,
  useSetPrepTickMutation,
  useImportDeviceRecordsMutation,
} = sharedRecordsApi;
