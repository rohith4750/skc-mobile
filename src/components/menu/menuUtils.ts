import { formatINR } from '../ui';

/** Menu `type` values are free-form strings (e.g. "sweets", "south_indian_curry", legacy "LUNCH"). */
export const typeKey = (t: string) => String(t || '').trim().toLowerCase();

const TYPE_LABEL_OVERRIDES: Record<string, string> = {
  welcome_drink: 'Welcome drink',
  south_indian_curry: 'South Indian curry',
  north_indian: 'North Indian',
  common: 'Extras',
  hot: 'Hot items',
};

export const typeLabel = (t: string) => {
  const key = typeKey(t);
  if (!key) return 'General';
  if (TYPE_LABEL_OVERRIDES[key]) return TYPE_LABEL_OVERRIDES[key];
  const words = key.replace(/[_-]+/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Default categories the old form offered — kept so existing items stay selectable. */
export const DEFAULT_MENU_TYPES = ['LUNCH', 'SNACKS', 'BREAKFAST', 'RETAIL'];

/**
 * Builds a de-duplicated (case-insensitive) list of type values, sorted by how many dishes use them.
 * The first spelling seen is kept so we write back the same casing the data already uses.
 */
export const collectTypes = (items: { type?: string[] | string }[], extra: string[] = []) => {
  const counts = new Map<string, { value: string; count: number }>();
  items.forEach((item) => {
    const types = Array.isArray(item.type) ? item.type : item.type ? [item.type] : [];
    const seen = new Set<string>();
    types.forEach((t) => {
      const key = typeKey(t);
      if (!key || seen.has(key)) return;
      seen.add(key);
      const entry = counts.get(key);
      if (entry) entry.count += 1;
      else counts.set(key, { value: t, count: 1 });
    });
  });
  extra.forEach((t) => {
    const key = typeKey(t);
    if (key && !counts.has(key)) counts.set(key, { value: t, count: 0 });
  });
  return Array.from(counts.entries())
    .map(([key, v]) => ({ key, value: v.value, count: v.count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
};

/** Prices arrive as Prisma Decimal strings ("120.00"); show paise only when present. */
export const formatPrice = (price: unknown) => {
  if (price === null || price === undefined || price === '') return null;
  const n = Number(price);
  if (!isFinite(n)) return null;
  return Number.isInteger(n) ? formatINR(n) : `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const NON_VEG = /\b(chicken|mutton|fish|prawns?|eggs?|keema|lamb|crab|non[\s_-]?veg|nonveg|meat|kodi|mamsam|chepa|royyalu|guddu)\b/i;

/**
 * There is no veg flag on menu items, so the marker is only shown when the dish is clearly
 * non-veg (by type or name). Anything else is left unmarked rather than guessed as veg.
 */
export const isNonVeg = (item: { name?: string; type?: string[] | string }) => {
  const types = Array.isArray(item.type) ? item.type.join(' ') : item.type || '';
  return NON_VEG.test(`${item.name || ''} ${types}`);
};
