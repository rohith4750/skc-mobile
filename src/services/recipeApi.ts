import { apiSlice } from './apiSlice';

/** One raw material of one dish. Decimals arrive as numbers or strings depending on the server. */
export type RecipeRow = {
  menuItemId: string;
  stockId: string;
  /** Quantity for 100 plates, in the stock item's unit */
  quantityPer100: number | string;
  stock?: { name: string; unit: string };
};

export type RecipeSuggestion = {
  /** Already in the inventory */
  ingredients: { stockId: string; name: string; unit: string; quantityPer100: number }[];
  /** Not in the inventory yet */
  missing: { name: string; category: string; unit: string; quantityPer100: number }[];
};

export const recipeApi = apiSlice.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getRecipes: builder.query<RecipeRow[], void>({
      query: () => 'recipes',
      providesTags: ['Recipe'],
      transformResponse: (response: any) => {
        const data = response?.data ?? response;
        return Array.isArray(data) ? data : [];
      },
    }),
    /** Replaces the dish's whole recipe; an empty list removes it. */
    saveRecipe: builder.mutation<RecipeRow[], { menuItemId: string; ingredients: { stockId: string; quantityPer100: number }[] }>({
      query: ({ menuItemId, ingredients }) => ({
        url: `recipes/${menuItemId}`,
        method: 'PUT',
        body: { ingredients },
      }),
      invalidatesTags: ['Recipe'],
    }),
    /** AI draft for 100 plates. Saves nothing. */
    suggestRecipe: builder.mutation<RecipeSuggestion, { name: string; nameTelugu?: string; description?: string }>({
      query: (body) => ({
        url: 'agent/recipe',
        method: 'POST',
        body,
        // The server gives up within 60s; wait slightly longer so its own message reaches the user.
        timeout: 65000,
      }),
    }),
  }),
});

export const { useGetRecipesQuery, useSaveRecipeMutation, useSuggestRecipeMutation } = recipeApi;
