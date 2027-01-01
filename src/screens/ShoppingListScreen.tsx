import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, CheckCircle2, ChevronRight, Salad, Share2 } from 'lucide-react-native';
import { Colors, Fonts, Radii, Spacing, TabularNums, Typography } from '../theme/colors';
import { Card, Chip, EmptyState, IconButton, ScreenHeader, SkeletonCard, formatINR } from '../components/ui';
import { useToast } from '../components/Toast';
import PriceSheet from '../components/inventory/PriceSheet';
import { formatQty } from '../components/inventory/inventoryUtils';
import { addDaysToKey, formatDayShort, todayKey } from '../components/events/eventUtils';
import { useDatesMaterialPlan, useOrderMaterialPlan } from '../components/recipe/useMaterialPlan';
import { buildShoppingListHtml } from '../components/recipe/shoppingListHtml';
import { useGetMenuQuery } from '../services/menuApi';
import { useGetOrderByIdQuery } from '../services/orderApi';
import { useAuth } from '../services/AuthContext';
import { hasPermission, Permissions } from '../utils/rbac';
import { printAndSharePdf } from '../utils/pdfSharing';
import type { DishRef, MaterialPlan, MaterialRow } from '../utils/materialPlan';

const RANGES = [
  { days: 1, label: 'Today' },
  { days: 3, label: '3 days' },
  { days: 7, label: '7 days' },
  { days: 15, label: '15 days' },
  { days: 30, label: '30 days' },
];

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type BodyProps = {
  navigation: any;
  title: string;
  subtitle: string;
  plan: (MaterialPlan & { needsBuying: boolean }) | null;
  isError: boolean;
  refetch: () => Promise<unknown>;
  filters?: React.ReactNode;
  notes?: string[];
  emptyMessage: string;
};

const Body = ({ navigation, title, subtitle, plan, isError, refetch, filters, notes = [], emptyMessage }: BodyProps) => {
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const { user } = useAuth();
  const canSetPrice = hasPermission(user?.role, Permissions.MANAGE_INVENTORY);
  const canEditDish = hasPermission(user?.role, Permissions.MANAGE_MENU_STOCK);
  const { data: menu = [] } = useGetMenuQuery();

  const [refreshing, setRefreshing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [priceRow, setPriceRow] = useState<MaterialRow | null>(null);
  const [priceOpen, setPriceOpen] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);

  const toBuy = plan?.rows.filter((r) => r.buy > 0) ?? [];
  const enough = plan?.rows.filter((r) => r.buy <= 0) ?? [];

  const share = async () => {
    if (sharing) return;
    if (toBuy.length === 0) {
      showToast('Nothing to buy for this list', 'info');
      return;
    }
    setSharing(true);
    try {
      await printAndSharePdf(buildShoppingListHtml(toBuy, title, subtitle), {
        dialogTitle: 'Share shopping list',
        fileName: `shopping-list-${todayKey()}`,
      });
    } catch {
      showToast('Could not create the PDF', 'error');
    } finally {
      setSharing(false);
    }
  };

  const openPrice = (row: MaterialRow) => {
    setPriceRow(row);
    setPriceOpen(true);
  };

  const openDish = (dish: DishRef) => {
    const item = menu.find((m) => m.id === dish.menuItemId);
    if (item) navigation.navigate('MenuItemForm', { item });
    else showToast('This dish is not on the menu any more', 'error');
  };

  const renderRow = (r: MaterialRow, last: boolean) => (
    <Pressable
      key={r.stockId}
      onPress={canSetPrice ? () => openPrice(r) : undefined}
      style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && canSetPrice && { opacity: 0.7 }]}
      accessibilityRole={canSetPrice ? 'button' : undefined}
      accessibilityHint={canSetPrice ? 'Change the price' : undefined}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.name}>{r.name}</Text>
        <Text style={styles.sub}>
          {`Need ${formatQty(r.need)} ${r.unit}`}
          {plan?.needsBuying ? ` · in stock ${formatQty(r.inStock)}` : ''}
        </Text>
        {r.reserved > 0 && <Text style={styles.sub}>{`${formatQty(r.reserved)} ${r.unit} kept for earlier events`}</Text>}
      </View>
      <View style={styles.right}>
        <Text style={[styles.qty, r.buy > 0 && { color: Colors.error }]}>{`${formatQty(r.buy > 0 ? r.buy : r.need)} ${r.unit}`}</Text>
        {r.price === null ? (
          <Text style={[styles.sub, { color: Colors.warning }]}>{canSetPrice ? 'Add price' : 'No price'}</Text>
        ) : (
          <Text style={styles.sub}>{formatINR(r.buy > 0 ? r.buyCost : r.cost)}</Text>
        )}
      </View>
    </Pressable>
  );

  const renderDishes = (heading: string, hint: string, dishes: DishRef[], onPress?: (d: DishRef) => void) =>
    dishes.length > 0 && (
      <>
        <Text style={styles.overline}>{`${heading} (${dishes.length})`}</Text>
        <Card>
          <Text style={styles.hint}>{hint}</Text>
          {dishes.map((d) => (
            <Pressable key={d.menuItemId} onPress={onPress && (() => onPress(d))} disabled={!onPress} style={styles.dish} accessibilityRole={onPress ? 'button' : undefined}>
              <Text style={styles.dishName}>{d.name}</Text>
              {onPress && <ChevronRight size={16} color={Colors.textTertiary} />}
            </Pressable>
          ))}
        </Card>
      </>
    );

  const incomplete = !!plan && (plan.dishesWithoutRecipe.length > 0 || plan.dishesWithoutPlates.length > 0 || plan.materialsWithoutPrice > 0);

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={title}
        subtitle={subtitle}
        onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home'))}
        right={<IconButton icon={Share2} onPress={share} accessibilityLabel="Share shopping list as PDF" />}
      >
        {filters}
      </ScreenHeader>

      <ScrollView
        contentContainerStyle={{ padding: Spacing.screen, paddingBottom: insets.bottom + 96 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />}
      >
        {!plan ? (
          isError ? (
            <EmptyState icon={AlertTriangle} title="Couldn't load the list" message="Check your connection and try again." actionLabel="Retry" onAction={onRefresh} />
          ) : (
            [0, 1, 2].map((i) => <SkeletonCard key={i} />)
          )
        ) : plan.dishCount === 0 ? (
          <>
            <EmptyState icon={Salad} title="No dishes to buy for" message={emptyMessage} />
            {notes.map((n) => <Text key={n} style={styles.note}>{n}</Text>)}
          </>
        ) : (
          <>
            <Card>
              <View style={styles.totals}>
                {plan.needsBuying && (
                  <View style={styles.totalCell}>
                    <Text style={styles.totalLabel}>To buy</Text>
                    <Text style={[styles.totalValue, { color: Colors.primary }]} numberOfLines={1} adjustsFontSizeToFit>{formatINR(plan.buyCost)}</Text>
                  </View>
                )}
                <View style={styles.totalCell}>
                  <Text style={styles.totalLabel}>All materials</Text>
                  <Text style={styles.totalValue} numberOfLines={1} adjustsFontSizeToFit>{formatINR(plan.cost)}</Text>
                </View>
              </View>
              {incomplete && (
                <View style={styles.warning}>
                  <AlertTriangle size={15} color={Colors.warning} strokeWidth={2.2} />
                  <Text style={styles.warningText}>
                    {`The real amount is higher. Not counted: ${[
                      plan.dishesWithoutRecipe.length > 0 && `${count(plan.dishesWithoutRecipe.length, 'dish', 'dishes')} without a recipe`,
                      plan.dishesWithoutPlates.length > 0 && `${count(plan.dishesWithoutPlates.length, 'dish', 'dishes')} without a guest count`,
                      plan.materialsWithoutPrice > 0 && `price of ${count(plan.materialsWithoutPrice, 'material', 'materials')}`,
                    ].filter(Boolean).join(', ')}.`}
                  </Text>
                </View>
              )}
            </Card>
            {notes.map((n) => <Text key={n} style={styles.note}>{n}</Text>)}

            {toBuy.length > 0 && (
              <>
                <Text style={styles.overline}>{`Buy (${toBuy.length})`}</Text>
                <Card>{toBuy.map((r, i) => renderRow(r, i === toBuy.length - 1))}</Card>
              </>
            )}
            {plan.needsBuying && toBuy.length === 0 && plan.rows.length > 0 && (
              <View style={styles.allGood}>
                <CheckCircle2 size={17} color={Colors.success} strokeWidth={2.3} />
                <Text style={styles.allGoodText}>{incomplete ? 'Enough stock for the dishes counted' : 'You have enough stock'}</Text>
              </View>
            )}
            {enough.length > 0 && (
              <>
                <Text style={styles.overline}>{`${plan.needsBuying ? 'Enough in stock' : 'Materials'} (${enough.length})`}</Text>
                <Card>{enough.map((r, i) => renderRow(r, i === enough.length - 1))}</Card>
              </>
            )}

            {renderDishes(
              'Dishes without a recipe',
              canEditDish ? 'Tap a dish to add its ingredients.' : 'Their materials are not in this list.',
              plan.dishesWithoutRecipe,
              canEditDish ? openDish : undefined
            )}
            {renderDishes('No guest count', 'Add the number of guests to the order to include these.', plan.dishesWithoutPlates)}
          </>
        )}
      </ScrollView>

      <PriceSheet
        visible={priceOpen}
        onClose={() => setPriceOpen(false)}
        material={priceRow && { id: priceRow.stockId, name: priceRow.name, unit: priceRow.unit, price: priceRow.price }}
      />
    </View>
  );
};

const OrderList = ({ navigation, orderId }: { navigation: any; orderId: string }) => {
  const { data: order, isError: orderError, refetch: refetchOrder } = useGetOrderByIdQuery(orderId);
  const { plan, isError, refetch } = useOrderMaterialPlan(order);
  const o: any = order;
  return (
    <Body
      navigation={navigation}
      title="Raw materials"
      subtitle={[o?.customer?.name, o?.eventName].filter(Boolean).join(' · ') || 'For this order'}
      plan={plan}
      isError={isError || (orderError && !order)}
      refetch={() => Promise.all([refetchOrder(), refetch()])}
      emptyMessage="This order has no dishes yet."
    />
  );
};

const DatesList = ({ navigation }: { navigation: any }) => {
  const [days, setDays] = useState(7);
  const [includeQuotations, setIncludeQuotations] = useState(false);
  const from = todayKey();
  const to = addDaysToKey(from, days - 1);
  const { plan, isError, refetch } = useDatesMaterialPlan(from, to, includeQuotations);
  const period = days === 1 ? formatDayShort(from) : `${formatDayShort(from)} – ${formatDayShort(to)}`;

  return (
    <Body
      navigation={navigation}
      title="Shopping list"
      subtitle={plan ? `${period} · ${plan.orderCount} ${plan.orderCount === 1 ? 'order' : 'orders'}` : period}
      plan={plan}
      isError={isError}
      refetch={refetch}
      emptyMessage="No booked orders with dishes on these days."
      notes={plan && plan.ordersWithoutDate > 0 ? [`${plan.ordersWithoutDate} open order(s) have no event date and are not included.`] : undefined}
      filters={
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={{ marginTop: 10 }}>
          {RANGES.map((r) => (
            <Chip key={r.days} label={r.label} active={days === r.days} onPress={() => setDays(r.days)} />
          ))}
          <Chip label="Include quotations" active={includeQuotations} onPress={() => setIncludeQuotations((v) => !v)} />
        </ScrollView>
      }
    />
  );
};

/** Raw materials for one order (`orderId` param), or for every booked event in the coming days. */
const ShoppingListScreen = ({ route, navigation }: any) => {
  const orderId: string | undefined = route.params?.orderId;
  return orderId ? <OrderList navigation={navigation} orderId={orderId} /> : <DatesList navigation={navigation} />;
};

export default ShoppingListScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  chips: { gap: 8, paddingRight: 16 },
  totals: { flexDirection: 'row', gap: 12 },
  totalCell: { flex: 1 },
  totalLabel: { ...Typography.overline, color: Colors.textSecondary },
  totalValue: { fontFamily: Fonts.bold, fontSize: 24, color: Colors.text, marginTop: 4, ...TabularNums },
  warning: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 12, padding: 12, borderRadius: Radii.md, backgroundColor: Colors.warningLight },
  warningText: { flex: 1, fontFamily: Fonts.semiBold, fontSize: 12.5, lineHeight: 18, color: Colors.warning },
  note: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 10, marginLeft: 4, lineHeight: 17 },
  overline: { ...Typography.overline, color: Colors.textSecondary, marginTop: 20, marginBottom: 8, marginLeft: 4 },
  allGood: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, padding: 14, borderRadius: Radii.md, backgroundColor: Colors.successLight },
  allGoodText: { fontFamily: Fonts.semiBold, fontSize: 14, color: Colors.success },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, minHeight: 56 },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  name: { fontFamily: Fonts.semiBold, fontSize: 14.5, color: Colors.text },
  sub: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.textSecondary, marginTop: 2, ...TabularNums },
  right: { alignItems: 'flex-end' },
  qty: { fontFamily: Fonts.bold, fontSize: 15, color: Colors.text, ...TabularNums },

  hint: { fontSize: 12.5, color: Colors.textSecondary, marginBottom: 4 },
  dish: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  dishName: { flex: 1, fontFamily: Fonts.semiBold, fontSize: 14, color: Colors.text },
});
