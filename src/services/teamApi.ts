import { apiSlice } from './apiSlice';

/* ------------------------------------------------------------------ */
/* Shared constants — mirror the backend validation lists exactly       */
/* ------------------------------------------------------------------ */

/** Workforce roles accepted by POST/PUT /api/workforce and POST /api/workforce/payments. */
export const WORKFORCE_ROLES = ['supervisor', 'chef', 'labours', 'boys', 'transport', 'gas', 'pan', 'store', 'other'] as const;
export type WorkforceRole = (typeof WORKFORCE_ROLES)[number];

/** Payment methods accepted by POST /api/workforce/payments. */
export const WORKFORCE_PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'other', label: 'Other' },
] as const;
export type WorkforcePaymentMethod = (typeof WORKFORCE_PAYMENT_METHODS)[number]['value'];

/** App user roles accepted by /api/users. */
export const APP_USER_ROLES = ['super_admin', 'admin', 'supervisor', 'transport_admin', 'transport'] as const;
export type AppUserRole = (typeof APP_USER_ROLES)[number];

/* ------------------------------------------------------------------ */
/* Types (shapes returned by the Next.js route handlers)               */
/* ------------------------------------------------------------------ */

export interface WorkforceExpense {
  id: string;
  amount: number | string;
  paidAmount?: number | string | null;
  paymentStatus?: 'pending' | 'partial' | 'paid' | string;
  paymentDate?: string | null;
  eventDate?: string | null;
  createdAt?: string;
  recipient?: string | null;
  description?: string | null;
  category?: string | null;
  orderId?: string | null;
  order?: { id: string; eventName?: string | null; eventDate?: string | null; customer?: { name?: string } | null } | null;
}

export interface WorkforceMember {
  id: string;
  name: string;
  role: WorkforceRole | string;
  isActive: boolean;
  createdAt?: string;
  trackingToken?: string | null;
  isTrackingActive?: boolean;
  // Derived by GET /api/workforce (expenses matched to the member by recipient name)
  expenses: WorkforceExpense[];
  totalAmount: number;
  totalPaidAmount: number;
  expenseCount: number;
  pendingExpenses: number;
  partialExpenses: number;
  paidExpenses: number;
  overallPaymentStatus: 'pending' | 'partial' | 'paid';
}

export interface WorkforcePayment {
  id: string;
  amount: number | string;
  role?: string | null;
  paymentMethod: WorkforcePaymentMethod | string;
  notes?: string | null;
  paymentDate: string;
  createdAt?: string;
}

export interface WorkforceOverview {
  workforce: WorkforceMember[];
  workforcePayments: WorkforcePayment[];
  totalWorkforcePayments: number;
}

export interface WorkforceRoleSummary {
  role: string;
  totalDues: number;
  totalPaidFromExpenses: number;
  totalPayments: number;
  totalPaid: number;
  outstanding: number;
  expenseCount: number;
  paymentCount: number;
  expenses: WorkforceExpense[];
  payments: WorkforcePayment[];
}

export interface WorkforceOutstanding {
  events: {
    orderId: string;
    eventName: string;
    eventDate?: string | null;
    customerName?: string | null;
    expenses: WorkforceExpense[];
    totalAmount: number;
  }[];
  roleSummary: WorkforceRoleSummary[];
  totalOutstanding: number;
  totalDues: number;
  totalPaid: number;
  roleOpeningBalances: Record<string, number>;
}

/** Optional period filter for GET /api/workforce/outstanding. month is 0-based (JS Date month). */
export interface WorkforceOutstandingArgs {
  date?: string; // YYYY-MM-DD
  year?: number | 'all';
  month?: number | 'all';
}

export interface RecordWorkforceRolePaymentArgs {
  amount: number;
  role: WorkforceRole | string;
  paymentMethod: WorkforcePaymentMethod | string;
  notes?: string;
  paymentDate?: string; // YYYY-MM-DD
}

export interface AppUser {
  id: string;
  username: string;
  email: string;
  role: AppUserRole | string;
  isActive: boolean;
  hasMobilePin: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface CreateAppUserArgs {
  username: string;
  email: string;
  password: string;
  role: AppUserRole;
  isActive?: boolean;
  /** Exactly 6 digits as a string. Omit for no mobile sign-in. */
  mobilePin?: string;
}

export interface UpdateAppUserArgs {
  id: string;
  username?: string;
  email?: string;
  password?: string;
  role?: AppUserRole;
  isActive?: boolean;
  /** Omit = keep current PIN, null = remove PIN, 6-digit string = set/reset. */
  mobilePin?: string | null;
}

export type AlertSeverity = 'critical' | 'high' | 'medium' | 'low';
export type AlertType = 'low_stock' | 'payment_reminder' | 'upcoming_event' | 'failed_login' | string;

export interface AppAlert {
  id: string;
  type: AlertType;
  title: string;
  message: string;
  severity: AlertSeverity | string;
  entityId?: string;
  entityType?: 'stock' | 'bill' | 'order' | 'login_audit' | string;
  createdAt: string;
  data?: Record<string, any>;
}

export interface AlertsResponse {
  alerts: AppAlert[];
  summary: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    byType: Record<string, number>;
  };
  error?: string;
}

export interface Supervisor {
  id: string;
  name: string;
  email: string;
  phone: string;
  cateringServiceName: string;
  isActive: boolean;
  createdAt?: string;
}

export type SupervisorInput = Omit<Supervisor, 'id' | 'createdAt'>;

/* ------------------------------------------------------------------ */
/* Endpoints                                                           */
/* ------------------------------------------------------------------ */

export const teamApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    /** GET /workforce — members with derived dues, plus all role-level payments. */
    getWorkforceOverview: builder.query<WorkforceOverview, void>({
      query: () => '/workforce',
      providesTags: ['Workforce', 'WorkforcePayment'],
      transformResponse: (res: any): WorkforceOverview => ({
        workforce: Array.isArray(res?.workforce) ? res.workforce : Array.isArray(res) ? res : [],
        workforcePayments: Array.isArray(res?.workforcePayments) ? res.workforcePayments : [],
        totalWorkforcePayments: Number(res?.totalWorkforcePayments || 0),
      }),
    }),

    /** GET /workforce/outstanding — role-level dues, payments and outstanding. */
    getWorkforceOutstanding: builder.query<WorkforceOutstanding, WorkforceOutstandingArgs | void>({
      query: (args) => {
        const params: Record<string, string> = {};
        if (args?.date) params.date = args.date;
        else {
          if (args?.year !== undefined) params.year = String(args.year);
          if (args?.month !== undefined) params.month = String(args.month);
        }
        return { url: '/workforce/outstanding', params };
      },
      providesTags: ['Workforce', 'WorkforcePayment'],
    }),

    /** GET /workforce/payments — every recorded payment, newest first. */
    getWorkforcePaymentHistory: builder.query<WorkforcePayment[], void>({
      query: () => '/workforce/payments',
      providesTags: ['WorkforcePayment'],
      transformResponse: (res: any) => (Array.isArray(res) ? res : []),
    }),

    /** POST /workforce/payments — payments are recorded against a workforce ROLE (not a member id). */
    recordWorkforceRolePayment: builder.mutation<WorkforcePayment, RecordWorkforceRolePaymentArgs>({
      query: (body) => ({ url: '/workforce/payments', method: 'POST', body }),
      invalidatesTags: ['Workforce', 'WorkforcePayment'],
    }),

    /** PUT /workforce/:id — name / role / isActive. */
    updateWorkforceMember: builder.mutation<WorkforceMember, { id: string; name?: string; role?: string; isActive?: boolean }>({
      query: ({ id, ...body }) => ({ url: `/workforce/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Workforce'],
    }),

    /** DELETE /workforce/:id */
    deleteWorkforceMember: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({ url: `/workforce/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Workforce', 'WorkforcePayment'],
    }),

    /** GET /users — transport_admin only receives transport users. */
    getAppUsers: builder.query<AppUser[], void>({
      query: () => '/users',
      providesTags: ['User'],
      transformResponse: (res: any) => (Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : []),
    }),

    /** POST /users */
    createAppUser: builder.mutation<AppUser, CreateAppUserArgs>({
      query: (body) => ({ url: '/users', method: 'POST', body }),
      invalidatesTags: ['User'],
    }),

    /** PUT /users/:id */
    updateAppUser: builder.mutation<AppUser, UpdateAppUserArgs>({
      query: ({ id, ...body }) => ({ url: `/users/${id}`, method: 'PUT', body }),
      invalidatesTags: ['User'],
    }),

    /** DELETE /users/:id */
    deleteAppUser: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({ url: `/users/${id}`, method: 'DELETE' }),
      invalidatesTags: ['User'],
    }),

    /** GET /alerts — computed on every request (no persistence / read state on the backend). */
    getAlerts: builder.query<AlertsResponse, void>({
      query: () => '/alerts',
      providesTags: ['Alert'],
      transformResponse: (res: any): AlertsResponse => ({
        alerts: Array.isArray(res?.alerts) ? res.alerts : [],
        summary: res?.summary || { total: 0, critical: 0, high: 0, medium: 0, low: 0, byType: {} },
        error: res?.error,
      }),
    }),

    /** POST /supervisors — all of name, email, phone, cateringServiceName required. */
    createSupervisor: builder.mutation<Supervisor, SupervisorInput>({
      query: (body) => ({ url: '/supervisors', method: 'POST', body }),
      invalidatesTags: ['Supervisor'],
    }),

    /** PUT /supervisors/:id — full replace (same required fields as create). */
    updateSupervisor: builder.mutation<Supervisor, SupervisorInput & { id: string }>({
      query: ({ id, ...body }) => ({ url: `/supervisors/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Supervisor'],
    }),
  }),
});

export const {
  useGetWorkforceOverviewQuery,
  useGetWorkforceOutstandingQuery,
  useGetWorkforcePaymentHistoryQuery,
  useRecordWorkforceRolePaymentMutation,
  useUpdateWorkforceMemberMutation,
  useDeleteWorkforceMemberMutation,
  useGetAppUsersQuery,
  useCreateAppUserMutation,
  useUpdateAppUserMutation,
  useDeleteAppUserMutation,
  useGetAlertsQuery,
  useCreateSupervisorMutation,
  useUpdateSupervisorMutation,
} = teamApi;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Extracts the backend's `{ error }` message (plus `details` when present) from an RTK Query error. */
export const getApiErrorMessage = (err: any, fallback = 'Something went wrong. Please try again.'): string => {
  const data = err?.data;
  if (data && typeof data === 'object') {
    const base = data.error || data.message;
    if (base) {
      const details = Array.isArray(data.details) ? data.details.join(', ') : '';
      return details ? `${base}: ${details}` : String(base);
    }
  }
  if (err?.status === 'FETCH_ERROR') return 'No connection. Check your internet and try again.';
  if (err?.status === 'PARSING_ERROR') return 'The server sent an unexpected response.';
  return err?.message || fallback;
};

/** Local YYYY-MM-DD (not UTC) — matches the web app's getLocalISODate. */
export const toLocalISODate = (d: Date = new Date()) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
