import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Colors } from '../../theme/colors';
import { formatINR } from '../ui';
import { hbarPath } from './chartTheme';
import { useWidth } from './ChartPrimitives';

export type HBarItem = { key: string; label: string; value: number };

type Props<T extends HBarItem> = {
  items: T[];
  color: string;
  formatValue?: (v: number) => string;
  /** One line of detail shown under a row when it is tapped. */
  detail?: (item: T) => string;
  barHeight?: number;
};

/**
 * Ranked horizontal bars (single series → one colour). Name on the left, value at the right,
 * bar underneath growing from a shared left baseline with a 4px rounded tip.
 * Tap a row to reveal its detail line; the other rows recede.
 */
function HBarChart<T extends HBarItem>({ items, color, formatValue = formatINR, detail, barHeight = 10 }: Props<T>) {
  const { width, onLayout } = useWidth();
  const [selected, setSelected] = useState<string | null>(null);
  const max = Math.max(0, ...items.map((i) => (Number.isFinite(i.value) ? i.value : 0)));
  const itemsKey = items.map((i) => i.key).join('|');
  useEffect(() => setSelected(null), [itemsKey]);

  return (
    <View onLayout={onLayout}>
      {items.map((it) => {
        const val = Number.isFinite(it.value) ? it.value : 0;
        const active = selected === it.key;
        const dim = selected !== null && !active;
        const w = max > 0 && width > 0 ? Math.max(val > 0 ? 3 : 0, (val / max) * width) : 0;
        return (
          <Pressable
            key={it.key}
            onPress={detail ? () => setSelected(active ? null : it.key) : undefined}
            disabled={!detail}
            style={[styles.row, dim && { opacity: 0.45 }]}
            accessibilityRole={detail ? 'button' : undefined}
            accessibilityLabel={`${it.label}, ${formatValue(val)}`}
          >
            <View style={styles.textRow}>
              <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>{it.label}</Text>
              <Text style={styles.value}>{formatValue(val)}</Text>
            </View>
            <View style={{ height: barHeight }}>
              {width > 0 && w > 0 && (
                <Svg width={width} height={barHeight}>
                  <Path d={hbarPath(0, 0, w, barHeight)} fill={color} />
                </Svg>
              )}
            </View>
            {active && detail && <Text style={styles.detail}>{detail(it)}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 44, paddingVertical: 6, justifyContent: 'center' },
  textRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 5 },
  label: { flex: 1, fontSize: 13, fontWeight: '600', color: Colors.text },
  labelActive: { fontWeight: '800' },
  value: { fontSize: 13, fontWeight: '700', color: Colors.text },
  detail: { fontSize: 12, fontWeight: '500', color: Colors.textSecondary, marginTop: 5 },
});

export default HBarChart;
