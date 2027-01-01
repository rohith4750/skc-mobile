import React, { memo } from 'react';
import { View, Text, StyleSheet, Switch, ActivityIndicator } from 'react-native';
import { Pencil, Star, UtensilsCrossed } from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing } from '../../theme/colors';
import { PressableScale } from '../ui';
import type { MenuItem } from '../../services/menuApi';
import { formatPrice, isNonVeg, typeLabel } from './menuUtils';

type Props = {
  item: MenuItem;
  pending?: boolean;
  onEdit: (item: MenuItem) => void;
  onToggle: (item: MenuItem) => void;
};

const MAX_TAGS = 2;

const MenuItemCard = ({ item, pending, onEdit, onToggle }: Props) => {
  const active = !!item.isActive;
  const price = formatPrice(item.price);
  const types = (Array.isArray(item.type) ? item.type : item.type ? [String(item.type)] : []).filter(Boolean);
  const nonVeg = isNonVeg(item);

  return (
    <PressableScale
      style={[styles.card, !active && styles.cardInactive]}
      onPress={() => onEdit(item)}
      scaleTo={0.985}
      accessibilityLabel={`Edit ${item.name}`}
    >
      <View style={styles.top}>
        <View style={[styles.tile, { backgroundColor: active ? Colors.primaryLight : Colors.surfaceSubtle }]}>
          <UtensilsCrossed size={18} color={active ? Colors.primary : Colors.textTertiary} strokeWidth={2.1} />
          {nonVeg && (
            <View style={styles.nonVegMark} accessibilityLabel="Non-veg">
              <View style={styles.nonVegDot} />
            </View>
          )}
        </View>

        <View style={styles.info}>
          <Text style={[styles.name, !active && { color: Colors.textSecondary }]} numberOfLines={2}>
            {item.name}
          </Text>
          {!!item.nameTelugu && (
            <Text style={styles.telugu} numberOfLines={1}>
              {item.nameTelugu}
            </Text>
          )}
        </View>

        <View style={styles.priceCol}>
          {price ? (
            <>
              <Text style={[styles.price, !active && { color: Colors.textSecondary }]} numberOfLines={1}>
                {price}
              </Text>
              {!!item.unit && (
                <Text style={styles.unit} numberOfLines={1}>
                  per {String(item.unit).toLowerCase()}
                </Text>
              )}
            </>
          ) : (
            <Text style={styles.noPrice}>No price</Text>
          )}
        </View>
      </View>

      <View style={styles.footer}>
        <View style={styles.tags}>
          {item.isCommon && (
            <View style={[styles.tag, { backgroundColor: Colors.accentLight }]}>
              <Star size={11} color={Colors.secondary} fill={Colors.secondary} />
              <Text style={[styles.tagText, { color: Colors.secondary }]}>Common</Text>
            </View>
          )}
          {types.slice(0, MAX_TAGS).map((t) => (
            <View key={t} style={styles.tag}>
              <Text style={styles.tagText} numberOfLines={1}>
                {typeLabel(t)}
              </Text>
            </View>
          ))}
          {types.length > MAX_TAGS && (
            <View style={styles.tag}>
              <Text style={styles.tagText}>+{types.length - MAX_TAGS}</Text>
            </View>
          )}
          {types.length === 0 && !item.isCommon && (
            <View style={styles.tag}>
              <Text style={styles.tagText}>General</Text>
            </View>
          )}
        </View>

        <View style={styles.actions}>
          <View style={styles.switchWrap}>
            <Text style={[styles.statusText, { color: active ? Colors.success : Colors.textTertiary }]}>
              {active ? 'Live' : 'Hidden'}
            </Text>
            {pending ? (
              <View style={styles.switchPlaceholder}>
                <ActivityIndicator size="small" color={Colors.primary} />
              </View>
            ) : (
              <Switch
                value={active}
                onValueChange={() => onToggle(item)}
                trackColor={{ false: Colors.border, true: Colors.success }}
                thumbColor={Colors.white}
                ios_backgroundColor={Colors.border}
                accessibilityLabel={active ? `Hide ${item.name} from menu` : `Show ${item.name} on menu`}
              />
            )}
          </View>
          <PressableScale
            style={styles.editBtn}
            onPress={() => onEdit(item)}
            hitSlop={4}
            scaleTo={0.92}
            accessibilityLabel={`Edit ${item.name}`}
          >
            <Pencil size={16} color={Colors.text} strokeWidth={2.1} />
          </PressableScale>
        </View>
      </View>
    </PressableScale>
  );
};

export default memo(MenuItemCard);

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    ...Shadows.small,
  },
  cardInactive: { backgroundColor: Colors.surfaceRaised, borderWidth: 1, borderColor: Colors.border, borderStyle: 'dashed' },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  tile: {
    width: 44,
    height: 44,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nonVegMark: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 14,
    height: 14,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: Colors.error,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nonVegDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.error },
  info: { flex: 1, minWidth: 0 },
  name: { fontSize: 15.5, fontWeight: '700', color: Colors.text, letterSpacing: -0.2, lineHeight: 20 },
  telugu: { fontSize: 13, color: Colors.textSecondary, marginTop: 2 },
  priceCol: { alignItems: 'flex-end', maxWidth: 110 },
  price: { fontSize: 16, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  unit: { fontSize: 11.5, color: Colors.textTertiary, marginTop: 1 },
  noPrice: { fontSize: 12, fontWeight: '600', color: Colors.textTertiary, marginTop: 2 },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  tags: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 130,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSubtle,
  },
  tagText: { fontSize: 11.5, fontWeight: '700', color: Colors.textSecondary },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  switchWrap: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  statusText: { fontSize: 12, fontWeight: '800' },
  switchPlaceholder: { width: 50, height: 32, alignItems: 'center', justifyContent: 'center' },
  editBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
  },
});
