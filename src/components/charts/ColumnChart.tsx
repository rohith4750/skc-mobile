import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { Colors } from '../../theme/colors';
import { formatINR } from '../ui';
import { BAR_MAX, SERIES_GAP, columnPath } from './chartTheme';
import {
  Legend,
  PLOT_TOP,
  Readout,
  ReadoutRow,
  TouchLayer,
  X_BAND,
  XLabels,
  YGrid,
  nextSelection,
  useWidth,
  yScale,
} from './ChartPrimitives';

export type ColumnSeries = { key: string; name: string; color: string; values: number[] };

type Props = {
  categories: { label: string; longLabel: string }[];
  series: ColumnSeries[];
  plotHeight?: number;
  formatValue?: (v: number) => string;
  /** Extra readout rows for the inspected index (e.g. derived profit). */
  extraRows?: (index: number) => ReadoutRow[];
  hint?: string;
  accessibilityLabel?: string;
};

/**
 * Grouped columns from a single baseline. Bars ≤ 24px, 4px rounded data-end, 2px gap between
 * a group's bars. Tap / scrub a column group to inspect it; others recede.
 */
const ColumnChart = ({
  categories,
  series,
  plotHeight = 160,
  formatValue = formatINR,
  extraRows,
  hint = 'Tap a bar to see its values',
  accessibilityLabel,
}: Props) => {
  const { width, onLayout } = useWidth();
  const [selected, setSelected] = useState<number | null>(null);
  const n = categories.length;
  const catKey = categories.map((c) => c.longLabel).join('|');
  useEffect(() => setSelected(null), [catKey]);
  // Guard during the render where categories shrinks before the reset effect runs.
  const active = selected !== null && selected < n ? selected : null;

  const max = useMemo(
    () => Math.max(0, ...series.flatMap((s) => s.values.map((v) => (Number.isFinite(v) ? v : 0)))),
    [series]
  );
  const scale = yScale(max, width, plotHeight);
  const slot = scale.plotW / Math.max(1, n);
  const k = Math.max(1, series.length);
  const rawBarW = (slot * 0.72 - (k - 1) * SERIES_GAP) / k;
  const maxBarW = Math.max(1, (slot - (k - 1) * SERIES_GAP) / k);
  const barW = Math.min(BAR_MAX, maxBarW, Math.max(1, rawBarW));
  const groupW = k * barW + (k - 1) * SERIES_GAP;
  const svgH = PLOT_TOP + plotHeight + X_BAND;

  const readoutRows: ReadoutRow[] | undefined =
    active !== null
      ? [
          ...series.map((s) => ({ name: s.name, value: formatValue(Number.isFinite(s.values[active]) ? s.values[active] : 0), color: s.color })),
          ...(extraRows ? extraRows(active) : []),
        ]
      : undefined;

  return (
    <View>
      {series.length > 1 && <Legend items={series.map((s) => ({ name: s.name, color: s.color }))} />}
      <Readout title={active !== null ? categories[active]?.longLabel : undefined} rows={readoutRows} hint={hint} />
      <View onLayout={onLayout} style={{ height: svgH }} accessible accessibilityLabel={accessibilityLabel}>
        {width > 0 && n > 0 && series.length > 0 && (
          <>
            <Svg width={width} height={svgH}>
              {active !== null && (
                <Rect
                  x={scale.plotLeft + slot * active + 1}
                  y={PLOT_TOP}
                  width={Math.max(0, slot - 2)}
                  height={plotHeight}
                  rx={6}
                  fill={Colors.surfaceSubtle}
                />
              )}
              <YGrid ticks={scale.ticks} y={scale.y} left={scale.plotLeft} right={width} />
              {categories.map((_, i) => {
                const gx = scale.plotLeft + slot * i + (slot - groupW) / 2;
                const dim = active !== null && active !== i;
                return (
                  <G key={i} opacity={dim ? 0.4 : 1}>
                    {series.map((s, si) => {
                      const raw = s.values[i];
                      const v = Number.isFinite(raw) ? raw : 0;
                      const h = scale.baseY - scale.y(v);
                      const d = columnPath(gx + si * (barW + SERIES_GAP), scale.baseY, barW, h);
                      return d ? <Path key={s.key} d={d} fill={s.color} /> : null;
                    })}
                  </G>
                );
              })}
              <XLabels
                labels={categories.map((c) => c.label)}
                left={scale.plotLeft}
                slot={slot}
                baseY={scale.baseY}
                plotW={scale.plotW}
                selected={active}
              />
            </Svg>
            <TouchLayer
              left={scale.plotLeft}
              width={scale.plotW}
              height={svgH}
              count={n}
              onIndex={(i, isStart) => setSelected((prev) => nextSelection(prev, i, isStart))}
            />
          </>
        )}
      </View>
    </View>
  );
};

export default ColumnChart;
