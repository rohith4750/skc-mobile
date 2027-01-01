import React, { useState, useCallback, useMemo } from 'react';
import { StyleSheet, View, Text, FlatList, RefreshControl, ScrollView, Alert, Pressable } from 'react-native';
import { AlertTriangle, CheckCircle2, ChevronRight, CookingPot, Package, Plus, X } from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing } from '../theme/colors';
import { useGetMaterialsQuery } from '../services/adminApi';
import { Chip, EmptyState, PressableScale, ScreenHeader, SearchBar, SkeletonCard } from '../components/ui';
import { useGetVesselInventoryQuery } from '../components/inventory/inventoryApi';
import { StockCard, VesselCard } from '../components/inventory/InventoryCards';
import StockTransactionSheet, { TxnType } from '../components/inventory/StockTransactionSheet';
import AddMaterialSheet from '../components/inventory/AddMaterialSheet';
import { categoryMeta, getStockLevel, isLowLevel, toNum, StockLevel } from '../components/inventory/inventoryUtils';

type Tab = 'stock' | 'vessels';
type Row = { item: any; qty: number; min: number | null; max: number | null; level: StockLevel };

const ALL = '__all__';
const LEVEL_ORDER: Record<StockLevel, number> = { out: 0, low: 1, ok: 2, untracked: 2 };

const MaterialsScreen = ({ navigation }: any) => {
  const [tab, setTab] = useState<Tab>('stock');
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<string>(ALL);
  const [lowOnly, setLowOnly] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [txn, setTxn] = useState<{ item: any; type: TxnType } | null>(null);
  const [txnVisible, setTxnVisible] = useState(false);
  const [addVisible, setAddVisible] = useState(false);

  const {
    data: stockData,
    isLoading,
    error,
    refetch,
  } = useGetMaterialsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });

  const {
    data: vesselData,
    isLoading: vesselsLoading,
    error: vesselsError,
    refetch: refetchVessels,
  } = useGetVesselInventoryQuery(undefined, { refetchOnMountOrArgChange: true });

  const stock = useMemo(() => (Array.isArray(stockData) ? stockData : []), [stockData]);
  const vessels = useMemo(() => (Array.isArray(vesselData) ? vesselData : []), [vesselData]);

  // Quantities arrive as Decimal strings, so compare as numbers (string compare said "12" <= "5").
  const stockRows: Row[] = useMemo(
    () =>
      stock.map((item) => {
        const qty = toNum(item.currentStock) ?? 0;
        const min = toNum(item.minStock);
        return { item, qty, min, max: toNum(item.maxStock), level: getStockLevel(qty, min) };
      }),
    [stock]
  );
  const vesselRows: Row[] = useMemo(
    () =>
      vessels.map((item) => {
        const qty = toNum(item.quantity) ?? 0;
        const min = toNum(item.minQuantity) ?? toNum(item.minimumQuantity);
        return { item, qty, min, max: null, level: getStockLevel(qty, min) };
      }),
    [vessels]
  );

  const rows = tab === 'stock' ? stockRows : vesselRows;
  const loading = tab === 'stock' ? isLoading : vesselsLoading;
  const loadError = tab === 'stock' ? error : vesselsError;
  const lowCount = useMemo(() => rows.filter((r) => isLowLevel(r.level)).length, [rows]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r) => {
      const key = categoryMeta(r.item.category).value;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [rows]);

  React.useEffect(() => {
    if (lowOnly && lowCount === 0) setLowOnly(false);
    if (category !== ALL && (categoryCounts.length <= 1 || !categoryCounts.some(([k]) => k === category))) {
      setCategory(ALL);
    }
  }, [lowOnly, lowCount, category, categoryCounts]);

  const filteredRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return rows
      .filter((r) => {
        if (query) {
          const matches =
            r.item.name?.toLowerCase().includes(query) ||
            r.item.category?.toLowerCase().includes(query) ||
            categoryMeta(r.item.category).label.toLowerCase().includes(query);
          if (!matches) return false;
        }
        if (category !== ALL && categoryMeta(r.item.category).value !== category) return false;
        if (lowOnly && !isLowLevel(r.level)) return false;
        return true;
      })
      .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  }, [rows, searchQuery, category, lowOnly]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([refetch(), refetchVessels()]);
    } finally {
      setRefreshing(false);
    }
  }, [refetch, refetchVessels]);

  const switchTab = (next: Tab) => {
    if (next === tab) return;
    setTab(next);
    setCategory(ALL);
    setLowOnly(false);
  };

  const openTxn = useCallback((item: any, type: TxnType) => {
    setTxn({ item, type });
    setTxnVisible(true);
  }, []);
  const onStockIn = useCallback((item: any) => openTxn(item, 'in'), [openTxn]);
  const onStockOut = useCallback((item: any) => openTxn(item, 'out'), [openTxn]);

  const handleAdd = () => {
    if (tab === 'stock') setAddVisible(true);
    else Alert.alert('Add Vessel', 'Manage vessels on the web dashboard.');
  };

  const handleBack = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home'));

  const hasFilter = !!searchQuery.trim() || category !== ALL || lowOnly;
  const resetFilters = () => {
    setSearchQuery('');
    setCategory(ALL);
    setLowOnly(false);
  };

  const noun = tab === 'stock' ? 'material' : 'item';
  const subtitle = `${stock.length} raw materials · ${vessels.length} vessels`;

  const renderBanner = () => {
    if (loading || rows.length === 0) return null;
    if (lowCount === 0) {
      return (
        <View style={[styles.banner, { backgroundColor: Colors.successLight }]}>
          <View style={[styles.bannerIcon, { backgroundColor: Colors.white }]}>
            <CheckCircle2 size={18} color={Colors.success} strokeWidth={2.3} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.bannerTitle, { color: Colors.success }]}>All stocked up</Text>
            <Text style={styles.bannerText}>Nothing is below its minimum level.</Text>
          </View>
        </View>
      );
    }
    return (
      <Pressable
        onPress={() => setLowOnly((v) => !v)}
        style={({ pressed }) => [styles.banner, styles.bannerLow, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityLabel={lowOnly ? 'Show all items' : 'Show only low stock items'}
      >
        <View style={[styles.bannerIcon, { backgroundColor: Colors.white }]}>
          <AlertTriangle size={18} color={Colors.error} strokeWidth={2.3} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.bannerTitle, { color: Colors.error }]}>
            {lowCount} {lowCount === 1 ? 'item' : 'items'} low
          </Text>
          <Text style={styles.bannerText}>{lowOnly ? 'Showing low items only' : 'At or below minimum — tap to review'}</Text>
        </View>
        {lowOnly ? (
          <View style={styles.bannerAction}>
            <X size={14} color={Colors.error} strokeWidth={2.6} />
            <Text style={styles.bannerActionText}>Show all</Text>
          </View>
        ) : (
          <ChevronRight size={18} color={Colors.error} />
        )}
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Inventory"
        subtitle={subtitle}
        onBack={handleBack}
        right={
          <PressableScale
            style={styles.addBtn}
            onPress={handleAdd}
            accessibilityLabel={tab === 'stock' ? 'Add raw material' : 'Add vessel'}
            hitSlop={4}
          >
            <Plus size={22} color={Colors.white} strokeWidth={2.6} />
          </PressableScale>
        }
      >
        <View style={styles.segmented}>
          {([
            { key: 'stock', label: 'Raw stock', icon: Package, count: stock.length },
            { key: 'vessels', label: 'Vessels', icon: CookingPot, count: vessels.length },
          ] as const).map((t) => {
            const active = tab === t.key;
            const Icon = t.icon;
            return (
              <Pressable
                key={t.key}
                onPress={() => switchTab(t.key)}
                style={[styles.segment, active && styles.segmentActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Icon size={16} color={active ? Colors.primary : Colors.textSecondary} strokeWidth={2.2} />
                <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>
                  {t.label}
                </Text>
                <View style={[styles.segmentCount, active && { backgroundColor: Colors.primary }]}>
                  <Text style={[styles.segmentCountText, active && { color: Colors.white }]}>{t.count}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <SearchBar
          style={{ marginTop: 12 }}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder={tab === 'stock' ? 'Search materials or category' : 'Search vessels or category'}
        />

        {categoryCounts.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
            style={styles.chipScroll}
          >
            <Chip label="All" count={rows.length} active={category === ALL} onPress={() => setCategory(ALL)} />
            {categoryCounts.map(([key, count]) => {
              const meta = categoryMeta(key);
              return (
                <Chip
                  key={key}
                  icon={meta.icon}
                  label={meta.label}
                  count={count}
                  active={category === key}
                  onPress={() => setCategory(key)}
                />
              );
            })}
          </ScrollView>
        )}
      </ScreenHeader>

      {loading ? (
        <View style={styles.listContent}>
          {[0, 1, 2].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </View>
      ) : loadError && rows.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title={tab === 'stock' ? "Couldn't load raw stock" : "Couldn't load vessels"}
          message="Check your connection and try again."
          actionLabel="Retry"
          onAction={onRefresh}
        />
      ) : (
        <FlatList
          data={filteredRows}
          keyExtractor={(r) => r.item.id}
          renderItem={({ item: r }) =>
            tab === 'stock' ? (
              <StockCard
                item={r.item}
                qty={r.qty}
                min={r.min}
                max={r.max}
                level={r.level}
                onStockIn={onStockIn}
                onStockOut={onStockOut}
              />
            ) : (
              <VesselCard item={r.item} qty={r.qty} min={r.min} level={r.level} />
            )
          }
          ListHeaderComponent={renderBanner() ?? undefined}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />
          }
          ListEmptyComponent={
            <EmptyState
              icon={tab === 'stock' ? Package : CookingPot}
              title={hasFilter ? `No ${noun}s match` : tab === 'stock' ? 'No raw materials yet' : 'No vessels tracked yet'}
              message={
                hasFilter
                  ? 'Try a different search or category.'
                  : tab === 'stock'
                  ? 'Add rice, oil, gas and other supplies to track stock levels.'
                  : 'Vessels and hardware added on the web dashboard will show here.'
              }
              actionLabel={hasFilter ? 'Clear filters' : tab === 'stock' ? 'Add material' : undefined}
              onAction={hasFilter ? resetFilters : tab === 'stock' ? () => setAddVisible(true) : undefined}
            />
          }
        />
      )}

      <StockTransactionSheet
        visible={txnVisible}
        item={txn?.item ?? null}
        initialType={txn?.type ?? 'in'}
        onClose={() => setTxnVisible(false)}
      />
      <AddMaterialSheet visible={addVisible} onClose={() => setAddVisible(false)} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    ...Shadows.brandGlow,
  },

  segmented: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: Radii.md,
    padding: 4,
    marginTop: 12,
  },
  segment: {
    flex: 1,
    minWidth: 0,
    height: 44,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  segmentActive: { backgroundColor: Colors.white, ...Shadows.small },
  segmentText: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: Colors.textSecondary },
  segmentTextActive: { color: Colors.primary, fontWeight: '800' },
  segmentCount: {
    minWidth: 22,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentCountText: { fontSize: 11, fontWeight: '800', color: Colors.textSecondary },

  chipScroll: { marginHorizontal: -Spacing.screen },
  chipRow: { gap: 8, paddingHorizontal: Spacing.screen, paddingTop: 12 },

  // Bottom padding clears the floating tab bar.
  listContent: { padding: Spacing.screen, paddingBottom: 112, flexGrow: 1 },

  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginBottom: Spacing.md,
    borderRadius: Radii.lg,
  },
  bannerLow: { backgroundColor: Colors.errorLight, borderWidth: 1, borderColor: Colors.primarySoft, minHeight: 64 },
  bannerIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  bannerTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  bannerText: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 1 },
  bannerAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: Radii.pill,
    backgroundColor: Colors.white,
  },
  bannerActionText: { fontSize: 12.5, fontWeight: '800', color: Colors.error },
});

export default MaterialsScreen;
