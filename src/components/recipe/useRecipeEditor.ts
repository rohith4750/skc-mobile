import { useCallback, useEffect, useMemo, useState } from 'react';
import { useGetRecipesQuery, useSaveRecipeMutation } from '../../services/recipeApi';

/** One line of the recipe form. `qty` is the typed text, for 100 plates. */
export type RecipeLine = { stockId: string; name: string; unit: string; qty: string };

const isValidQty = (qty: string) => {
  const n = Number(qty);
  return qty.trim() !== '' && Number.isFinite(n) && n >= 0.001 && n < 1_000_000;
};

/**
 * Recipe state for the dish form. The recipe is saved separately from the dish, and only when it was
 * changed here, so a recipe that failed to load can never be overwritten with an empty one.
 */
export const useRecipeEditor = (menuItemId?: string) => {
  const { data, isLoading, isFetching, isError, refetch } = useGetRecipesQuery(undefined, { refetchOnMountOrArgChange: true });
  const [saveRecipe, { isLoading: isSaving }] = useSaveRecipeMutation();
  const [lines, setLines] = useState<RecipeLine[]>([]);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!data || dirty) return;
    setLines(
      data
        .filter((r) => !!menuItemId && r.menuItemId === menuItemId)
        .map((r) => ({
          stockId: r.stockId,
          name: r.stock?.name || 'Material',
          unit: r.stock?.unit || '',
          qty: String(Number(r.quantityPer100)),
        }))
    );
  }, [data, dirty, menuItemId]);

  const change = useCallback((update: (prev: RecipeLine[]) => RecipeLine[]) => {
    setDirty(true);
    setLines(update);
  }, []);

  const invalidLine = useMemo(() => lines.find((l) => !isValidQty(l.qty)), [lines]);

  const save = useCallback(
    async (id: string) => {
      if (!dirty) return;
      await saveRecipe({
        menuItemId: id,
        ingredients: lines.map((l) => ({ stockId: l.stockId, quantityPer100: Number(l.qty) })),
      }).unwrap();
      setDirty(false);
    },
    [dirty, lines, saveRecipe]
  );

  return {
    lines,
    change,
    dirty,
    /** First line with a missing or wrong quantity; only blocks saving when the recipe was changed */
    invalidLine: dirty ? invalidLine : undefined,
    save,
    isSaving,
    isLoading: isLoading || (isFetching && !data),
    isError: isError && !data,
    refetch,
  };
};

export type RecipeEditor = ReturnType<typeof useRecipeEditor>;
