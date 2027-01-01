import { useCallback, useMemo } from 'react';
import { useGetMaterialsQuery } from '../../services/adminApi';
import { useGetOrdersQuery } from '../../services/orderApi';
import { useGetRecipesQuery } from '../../services/recipeApi';
import { groupRecipes, planForDates, planForOrder } from '../../utils/materialPlan';
import { todayKey } from '../events/eventUtils';

/** Recipes, stock and orders together: a plan made from only some of them would be wrong. */
const usePlanData = () => {
  const recipes = useGetRecipesQuery(undefined, { refetchOnMountOrArgChange: 60 });
  const materials = useGetMaterialsQuery(undefined, { refetchOnMountOrArgChange: 60 });
  const orders = useGetOrdersQuery(undefined, { refetchOnMountOrArgChange: 60 });
  const queries = [recipes, materials, orders];

  const ready = !!recipes.data && !!materials.data && !!orders.data;
  const { refetch: refetchRecipes } = recipes;
  const { refetch: refetchMaterials } = materials;
  const { refetch: refetchOrders } = orders;
  const refetch = useCallback(
    () => Promise.all([refetchRecipes(), refetchMaterials(), refetchOrders()]),
    [refetchRecipes, refetchMaterials, refetchOrders]
  );
  const recipeMap = useMemo(() => groupRecipes(recipes.data || []), [recipes.data]);

  return {
    ready,
    isError: !ready && queries.some((q) => q.isError && !q.isFetching),
    recipeMap,
    stock: materials.data as any[] | undefined,
    orders: orders.data as any[] | undefined,
    refetch,
  };
};

export const useOrderMaterialPlan = (order: any) => {
  const { ready, isError, recipeMap, stock, orders, refetch } = usePlanData();
  const plan = useMemo(
    () => (ready && order?.id ? planForOrder(order, orders!, recipeMap, stock!, todayKey()) : null),
    [ready, order, orders, recipeMap, stock]
  );
  return { plan, isError, refetch };
};

export const useDatesMaterialPlan = (from: string, to: string, includeQuotations: boolean) => {
  const { ready, isError, recipeMap, stock, orders, refetch } = usePlanData();
  const plan = useMemo(
    () => (ready ? planForDates(orders!, recipeMap, stock!, { from, to, includeQuotations }) : null),
    [ready, orders, recipeMap, stock, from, to, includeQuotations]
  );
  return { plan, isError, refetch };
};
