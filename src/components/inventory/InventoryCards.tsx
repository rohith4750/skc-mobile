import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, MapPin } from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing } from '../../theme/colors';
import { PressableScale } from '../ui';
import {
  CONDITION_META,
  LEVEL_META,
  StockLevel,
  categoryMeta,
  formatQty,
  isLowLevel,
} from './inventoryUtils';

/* ---------------- Shared bits ---------------- */

const LevelBadge = ({ level }: { level: StockLevel }) => {
  if (!isLowLevel(level)) return null;
  const meta = LEVEL_META[level];
  return (
    <View style={[styles.badge, { backgroundColor: meta.bg }]}>
      <AlertTriangle size={11} color={meta.color} strokeWidth={2.5} />
      <Text style={[styles.badgeText, { color: meta.color }]}>{level === 'out' ? 'Out' : 'Low'}</Text>
    </View>
  );
};

const LevelBar = ({ qty, min, max, level }: { qty: number; min: number | null; max: number | null; level: StockLevel }) => {
  if (min === null || min <= 0) return null;
  const ceiling = max && max > min ? max : min * 2;
  const pct = Math.max(0, Math.min(1, qty / ceiling));
  const minPct = Math.min(1, min / ceiling);
  const color = isLowLevel(level) ? Colors.error : qty <= min * 1.5 ? Colors.warning : Colors.success;
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: color }]} />
      <View style={[styles.minTick, { left: `${minPct * 100}%` }]} />
    </View>
  );
};

/* ---------------- Raw stock ---------------- */

type StockCardProps = {
  item: any;
  qty: number;
  min: number | null;
  max: number | null;
  level: StockLevel;
  onStockIn: (item: any) => void;
  onStockOut: (item: any) => void;
};

export const StockCard = memo(({ item, qty, min, max, level, onStockIn, onStockOut }: StockCardProps) => {
  const cat = categoryMeta(item.category);
  const Icon = cat.icon;
  const low = isLowLevel(level);
  const unit = item.unit || 'units';

  return (
    <View style={[styles.card, low && styles.cardLow]}>
      <View style={styles.top}>
        <View style={[styles.tile, { backgroundColor: low ? Colors.errorLight : Colors.warningLight }]}>
          <Icon size={19} color={low ? Colors.error : Colors.warning} strokeWidth={2.1} />
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {cat.label}
            {item.location ? ` · ${item.location}` : ''}
          </Text>
        </View>
        <LevelBadge level={level} />
      </View>

      <View style={styles.levelRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.levelLabel}>In store</Text>
          <Text style={[styles.levelValue, low && { color: Colors.error }]} numberOfLines={1}>
            {formatQty(qty)} <Text style={styles.levelUnit}>{unit}</Text>
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.levelLabel}>Minimum</Text>
          <Text style={styles.minValue} numberOfLines={1}>
            {min !== null ? `${formatQty(min)} ${unit}` : 'Not set'}
          </Text>
        </View>
      </View>
      <LevelBar qty={qty} min={min} max={max} level={level} />

      <View style={styles.actions}>
        <PressableScale
          style={[styles.actionBtn, styles.actionOut]}
          onPress={() => onStockOut(item)}
          disabled={qty <= 0}
          accessibilityLabel={`Stock out ${item.name}`}
        >
          <ArrowUpFromLine size={16} color={Colors.error} strokeWidth={2.3} />
          <Text style={[styles.actionText, { color: Colors.error }]}>Stock out</Text>
        </PressableScale>
        <PressableScale
          style={[styles.actionBtn, styles.actionIn]}
          onPress={() => onStockIn(item)}
          accessibilityLabel={`Stock in ${item.name}`}
        >
          <ArrowDownToLine size={16} color={Colors.success} strokeWidth={2.3} />
          <Text style={[styles.actionText, { color: Colors.success }]}>Stock in</Text>
        </PressableScale>
      </View>
    </View>
  );
});

/* ---------------- Vessels / hardware ---------------- */

type VesselCardProps = { item: any; qty: number; min: number | null; level: StockLevel };

export const VesselCard = memo(({ item, qty, min, level }: VesselCardProps) => {
  const cat = categoryMeta(item.category);
  const Icon = cat.icon;
  const low = isLowLevel(level);
  const condition = CONDITION_META[String(item.condition || '').toLowerCase()];
  const unit = item.unit || 'pieces';

  return (
    <View style={[styles.card, low && styles.cardLow]}>
      <View style={styles.top}>
        <View style={[styles.tile, { backgroundColor: low ? Colors.errorLight : Colors.infoLight }]}>
          <Icon size={19} color={low ? Colors.error : Colors.info} strokeWidth={2.1} />
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {cat.label}
          </Text>
        </View>
        <LevelBadge level={level} />
      </View>

      <View style={styles.levelRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.levelLabel}>Quantity</Text>
          <Text style={[styles.levelValue, low && { color: Colors.error }]} numberOfLines={1}>
            {formatQty(qty)} <Text style={styles.levelUnit}>{unit}</Text>
          </Text>
        </View>
        {min !== null && (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.levelLabel}>Minimum</Text>
            <Text style={styles.minValue}>{`${formatQty(min)} ${unit}`}</Text>
          </View>
        )}
      </View>

      {(!!condition || !!item.location) && (
        <View style={styles.vesselFooter}>
          {!!condition && (
            <View style={[styles.condition, { backgroundColor: condition.bg }]}>
              <View style={[styles.conditionDot, { backgroundColor: condition.color }]} />
              <Text style={[styles.conditionText, { color: condition.color }]}>{condition.label}</Text>
            </View>
          )}
          {!!item.location && (
            <View style={styles.locationRow}>
              <MapPin size={13} color={Colors.textTertiary} />
              <Text style={styles.locationText} numberOfLines={1}>
                {item.location}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.surface,
    ...Shadows.small,
  },
  cardLow: { borderColor: Colors.primarySoft },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  tile: { width: 44, height: 44, borderRadius: Radii.md, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, minWidth: 0 },
  name: { fontSize: 15.5, fontWeight: '700', color: Colors.text, letterSpacing: -0.2, lineHeight: 20 },
  meta: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  badgeText: { fontSize: 11, fontWeight: '800' },

  levelRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  levelLabel: { fontSize: 11.5, fontWeight: '600', color: Colors.textTertiary, marginBottom: 2 },
  levelValue: { fontSize: 20, fontWeight: '800', color: Colors.text, letterSpacing: -0.4 },
  levelUnit: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary, letterSpacing: 0 },
  minValue: { fontSize: 14, fontWeight: '700', color: Colors.textSecondary },

  track: { height: 6, borderRadius: 3, backgroundColor: Colors.surfaceSubtle, marginTop: 10, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  minTick: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: Colors.textTertiary },

  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  actionBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
  },
  actionOut: { backgroundColor: Colors.errorLight, borderColor: Colors.errorLight },
  actionIn: { backgroundColor: Colors.successLight, borderColor: Colors.successLight },
  actionText: { fontSize: 14, fontWeight: '700' },

  vesselFooter: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  condition: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  conditionDot: { width: 6, height: 6, borderRadius: 3 },
  conditionText: { fontSize: 11.5, fontWeight: '700' },
  locationRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0 },
  locationText: { flex: 1, fontSize: 12.5, color: Colors.textSecondary },
});
