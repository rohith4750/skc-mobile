import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { Colors, Fonts, Radii, TabularNums, Typography } from '../../theme/colors';
import { Card, formatINR } from '../ui';
import { useOrderMaterialPlan } from './useMaterialPlan';

/** Order screen summary: what the raw materials cost and what still has to be bought. */
const OrderMaterialsCard = ({ order, onOpen }: { order: any; onOpen: () => void }) => {
  const { plan, isError, refetch } = useOrderMaterialPlan(order);

  if (!plan) {
    return (
      <Card>
        {isError ? (
          <Pressable onPress={() => refetch()} accessibilityRole="button">
            <Text style={styles.note}>Couldn't load raw materials. Tap to try again.</Text>
          </Pressable>
        ) : (
          <ActivityIndicator color={Colors.primary} />
        )}
      </Card>
    );
  }
  if (plan.dishCount === 0) {
    return (
      <Card>
        <Text style={styles.note}>Add dishes to this order to see its raw materials.</Text>
      </Card>
    );
  }

  const toBuy = plan.rows.filter((r) => r.buy > 0).length;
  const counted = plan.dishCount - new Set([...plan.dishesWithoutRecipe, ...plan.dishesWithoutPlates].map((d) => d.menuItemId)).size;
  const warnings = [
    counted < plan.dishCount && `Only ${counted} of ${plan.dishCount} dishes counted`,
    plan.materialsWithoutPrice > 0 && `${plan.materialsWithoutPrice} without a price`,
  ].filter(Boolean);

  return (
    <Card onPress={onOpen}>
      <View style={styles.row}>
        <View style={styles.cell}>
          <Text style={styles.label}>Material cost</Text>
          <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>{plan.rows.length ? formatINR(plan.cost) : '—'}</Text>
        </View>
        {plan.needsBuying && (
          <>
            <View style={styles.divider} />
            <View style={styles.cell}>
              <Text style={styles.label}>To buy</Text>
              <Text style={[styles.value, { color: toBuy ? Colors.error : plan.rows.length ? Colors.success : Colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {!plan.rows.length ? '—' : toBuy ? formatINR(plan.buyCost) : 'Nothing'}
              </Text>
            </View>
          </>
        )}
      </View>
      {warnings.length > 0 && <Text style={styles.warning}>{warnings.join(' · ')}</Text>}
      <View style={styles.link}>
        <Text style={styles.linkText}>{toBuy > 0 ? `See shopping list (${toBuy})` : 'See materials'}</Text>
        <ChevronRight size={16} color={Colors.primary} strokeWidth={2.4} />
      </View>
    </Card>
  );
};

export default OrderMaterialsCard;

const styles = StyleSheet.create({
  note: { fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderRadius: Radii.md, backgroundColor: Colors.surfaceSubtle },
  cell: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  divider: { width: 1, height: 32, backgroundColor: Colors.border },
  label: { ...Typography.overline, color: Colors.textSecondary },
  value: { fontFamily: Fonts.bold, fontSize: 19, color: Colors.text, marginTop: 4, ...TabularNums },
  warning: { fontFamily: Fonts.semiBold, fontSize: 12.5, color: Colors.warning, marginTop: 10, textAlign: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 12 },
  linkText: { fontFamily: Fonts.bold, fontSize: 13.5, color: Colors.primary },
});
