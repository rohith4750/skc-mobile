import { apiSlice } from './apiSlice';

export type PosterAgentRequest = {
  prompt: string;
  theme?: 'ivory' | 'maroon' | 'champagne';
};

export type PosterAgentResponse = {
  eyebrow?: string;
  headline?: string;
  highlight?: string;
  message?: string;
  theme?: 'ivory' | 'maroon' | 'champagne';
  backgroundDataUri?: string | null;
};

export type ChatAgentRequest = {
  message: string;
  history?: { role: 'user' | 'assistant'; text: string }[];
  context?: {
    role?: string;
    username?: string;
    summary?: string;
  };
};

export type ChatAgentResponse = {
  reply: string;
  suggestedScreen?: 'Bills' | 'KitchenPrep' | 'Analytics' | 'Customers' | 'IngredientCalc' | 'Alerts' | 'PosterStudio' | 'Orders';
};

export type ScanMode = 'auto' | 'hall_expense' | 'order' | 'menu';

export type ScannedExpenseDraft = {
  vendor?: string;
  category?: string;
  amount: number;
  date?: string;
  description?: string;
  items?: { name: string; qty?: number; amount?: number }[];
};

export type ScannedOrderDraft = {
  customerName?: string;
  eventName?: string;
  eventDate?: string;
  venue?: string;
  guests?: number;
  dishes?: string[];
  notes?: string;
};

export type ScannedMenuDish = {
  name: string;
  nameTelugu?: string;
  price?: number | null;
  type?: string[];
  unit?: string;
  description?: string;
};

export type ScanAgentRequest = {
  imageBase64: string;
  mimeType: string;
  mode: ScanMode;
  prompt?: string;
  context?: {
    role?: string;
    username?: string;
    summary?: string;
  };
};

export type ScanAgentResponse = {
  reply: string;
  detectedMode?: Exclude<ScanMode, 'auto'>;
  expense?: ScannedExpenseDraft;
  order?: ScannedOrderDraft;
  menuItems?: ScannedMenuDish[];
  suggestedScreen?: ChatAgentResponse['suggestedScreen'];
};

export type ReadHandwritingRequest = { imageBase64: string };

/** One line per handwritten menu item, in English letters. Doubtful words end with "(?)". Empty if nothing was readable. */
export type ReadHandwritingResponse = { text: string };

export const agentApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    generatePoster: builder.mutation<PosterAgentResponse, PosterAgentRequest>({
      query: (body) => ({
        url: 'agent/poster',
        method: 'POST',
        body,
      }),
    }),
    askAgent: builder.mutation<ChatAgentResponse, ChatAgentRequest>({
      query: (body) => ({
        url: 'agent/chat',
        method: 'POST',
        body,
      }),
    }),
    scanImage: builder.mutation<ScanAgentResponse, ScanAgentRequest>({
      query: (body) => ({
        url: 'agent/scan',
        method: 'POST',
        body,
      }),
    }),
    readHandwriting: builder.mutation<ReadHandwritingResponse, ReadHandwritingRequest>({
      query: (body) => ({
        url: 'agent/handwriting',
        method: 'POST',
        body,
        // The server gives up within 60s; wait slightly longer so its own message reaches the user.
        timeout: 65000,
      }),
    }),
  }),
});

export const { useGeneratePosterMutation, useAskAgentMutation, useScanImageMutation, useReadHandwritingMutation } = agentApi;
