import { Archive, Boxes, Carrot, CookingPot, Flame, GlassWater, Package, Store, Utensils } from 'lucide-react-native';
import { Colors } from '../../theme/colors';

/** Decimal columns come back from Prisma as strings ("12.50"); null means "not set". */
export const toNum = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return isFinite(n) ? n : null;
};

export const formatQty = (n: number | null | undefined) => {
  if (n === null || n === undefined) return '—';
  return Number.isInteger(n) ? n.toLocaleString('en-IN') : n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

export type StockLevel = 'out' | 'low' | 'ok' | 'untracked';

/** Compares quantity against the minimum level (when one is configured). */
export const getStockLevel = (qty: number | null, min: number | null): StockLevel => {
  const q = qty ?? 0;
  if (min === null || min <= 0) return q <= 0 ? 'out' : 'untracked';
  if (q <= 0) return 'out';
  if (q <= min) return 'low';
  return 'ok';
};

export const isLowLevel = (level: StockLevel) => level === 'low' || level === 'out';

export const LEVEL_META: Record<StockLevel, { label: string; color: string; bg: string }> = {
  out: { label: 'Out of stock', color: Colors.error, bg: Colors.errorLight },
  low: { label: 'Low stock', color: Colors.error, bg: Colors.errorLight },
  ok: { label: 'In stock', color: Colors.success, bg: Colors.successLight },
  untracked: { label: 'In stock', color: Colors.textSecondary, bg: Colors.surfaceSubtle },
};

/** Backend-validated raw stock categories (POST /api/stock). */
export const STOCK_CATEGORIES = [
  { value: 'store', label: 'Store', icon: Store },
  { value: 'vegetables', label: 'Vegetables', icon: Carrot },
  { value: 'gas', label: 'Gas', icon: Flame },
  { value: 'disposables', label: 'Disposables', icon: Package },
];

export const VESSEL_CATEGORIES = [
  { value: 'vessels', label: 'Vessels', icon: CookingPot },
  { value: 'glasses', label: 'Glasses', icon: GlassWater },
  { value: 'cooking_utensils', label: 'Cooking utensils', icon: Utensils },
  { value: 'serving_items', label: 'Serving items', icon: Utensils },
  { value: 'storage', label: 'Storage', icon: Archive },
  { value: 'other', label: 'Other', icon: Boxes },
];

const ALL_CATEGORIES = [...STOCK_CATEGORIES, ...VESSEL_CATEGORIES];

export const categoryMeta = (value?: string) => {
  const key = String(value || '').toLowerCase();
  const found = ALL_CATEGORIES.find((c) => c.value === key);
  if (found) return found;
  const label = key ? key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : 'General';
  return { value: key || 'general', label, icon: Package };
};

export const CONDITION_META: Record<string, { label: string; color: string; bg: string }> = {
  good: { label: 'Good', color: Colors.success, bg: Colors.successLight },
  fair: { label: 'Fair', color: Colors.warning, bg: Colors.warningLight },
  damaged: { label: 'Damaged', color: Colors.error, bg: Colors.errorLight },
  repair: { label: 'In repair', color: Colors.info, bg: Colors.infoLight },
};

export const UNIT_PRESETS = ['kg', 'litres', 'pieces', 'packets', 'boxes', 'cylinders'];
