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
  }),
});

export const { useGeneratePosterMutation, useAskAgentMutation } = agentApi;
