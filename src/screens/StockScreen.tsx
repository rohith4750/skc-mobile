import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { StyleSheet, View, FlatList, RefreshControl, ScrollView, ActivityIndicator } from 'react-native';
import { AlertTriangle, EyeOff, FileDown, Plus, UtensilsCrossed } from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing } from '../theme/colors';
import { useToast } from '../components/Toast';
import { useGetMenuQuery, useUpdateMenuItemMutation, MenuItem as StockItem } from '../services/menuApi';
import { exportMenuToPDF } from '../utils/pdfGenerator';
import { Chip, EmptyState, PressableScale, ScreenHeader, SearchBar, SkeletonCard } from '../components/ui';
import MenuItemCard from '../components/menu/MenuItemCard';
import { collectTypes, typeKey, typeLabel } from '../components/menu/menuUtils';

const ALL = '__all__';
const HIDDEN = '__hidden__';

const StockScreen = ({ navigation }: any) => {
  const { showToast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>(ALL);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pendingIds, setPendingIds] = useState<Record<string, boolean>>({});

  const {
    data: stock = [],
    isLoading,
    error,
    refetch,
  } = useGetMenuQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });

  const [updateStockItem] = useUpdateMenuItemMutation();

  // Own refreshing flag so the pull-to-refresh spinner doesn't flash after every live/hidden toggle.
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);

  const handleToggleStatus = useCallback(
    async (item: StockItem) => {
      const next = !item.isActive;
      setPendingIds((p) => ({ ...p, [item.id]: true }));
      try {
        // PUT /menu/:id requires name + type, so send the full record — sending only
        // { isActive } was rejected with "Missing required fields" and the toggle never stuck.
        await updateStockItem({
          id: item.id,
          name: item.name,
          nameTelugu: item.nameTelugu,
          type: item.type,
          description: item.description,
          descriptionTelugu: item.descriptionTelugu,
          price: item.price !== undefined && item.price !== null && String(item.price).trim() !== '' ? Number(item.price) : undefined,
          unit: item.unit,
          isCommon: item.isCommon,
          isActive: next,
        }).unwrap();
        showToast(next ? `${item.name} is live on the menu` : `${item.name} hidden from menu`, 'success');
      } catch (err: any) {
        console.error('Error toggling status:', err);
        showToast(err?.data?.error || "Couldn't update this dish", 'error');
      } finally {
        setPendingIds((p) => {
          const { [item.id]: _, ...rest } = p;
          return rest;
        });
      }
    },
    [updateStockItem, showToast]
  );

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      const activeItems = stock.filter((i) => i.isActive);
      const success = await exportMenuToPDF(activeItems);
      if (!success) showToast('Failed to export menu', 'error');
    } finally {
      setExporting(false);
    }
  }, [stock, showToast]);

  const categories = useMemo(() => collectTypes(stock), [stock]);
  const hiddenCount = useMemo(() => stock.filter((i) => !i.isActive).length, [stock]);
  const liveCount = stock.length - hiddenCount;

  useEffect(() => {
    if (activeCategory === HIDDEN && hiddenCount === 0) {
      setActiveCategory(ALL);
    } else if (activeCategory !== ALL && activeCategory !== HIDDEN && !categories.some((c) => c.key === activeCategory)) {
      setActiveCategory(ALL);
    }
  }, [activeCategory, hiddenCount, categories]);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stock.filter((item) => {
      const types = Array.isArray(item.type) ? item.type : item.type ? [String(item.type)] : [];
      const matchesSearch =
        !q ||
        item.name?.toLowerCase().includes(q) ||
        item.nameTelugu?.toLowerCase().includes(q) ||
        types.some((t) => typeLabel(t).toLowerCase().includes(q));
      if (!matchesSearch) return false;
      if (activeCategory === ALL) return true;
      if (activeCategory === HIDDEN) return !item.isActive;
      return types.some((t) => typeKey(t) === activeCategory);
    });
  }, [stock, searchQuery, activeCategory]);

  const handleEdit = useCallback(
    (item: StockItem) => {
      navigation.navigate('MenuItemForm', { item });
    },
    [navigation]
  );

  const handleAdd = useCallback(() => {
    navigation.navigate('MenuItemForm');
  }, [navigation]);

  const handleBack = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('Home');
  }, [navigation]);

  const hasFilter = activeCategory !== ALL || searchQuery.trim().length > 0;
  const resetFilters = () => {
    setActiveCategory(ALL);
    setSearchQuery('');
  };

  const subtitle = isLoading
    ? 'Loading dishes…'
    : hasFilter
    ? `${filteredMenu.length} of ${stock.length} dishes`
    : `${stock.length} dishes · ${liveCount} live`;

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Menu & Stock"
        subtitle={subtitle}
        onBack={handleBack}
        right={
          <PressableScale style={styles.addBtn} onPress={handleAdd} accessibilityLabel="Add dish" hitSlop={4}>
            <Plus size={22} color={Colors.white} strokeWidth={2.6} />
          </PressableScale>
        }
      >
        <View style={styles.searchRow}>
          <SearchBar
            style={{ flex: 1 }}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search dishes, Telugu or type"
          />
          <PressableScale
            style={styles.exportBtn}
            onPress={handleExport}
            disabled={exporting || stock.length === 0}
            accessibilityLabel="Export menu as PDF"
            hitSlop={4}
          >
            {exporting ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <FileDown size={20} color={Colors.primary} strokeWidth={2.1} />
            )}
          </PressableScale>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={styles.chipScroll}
        >
          <Chip label="All" count={stock.length} active={activeCategory === ALL} onPress={() => setActiveCategory(ALL)} />
          {categories.map((c) => (
            <Chip
              key={c.key}
              label={typeLabel(c.value)}
              count={c.count}
              active={activeCategory === c.key}
              onPress={() => setActiveCategory(c.key)}
            />
          ))}
          {hiddenCount > 0 && (
            <Chip
              icon={EyeOff}
              label="Hidden"
              count={hiddenCount}
              active={activeCategory === HIDDEN}
              onPress={() => setActiveCategory(HIDDEN)}
            />
          )}
        </ScrollView>
      </ScreenHeader>

      {isLoading ? (
        <View style={styles.listContent}>
          {[0, 1, 2, 3].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </View>
      ) : error && stock.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load the menu"
          message="Check your connection and try again."
          actionLabel="Retry"
          onAction={onRefresh}
        />
      ) : (
        <FlatList
          data={filteredMenu}
          renderItem={({ item }) => (
            <MenuItemCard item={item} pending={!!pendingIds[item.id]} onEdit={handleEdit} onToggle={handleToggleStatus} />
          )}
          keyExtractor={(item) => item.id}
          extraData={pendingIds}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />
          }
          ListEmptyComponent={
            <EmptyState
              icon={UtensilsCrossed}
              title={hasFilter ? 'No dishes match' : 'Your menu is empty'}
              message={hasFilter ? 'Try a different search or category.' : 'Add your first dish to start building the menu.'}
              actionLabel={hasFilter ? 'Clear filters' : 'Add dish'}
              onAction={hasFilter ? resetFilters : handleAdd}
            />
          }
        />
      )}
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
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  exportBtn: {
    width: 48,
    height: 48,
    borderRadius: Radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.small,
  },
  chipScroll: { marginHorizontal: -Spacing.screen },
  chipRow: { gap: 8, paddingHorizontal: Spacing.screen, paddingTop: 12 },
  // Bottom padding clears the floating tab bar.
  listContent: { padding: Spacing.screen, paddingBottom: 112, flexGrow: 1 },
});

export default StockScreen;
