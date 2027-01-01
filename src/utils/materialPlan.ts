/**
 * Works out the raw materials orders need from the dish recipes: quantity, cost and what to buy.
 * Plain arithmetic on purpose (no AI), so the same order always gives the same answer.
 *
 * Anything that can't be calculated (no recipe, no guest count, no price) is reported, never guessed.
 */
import { getOrderSessions, normaliseStatus, parseDateKey } from '../components/events/eventUtils';
import type { RecipeRow } from '../services/recipeApi';

export type Serving = {
  orderId: string;
  menuItemId: string;
  dishName: string;
  /** 0 = the order has no guest count for this meal */
  plates: number;
  /** null = the order has no date */
  dateKey: string | null;
};

export type MaterialRow = {
  stockId: string;
  name: string;
  unit: string;
  /** Total quantity the servings use */
  need: number;
  /** In the store now */
  inStock: number;
  /** Part of `inStock` that earlier events will use */
  reserved: number;
  buy: number;
  /** null = no price saved for this material */
  price: number | null;
  cost: number;
  buyCost: number;
};

export type DishRef = { menuItemId: string; name: string };

export type MaterialPlan = {
  rows: MaterialRow[];
  /** Cost of everything needed, and of the part to buy. Materials without a price count as 0. */
  cost: number;
  buyCost: number;
  dishCount: number;
  dishesWithoutRecipe: DishRef[];
  dishesWithoutPlates: DishRef[];
  materialsWithoutPrice: number;
};

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
/** Removes floating point noise (0.1 + 0.2) without losing a gram. */
const clean = (n: number) => Math.round(n * 1000) / 1000;

const WHOLE_UNITS = /^(pcs?|pieces?|packs?|packets?|box(es)?|cylinders?|bottles?|nos?|bags?|tins?|bunch(es)?|dozens?)$/i;

/** You can't buy 2.3 packets; loose goods are rounded up to 10 g / 10 ml. */
export const roundUpToBuy = (qty: number, unit: string) => {
  const q = clean(qty);
  if (q <= 0) return 0;
  return WHOLE_UNITS.test(unit.trim()) ? Math.ceil(q) : Math.ceil(clean(q * 100)) / 100;
};

/** Every dish an order serves, with the guest count and date of the meal or stall it belongs to. */
export const getOrderServings = (order: any): Serving[] => {
  if (!order?.id) return [];
  const sessions = getOrderSessions(order);
  const stalls: any[] = Array.isArray(order.stalls) ? order.stalls : [];
  const orderDate = parseDateKey(order.eventDate);
  const seen = new Set<string>();
  const servings: Serving[] = [];

  (Array.isArray(order.items) ? order.items : []).forEach((item: any) => {
    const menuItemId = item?.menuItem?.id || item?.menuItemId;
    if (!menuItemId) return;
    const meal = String(item.mealType || '');
    // Older orders store the meal name ("lunch") instead of the session's key
    const session = sessions.find((s) => s.key === meal) || sessions.find((s) => s.type === meal.toLowerCase());
    if (session?.isRetail || meal.toLowerCase() === 'saree') return;
    const stall = session ? undefined : stalls.find((s) => s?.id && s.id === meal);

    // The same dish listed twice in one meal is still one serving per guest
    const key = `${menuItemId}::${session?.key || meal}`;
    if (seen.has(key)) return;
    seen.add(key);

    const plates = session
      ? session.plates || num(order.numberOfMembers)
      : stall
      ? num(stall.numberOfPlates) || num(stall.numberOfMembers)
      : num(order.numberOfMembers);

    servings.push({
      orderId: order.id,
      menuItemId,
      dishName: item.menuItem?.name || item.name || 'Dish',
      plates: Math.max(0, plates),
      dateKey: session?.dateKey || parseDateKey(stall?.date) || orderDate,
    });
  });
  return servings;
};

export type RecipeMap = Map<string, RecipeRow[]>;

export const groupRecipes = (rows: RecipeRow[]): RecipeMap => {
  const map: RecipeMap = new Map();
  rows.forEach((r) => map.set(r.menuItemId, [...(map.get(r.menuItemId) || []), r]));
  return map;
};

const isCookable = (serving: Serving, recipes: RecipeMap) => serving.plates > 0 && !!recipes.get(serving.menuItemId)?.length;

const sumNeeds = (servings: Serving[], recipes: RecipeMap) => {
  const needs = new Map<string, { qty: number; row: RecipeRow }>();
  servings.forEach((s) => {
    if (!isCookable(s, recipes)) return;
    recipes.get(s.menuItemId)!.forEach((row) => {
      const qty = (num(row.quantityPer100) * s.plates) / 100;
      needs.set(row.stockId, { row, qty: (needs.get(row.stockId)?.qty || 0) + qty });
    });
  });
  return needs;
};

const uniqueDishes = (servings: Serving[]): DishRef[] =>
  Array.from(new Map(servings.map((s) => [s.menuItemId, { menuItemId: s.menuItemId, name: s.dishName }])).values()).sort(
    (a, b) => a.name.localeCompare(b.name)
  );

export const buildMaterialPlan = (
  servings: Serving[],
  recipes: RecipeMap,
  stock: any[],
  opts: {
    /** Servings that still have to be bought for. Pass [] for finished orders. */
    toBuyFor: Serving[];
    /** Servings of earlier events, which use the store first */
    earlier?: Serving[];
  }
): MaterialPlan => {
  const stockById = new Map(stock.map((s) => [s.id, s]));
  const buyNeeds = sumNeeds(opts.toBuyFor, recipes);
  const earlierNeeds = sumNeeds(opts.earlier || [], recipes);

  const rows = Array.from(sumNeeds(servings, recipes).entries()).map(([stockId, { qty, row }]): MaterialRow => {
    const item = stockById.get(stockId);
    const unit = item?.unit || row.stock?.unit || '';
    const inStock = Math.max(0, num(item?.currentStock));
    const reserved = Math.min(inStock, clean(earlierNeeds.get(stockId)?.qty || 0));
    const need = clean(qty);
    const buy = roundUpToBuy((buyNeeds.get(stockId)?.qty || 0) - (inStock - reserved), unit);
    const price = num(item?.price) > 0 ? num(item.price) : null;
    return {
      stockId,
      name: item?.name || row.stock?.name || 'Material',
      unit,
      need,
      inStock,
      reserved,
      buy,
      price,
      cost: need * (price || 0),
      buyCost: buy * (price || 0),
    };
  });
  // Things to buy first, biggest spend on top
  rows.sort((a, b) => Number(b.buy > 0) - Number(a.buy > 0) || b.buyCost - a.buyCost || b.cost - a.cost || a.name.localeCompare(b.name));

  return {
    rows,
    cost: rows.reduce((s, r) => s + r.cost, 0),
    buyCost: rows.reduce((s, r) => s + r.buyCost, 0),
    dishCount: uniqueDishes(servings).length,
    dishesWithoutRecipe: uniqueDishes(servings.filter((s) => !recipes.get(s.menuItemId)?.length)),
    dishesWithoutPlates: uniqueDishes(servings.filter((s) => s.plates <= 0)),
    materialsWithoutPrice: rows.filter((r) => r.price === null).length,
  };
};

/** Booked and not finished: these orders will use the store. */
const isBooked = (order: any) => ['pending', 'in_progress'].includes(normaliseStatus(order?.status));

/**
 * Materials for one order. Stock that earlier booked events will use is not counted as available,
 * so two events in one week don't both rely on the same 50 kg of rice.
 */
export const planForOrder = (order: any, allOrders: any[], recipes: RecipeMap, stock: any[], today: string) => {
  const servings = getOrderServings(order);
  const open = isBooked(order) || normaliseStatus(order?.status) === 'quotation';
  const toBuyFor = open ? servings.filter((s) => !s.dateKey || s.dateKey >= today) : [];
  const firstDay = toBuyFor.map((s) => s.dateKey).filter((d): d is string => !!d).sort()[0];

  const earlier = firstDay
    ? allOrders
        .filter((o) => o?.id !== order.id && isBooked(o))
        .flatMap(getOrderServings)
        .filter(
          (s) =>
            !!s.dateKey &&
            s.dateKey >= today &&
            // Same-day events are put in a fixed order so each one counts the stock only once
            (s.dateKey < firstDay || (s.dateKey === firstDay && s.orderId < order.id))
        )
    : [];
  return { ...buildMaterialPlan(servings, recipes, stock, { toBuyFor, earlier }), needsBuying: toBuyFor.length > 0 };
};

/** One combined shopping list for every event from `from` to `to` (inclusive). */
export const planForDates = (
  orders: any[],
  recipes: RecipeMap,
  stock: any[],
  range: { from: string; to: string; includeQuotations: boolean }
) => {
  const open = orders.filter((o) => isBooked(o) || (range.includeQuotations && normaliseStatus(o?.status) === 'quotation'));
  const all = open.flatMap(getOrderServings);
  const servings = all.filter((s) => !!s.dateKey && s.dateKey >= range.from && s.dateKey <= range.to);
  return {
    ...buildMaterialPlan(servings, recipes, stock, { toBuyFor: servings }),
    needsBuying: true,
    orderCount: new Set(servings.map((s) => s.orderId)).size,
    ordersWithoutDate: new Set(all.filter((s) => !s.dateKey).map((s) => s.orderId)).size,
  };
};
