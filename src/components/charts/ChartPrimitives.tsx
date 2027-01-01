import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, LayoutChangeEvent, GestureResponderEvent } from 'react-native';
import { G, Line, Text as SvgText } from 'react-native-svg';
import { ChevronDown, ChevronUp, Table2 } from 'lucide-react-native';
import { Colors, Radii, Typography } from '../../theme/colors';
import { Card } from '../ui';
import { CHROME, formatTick, labelStep, niceTicks } from './chartTheme';

export const X_BAND = 24; // room for x-axis labels under the plot
export const PLOT_TOP = 8; // headroom so the top tick label isn't clipped

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

export const useWidth = () => {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w !== width) setWidth(w);
  };
  return { width, onLayout };
};

/** Shared y-scale + horizontal geometry for column / line charts. */
export const yScale = (max: number, width: number, plotHeight: number) => {
  const safeMax = Number.isFinite(max) ? max : 0;
  const ticks = niceTicks(safeMax, 4);
  const top = ticks[ticks.length - 1] || 1;
  const longest = ticks.reduce((m, t) => Math.max(m, formatTick(t).length), 0);
  const axisW = Math.max(30, Math.round(longest * 6.4) + 8);
  const plotLeft = axisW;
  const plotW = Math.max(1, width - plotLeft);
  const baseY = PLOT_TOP + plotHeight;
  const y = (v: number) => baseY - (Math.max(0, Number.isFinite(v) ? v : 0) / top) * plotHeight;
  return { ticks, top, axisW, plotLeft, plotW, baseY, y };
};

/* ------------------------------------------------------------------ */
/* Axes                                                                */
/* ------------------------------------------------------------------ */

export const YGrid = ({ ticks, y, left, right }: { ticks: number[]; y: (v: number) => number; left: number; right: number }) => (
  <G>
    {ticks.map((t, i) => (
      <G key={t}>
        <Line
          x1={left}
          x2={right}
          y1={y(t)}
          y2={y(t)}
          stroke={i === 0 ? CHROME.axis : CHROME.grid}
          strokeWidth={1}
        />
        <SvgText x={left - 6} y={y(t) + 3.5} fontSize={10.5} fill={CHROME.tick} textAnchor="end">
          {formatTick(t)}
        </SvgText>
      </G>
    ))}
  </G>
);

export const XLabels = ({
  labels,
  left,
  slot,
  baseY,
  plotW,
  selected,
}: {
  labels: string[];
  left: number;
  slot: number;
  baseY: number;
  plotW: number;
  selected: number | null;
}) => {
  const step = labelStep(labels.length, plotW);
  return (
    <G>
      {labels.map((l, i) => {
        const show = i % step === 0 || i === selected;
        // When a selected label sits next to a regular one, drop the regular one to avoid a collision.
        const crowded = selected !== null && i !== selected && Math.abs(i - selected) < step && step > 1;
        if (!show || crowded) return null;
        return (
          <SvgText
            key={`${l}-${i}`}
            x={left + slot * i + slot / 2}
            y={baseY + 16}
            fontSize={10.5}
            fontWeight={i === selected ? '700' : '400'}
            fill={i === selected ? CHROME.label : CHROME.tick}
            textAnchor="middle"
          >
            {l}
          </SvgText>
        );
      })}
    </G>
  );
};

/* ------------------------------------------------------------------ */
/* Touch layer: tap / scrub to inspect                                 */
/* ------------------------------------------------------------------ */

export const TouchLayer = ({
  left,
  width,
  height,
  count,
  onIndex,
}: {
  left: number;
  width: number;
  height: number;
  count: number;
  /** `isStart` is true for the initial touch (lets callers toggle off on a repeat tap). */
  onIndex: (i: number, isStart: boolean) => void;
}) => {
  const startRef = useRef<{ index: number; x: number } | null>(null);
  const pick = (e: GestureResponderEvent, isStart: boolean) => {
    const x = e.nativeEvent.locationX;
    const i = Math.min(count - 1, Math.max(0, Math.floor((x / width) * count)));
    if (isStart) {
      startRef.current = { index: i, x };
      onIndex(i, true);
      return;
    }
    // Ignore tiny finger jitter on the same bar so tap-to-deselect sticks.
    if (startRef.current && i === startRef.current.index && Math.abs(x - startRef.current.x) < 8) {
      return;
    }
    startRef.current = null;
    onIndex(i, false);
  };
  return (
    <View
      style={{ position: 'absolute', left, top: 0, width, height }}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(e) => pick(e, true)}
      onResponderMove={(e) => pick(e, false)}
      onResponderRelease={() => {
        startRef.current = null;
      }}
      onResponderTerminationRequest={() => true}
    />
  );
};

/** Selection reducer shared by charts: a repeat tap on the selected index clears it. */
export const nextSelection = (prev: number | null, i: number, isStart: boolean) => (isStart && prev === i ? null : i);

/* ------------------------------------------------------------------ */
/* Legend & readout                                                    */
/* ------------------------------------------------------------------ */

export type LegendItem = { name: string; color: string; shape?: 'rect' | 'line' };

export const Legend = ({ items }: { items: LegendItem[] }) => (
  <View style={styles.legend}>
    {items.map((it) => (
      <View key={it.name} style={styles.legendItem}>
        <View
          style={
            it.shape === 'line'
              ? { width: 14, height: 2, borderRadius: 1, backgroundColor: it.color }
              : { width: 10, height: 10, borderRadius: 2, backgroundColor: it.color }
          }
        />
        <Text style={styles.legendText}>{it.name}</Text>
      </View>
    ))}
  </View>
);

export type ReadoutRow = { name: string; value: string; color?: string };

/** Fixed-height inspector strip shown above a chart. Values lead, names follow. */
export const Readout = ({ title, rows, hint }: { title?: string; rows?: ReadoutRow[]; hint: string }) => (
  <View style={styles.readout}>
    {title && rows ? (
      <>
        <Text style={styles.readoutTitle} numberOfLines={1}>{title}</Text>
        <View style={styles.readoutRows}>
          {rows.map((r) => (
            <View key={r.name} style={styles.readoutItem}>
              {!!r.color && <View style={[styles.readoutKey, { backgroundColor: r.color }]} />}
              <Text style={styles.readoutValue}>{r.value}</Text>
              <Text style={styles.readoutName}>{r.name}</Text>
            </View>
          ))}
        </View>
      </>
    ) : (
      <Text style={styles.readoutHint}>{hint}</Text>
    )}
  </View>
);

/* ------------------------------------------------------------------ */
/* Chart card with title, takeaway and table view                      */
/* ------------------------------------------------------------------ */

export type ChartTable = { columns: string[]; rows: { label: string; values: string[] }[] };

export const ChartCard = ({
  title,
  takeaway,
  icon: Icon,
  children,
  table,
  footer,
}: {
  title: string;
  takeaway?: string;
  icon?: any;
  children: React.ReactNode;
  table?: ChartTable;
  footer?: React.ReactNode;
}) => {
  const [showTable, setShowTable] = useState(false);
  return (
    <Card style={styles.card}>
      <View style={styles.cardHead}>
        {Icon && (
          <View style={styles.cardIcon}>
            <Icon size={16} color={Colors.primary} strokeWidth={2.3} />
          </View>
        )}
        <Text style={styles.cardTitle} numberOfLines={1}>{title}</Text>
      </View>
      {!!takeaway && <Text style={styles.takeaway}>{takeaway}</Text>}
      <View style={{ marginTop: 12 }}>{children}</View>
      {footer}
      {table && table.rows.length > 0 && (
        <>
          <Pressable
            onPress={() => setShowTable((s) => !s)}
            style={({ pressed }) => [styles.tableToggle, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel={showTable ? 'Hide data table' : 'Show data table'}
          >
            <Table2 size={15} color={Colors.primary} strokeWidth={2.2} />
            <Text style={styles.tableToggleText}>{showTable ? 'Hide data' : 'Show data'}</Text>
            {showTable ? <ChevronUp size={15} color={Colors.primary} /> : <ChevronDown size={15} color={Colors.primary} />}
          </Pressable>
          {showTable && <DataTable table={table} />}
        </>
      )}
    </Card>
  );
};

const DataTable = ({ table }: { table: ChartTable }) => (
  <View style={styles.table}>
    <View style={[styles.tableRow, styles.tableHeadRow]}>
      {table.columns.map((c, i) => (
        <Text key={c} style={[styles.tableHead, i === 0 ? styles.tableFirst : styles.tableNum]} numberOfLines={1}>{c}</Text>
      ))}
    </View>
    {table.rows.map((r, ri) => (
      <View key={`${r.label}-${ri}`} style={[styles.tableRow, ri < table.rows.length - 1 && styles.tableDivider]}>
        <Text style={[styles.tableCell, styles.tableFirst]} numberOfLines={1}>{r.label}</Text>
        {r.values.map((v, i) => (
          <Text key={i} style={[styles.tableCell, styles.tableNum]} numberOfLines={1}>{v}</Text>
        ))}
      </View>
    ))}
  </View>
);

const styles = StyleSheet.create({
  card: { marginBottom: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardIcon: {
    width: 30,
    height: 30,
    borderRadius: Radii.sm,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { ...Typography.h3, color: Colors.text, flex: 1 },
  takeaway: { ...Typography.body, color: Colors.textSecondary, marginTop: 6, lineHeight: 20 },

  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginBottom: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },

  readout: {
    minHeight: 48,
    borderRadius: Radii.md,
    backgroundColor: Colors.surfaceSubtle,
    paddingHorizontal: 12,
    paddingVertical: 7,
    justifyContent: 'center',
    marginBottom: 10,
  },
  readoutHint: { fontSize: 12, fontWeight: '500', color: Colors.textTertiary },
  readoutTitle: { fontSize: 11.5, fontWeight: '700', color: Colors.textSecondary },
  readoutRows: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 2, marginTop: 2 },
  readoutItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  readoutKey: { width: 10, height: 2, borderRadius: 1 },
  readoutValue: { fontSize: 14, fontWeight: '800', color: Colors.text },
  readoutName: { fontSize: 11.5, fontWeight: '500', color: Colors.textSecondary },

  tableToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, marginTop: 4, alignSelf: 'flex-start' },
  tableToggleText: { fontSize: 13, fontWeight: '700', color: Colors.primary },
  table: { borderRadius: Radii.md, borderWidth: 1, borderColor: Colors.borderLight, overflow: 'hidden' },
  tableRow: { flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 8, gap: 8 },
  tableHeadRow: { backgroundColor: Colors.surfaceSubtle },
  tableDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.borderLight },
  tableHead: { fontSize: 11, fontWeight: '700', color: Colors.textSecondary },
  tableCell: { fontSize: 12.5, fontWeight: '500', color: Colors.text },
  tableFirst: { flex: 1.3 },
  tableNum: { flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
