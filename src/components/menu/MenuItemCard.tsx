import React, { memo } from 'react';
import { View, Text, StyleSheet, Switch, ActivityIndicator } from 'react-native';
import { Pencil, Star, UtensilsCrossed } from 'lucide-react-native';
import { Colors, Fonts, Radii, TabularNums } from '../../theme/colors';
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
        <View style={[styles.tile, { backgroundColor: Colors.surfaceSubtle, borderWidth: 1, borderColor: Colors.borderLight }]}>
          <UtensilsCrossed size={16} color={active ? Colors.textSecondary : Colors.textTertiary} strokeWidth={1.85} />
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
    borderRadius: Radii.lg,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardInactive: { backgroundColor: '#FAFAFB', borderColor: Colors.borderLight, opacity: 0.78 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tile: {
    width: 36,
    height: 36,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nonVegMark: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 12,
    height: 12,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: Colors.error,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nonVegDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: Colors.error },
  info: { flex: 1, minWidth: 0 },
  name: { fontFamily: Fonts.semiBold, fontSize: 14, color: Colors.text, letterSpacing: -0.15, lineHeight: 19 },
  telugu: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  priceCol: { alignItems: 'flex-end', maxWidth: 110 },
  price: { fontFamily: Fonts.bold, fontSize: 14.5, color: Colors.text, ...TabularNums },
  unit: { fontFamily: Fonts.regular, fontSize: 10.5, color: Colors.textTertiary, marginTop: 1 },
  noPrice: { fontFamily: Fonts.medium, fontSize: 11.5, color: Colors.textTertiary, marginTop: 1 },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderLight,
  },
  tags: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 130,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: Radii.xs,
    backgroundColor: Colors.surfaceSubtle,
  },
  tagText: { fontFamily: Fonts.medium, fontSize: 10.5, color: Colors.textSecondary },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  switchWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statusText: { fontFamily: Fonts.semiBold, fontSize: 11 },
  switchPlaceholder: { width: 46, height: 28, alignItems: 'center', justifyContent: 'center' },
  editBtn: {
    width: 32,
    height: 32,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
});
