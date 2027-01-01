import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { formatINR } from '../ui';
import { AREA_OPACITY, CHROME } from './chartTheme';
import {
  PLOT_TOP,
  Readout,
  TouchLayer,
  X_BAND,
  XLabels,
  YGrid,
  nextSelection,
  useWidth,
  yScale,
} from './ChartPrimitives';

type Props = {
  categories: { label: string; longLabel: string }[];
  values: number[];
  name: string;
  color: string;
  plotHeight?: number;
  formatValue?: (v: number) => string;
  hint?: string;
  accessibilityLabel?: string;
};

/**
 * Single-series line (2px, round joins) over a 10% area wash. A crosshair snaps to the nearest
 * x on tap / scrub; the end point carries a dot with a 2px surface ring.
 */
const AreaLineChart = ({
  categories,
  values,
  name,
  color,
  plotHeight = 140,
  formatValue = formatINR,
  hint = 'Tap or drag across the chart to inspect',
  accessibilityLabel,
}: Props) => {
  const { width, onLayout } = useWidth();
  const [selected, setSelected] = useState<number | null>(null);
  const n = categories.length;
  const catKey = categories.map((c) => c.longLabel).join('|');
  useEffect(() => setSelected(null), [catKey]);
  const active = selected !== null && selected < n ? selected : null;

  const safeValues = useMemo(
    () => categories.map((_, i) => (Number.isFinite(values[i]) ? values[i] : 0)),
    [categories, values]
  );
  const max = useMemo(() => Math.max(0, ...safeValues), [safeValues]);
  const scale = yScale(max, width, plotHeight);
  const slot = scale.plotW / Math.max(1, n);
  const xAt = (i: number) => scale.plotLeft + slot * i + slot / 2;
  const svgH = PLOT_TOP + plotHeight + X_BAND;

  const pts = safeValues.map((v, i) => ({ x: xAt(i), y: scale.y(v) }));
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area =
    pts.length > 1
      ? `${line} L${pts[pts.length - 1].x.toFixed(1)},${scale.baseY} L${pts[0].x.toFixed(1)},${scale.baseY} Z`
      : '';
  const focus = active !== null ? active : n - 1;

  return (
    <View>
      <Readout
        title={active !== null ? categories[active]?.longLabel : undefined}
        rows={active !== null ? [{ name, value: formatValue(safeValues[active] || 0), color }] : undefined}
        hint={hint}
      />
      <View onLayout={onLayout} style={{ height: svgH }} accessible accessibilityLabel={accessibilityLabel}>
        {width > 0 && n > 0 && (
          <>
            <Svg width={width} height={svgH}>
              <YGrid ticks={scale.ticks} y={scale.y} left={scale.plotLeft} right={width} />
              {!!area && <Path d={area} fill={color} fillOpacity={AREA_OPACITY} />}
              {active !== null && (
                <Line
                  x1={xAt(active)}
                  x2={xAt(active)}
                  y1={PLOT_TOP}
                  y2={scale.baseY}
                  stroke={CHROME.muted}
                  strokeWidth={1}
                />
              )}
              {pts.length > 1 && (
                <Path d={line} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              )}
              {pts[focus] && (
                <Circle cx={pts[focus].x} cy={pts[focus].y} r={5} fill={color} stroke={CHROME.surface} strokeWidth={2} />
              )}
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

export default AreaLineChart;
