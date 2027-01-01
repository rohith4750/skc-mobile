import { Colors } from '../../theme/colors';
import { formatINRCompact } from '../ui';

/**
 * Chart palette — the only raw hex in the chart layer.
 *
 * Brand-derived (SKC maroon + gold) and run through the dataviz validator against the white
 * card surface (#FFFFFF, light mode): both slots sit inside the OKLCH lightness band, clear the
 * chroma floor, ≥ 3:1 contrast, adjacent CVD ΔE 11.9 / normal-vision ΔE 19.5.
 * `SERIES.blue` is a validated third slot (3-slot set passes) kept for future multi-series use.
 *
 * Colour follows the entity everywhere: revenue / money-in = SERIES.revenue, costs = SERIES.expense.
 */
export const SERIES = {
  revenue: '#B0243A', // slot 1 — brand crimson (Colors.primary is too dark for a mark: L 0.41)
  expense: '#A87A10', // slot 2 — deep gold (Colors.secondary fails 3:1 on white)
  blue: '#2A78D6', // slot 3
} as const;

/** Chart chrome comes from the app's tokens. */
export const CHROME = {
  surface: Colors.surface,
  grid: Colors.borderLight,
  axis: Colors.border,
  tick: Colors.textSecondary,
  label: Colors.text,
  muted: Colors.textTertiary,
  track: Colors.surfaceSubtle,
};

export const AREA_OPACITY = 0.1;
export const BAR_MAX = 24;
export const BAR_RADIUS = 4;
export const SERIES_GAP = 2;

/** Rounded "nice" axis step: 1, 2, 2.5, 5 × 10^n (avoids duplicate integer tick labels on tiny values). */
export const niceTicks = (max: number, count = 4): number[] => {
  if (!(max > 0) || !Number.isFinite(max)) return [0, 1];
  const raw = max / count;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) || 10 * pow;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
};

/** Compact rupee tick: ₹0, ₹0.5, ₹500, ₹20K, ₹1.5L, ₹1.2Cr */
export const formatTick = (v: number) => {
  if (!Number.isFinite(v) || v === 0) return '₹0';
  if (Math.abs(v) < 1000 && !Number.isInteger(v)) return `₹${Number(v.toFixed(2))}`;
  return formatINRCompact(v);
};

/**
 * Path for a bar with 4px rounded data-end and a square baseline end.
 * `vertical`: grows up from (x, baseY) to height h. Horizontal: grows right from (x, y) by w.
 */
export const columnPath = (x: number, baseY: number, w: number, h: number, r = BAR_RADIUS) => {
  if (h <= 0 || w <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  const top = baseY - h;
  return [
    `M${x},${baseY}`,
    `L${x},${top + rr}`,
    `Q${x},${top} ${x + rr},${top}`,
    `L${x + w - rr},${top}`,
    `Q${x + w},${top} ${x + w},${top + rr}`,
    `L${x + w},${baseY}`,
    'Z',
  ].join(' ');
};

export const hbarPath = (x: number, y: number, w: number, h: number, r = BAR_RADIUS) => {
  if (h <= 0 || w <= 0) return '';
  const rr = Math.min(r, h / 2, w);
  const right = x + w;
  return [
    `M${x},${y}`,
    `L${right - rr},${y}`,
    `Q${right},${y} ${right},${y + rr}`,
    `L${right},${y + h - rr}`,
    `Q${right},${y + h} ${right - rr},${y + h}`,
    `L${x},${y + h}`,
    'Z',
  ].join(' ');
};

/** Show every nth x label so labels never collide (≈ 36dp per label). */
export const labelStep = (count: number, plotWidth: number, minSpacing = 36) =>
  Math.max(1, Math.ceil(count / Math.max(1, Math.floor(plotWidth / minSpacing))));
