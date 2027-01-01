import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { StyleSheet, View, Text, SectionList, RefreshControl, ScrollView, Alert, Pressable } from 'react-native';
import { AlertTriangle, CalendarDays, Layers, Plus, Wallet, X } from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing, Typography } from '../theme/colors';
import { useToast } from '../components/Toast';
import {
  Chip,
  EmptyState,
  IconButton,
  PressableScale,
  ScreenHeader,
  SearchBar,
  SkeletonCard,
  Skeleton,
  formatINRCompact,
} from '../components/ui';
import {
  useGetExpensesQuery,
  useCreateExpenseMutation,
  useUpdateExpenseMutation,
  useDeleteExpenseMutation,
} from '../services/adminApi';
import { useGetOrdersQuery } from '../services/orderApi';
import ExpenseCard from '../components/expenses/ExpenseCard';
import ExpenseSummary, { CategoryTotal } from '../components/expenses/ExpenseSummary';
import ExpenseFormSheet, { ExpenseFormValues, emptyExpenseForm } from '../components/expenses/ExpenseFormSheet';
import EventFilterSheet from '../components/expenses/EventFilterSheet';
import {
  EXPENSE_CATEGORIES,
  PERIODS,
  PeriodId,
  categoryKey,
  dayKey,
  dayLabel,
  getCategoryMeta,
  getExpenseAmounts,
  getExpenseId,
  getExpenseOrderId,
  getOrderLabel,
  isInPeriod,
  matchesOrder,
} from '../components/expenses/expenseMeta';

/** Clears the bottom tab bar (plus a little breathing room) so the last card is never hidden. */
const LIST_BOTTOM_PADDING = 112;

const ExpensesScreen = ({ route, navigation }: any) => {
  const { showToast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('all');
  const [period, setPeriod] = useState<PeriodId>('all');
  const [showOrderFilterModal, setShowOrderFilterModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Queries & Mutations
  const {
    data: expenses = [],
    isLoading: loadingExpenses,
    isError,
    refetch,
  } = useGetExpensesQuery(undefined, { refetchOnMountOrArgChange: true });

  const { data: orders = [] } = useGetOrdersQuery();

  const [createExpense, { isLoading: isCreating }] = useCreateExpenseMutation();
  const [updateExpense, { isLoading: isUpdating }] = useUpdateExpenseMutation();
  const [deleteExpense, { isLoading: isDeleting }] = useDeleteExpenseMutation();

  // Form sheet state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [formInitial, setFormInitial] = useState<ExpenseFormValues>(() => emptyExpenseForm());

  const openAddModal = useCallback((orderId: string = '') => {
    setEditingExpenseId(null);
    setFormInitial(emptyExpenseForm(orderId));
    setModalVisible(true);
  }, []);

  const openEditModal = useCallback((expense: any) => {
    if (expense.isBulkExpense) {
      Alert.alert('Bulk expense', 'Bulk expenses with multiple order allocations must be edited on the web dashboard to keep allocations in sync.');
      return;
    }
    const parsedDate = expense.paymentDate ? new Date(expense.paymentDate) : null;
    const safeDate = parsedDate && !isNaN(parsedDate.getTime()) ? parsedDate : new Date();
    const status = expense.paymentStatus || 'pending';
    const hasPaid = expense.paidAmount !== undefined && expense.paidAmount !== null && expense.paidAmount !== '';
    setEditingExpenseId(getExpenseId(expense));
    setFormInitial({
      orderId: expense.orderId || expense.order?.id || '',
      category: expense.category || 'other',
      recipient: expense.recipient || '',
      amount: expense.amount ? String(expense.amount) : '',
      paidAmount: hasPaid ? String(expense.paidAmount) : status === 'paid' && expense.amount ? String(expense.amount) : '',
      paymentStatus: status,
      paymentDate: safeDate,
      description: expense.description || expense.notes || '',
    });
    setModalVisible(true);
  }, []);

  // Close any open sheet when the user leaves the screen, so nothing is left floating on return.
  // (Done on blur rather than focus: closing on focus raced with `openAddModal` from route params.)
  useFocusEffect(
    useCallback(() => {
      return () => {
        setShowOrderFilterModal(false);
        setModalVisible(false);
      };
    }, [])
  );

  // Route params from other screens, e.g. OrderDetail → { initialOrderId, openAddModal: true }
  useEffect(() => {
    if (route.params?.initialOrderId) {
      setSelectedOrderId(route.params.initialOrderId);
      setPeriod('all');
    }
    if (route.params?.openAddModal) {
      openAddModal(route.params.initialOrderId || '');
      navigation.setParams?.({ openAddModal: undefined });
    }
  }, [route.params, openAddModal, navigation]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);

  /* ---------------- Save / delete ---------------- */

  const handleSaveExpense = async (values: ExpenseFormValues) => {
    const amountText = values.amount.trim();
    const parsedAmount = Number(amountText);
    if (!amountText || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      Alert.alert('Required', 'Please enter a valid expense amount');
      return;
    }
    const amount = parsedAmount;

    // The backend derives the status from paidAmount, so send a paid amount that matches the chosen status.
    let paidAmount = amount;
    if (values.paymentStatus === 'pending') {
      paidAmount = 0;
    } else if (values.paymentStatus === 'partial') {
      const paidText = values.paidAmount.trim();
      const paid = Number(paidText);
      if (!paidText || isNaN(paid) || paid <= 0) {
        Alert.alert('Required', 'Please enter how much has been paid so far');
        return;
      }
      if (paid >= amount) {
        Alert.alert('Check amounts', 'A partial payment must be less than the total amount. Choose "Paid" if it is fully paid.');
        return;
      }
      paidAmount = paid;
    }

    try {
      const payload: any = {
        category: values.category,
        amount,
        paidAmount,
        paymentStatus: values.paymentStatus,
        paymentDate: values.paymentDate.toISOString(),
      };

      if (editingExpenseId) {
        // Send cleared text fields as '' (stored as null) so they can actually be removed on edit,
        // and orderId: null so an expense can be detached from its event.
        payload.recipient = values.recipient.trim();
        payload.description = values.description.trim();
        payload.orderId = values.orderId || null;
        await updateExpense({ id: editingExpenseId, ...payload }).unwrap();
        showToast('Expense updated successfully!', 'success');
      } else {
        payload.recipient = values.recipient.trim() || undefined;
        payload.description = values.description.trim() || undefined;
        if (values.orderId) payload.orderId = values.orderId;
        await createExpense(payload).unwrap();
        showToast('Expense recorded successfully!', 'success');
      }

      setModalVisible(false);
      refetch();
    } catch (err: any) {
      console.error('Failed to save expense:', err);
      Alert.alert('Error', err?.data?.error || err?.data?.message || 'Failed to save expense record');
    }
  };

  const handleDeleteExpense = (id: string, onDeleted?: () => void) => {
    Alert.alert('Delete Expense', 'Are you sure you want to delete this expense record?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteExpense(id).unwrap();
            showToast('Expense deleted successfully', 'success');
            onDeleted?.();
            refetch();
          } catch (err) {
            Alert.alert('Error', 'Failed to delete expense');
          }
        },
      },
    ]);
  };

  /* ---------------- Filtering & metrics ---------------- */

  const orderById = useMemo(() => {
    const map: Record<string, any> = {};
    orders.forEach((o: any) => {
      map[o.id] = o;
    });
    return map;
  }, [orders]);

  const scopedOrderId = selectedOrderId !== 'all' ? selectedOrderId : undefined;

  // Period + event + search (everything except category) — the category breakdown is built from this.
  const scopedExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((expense: any) => {
      if (!isInPeriod(expense.paymentDate || expense.createdAt, period)) return false;
      if (scopedOrderId && !matchesOrder(expense, scopedOrderId)) return false;
      if (q) {
        const linked = orderById[getExpenseOrderId(expense) || ''];
        const haystack = [
          expense.description,
          expense.notes,
          expense.recipient,
          expense.category,
          getCategoryMeta(expense.category).label,
          expense.order?.eventName,
          expense.order?.customer?.name,
          linked?.eventName,
          linked?.customer?.name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      }
      return true;
    });
  }, [expenses, period, scopedOrderId, searchQuery, orderById]);

  const filteredExpenses = useMemo(
    () =>
      selectedCategory === 'all'
        ? scopedExpenses
        : scopedExpenses.filter((e: any) => categoryKey(e.category) === selectedCategory),
    [scopedExpenses, selectedCategory]
  );

  const stats = useMemo(() => {
    let totalSpent = 0;
    let totalPaid = 0;
    let totalPending = 0;
    filteredExpenses.forEach((exp: any) => {
      const { amount, paid, balance } = getExpenseAmounts(exp, scopedOrderId);
      totalSpent += amount;
      totalPaid += paid;
      totalPending += balance;
    });
    return { totalSpent, totalPaid, totalPending, count: filteredExpenses.length };
  }, [filteredExpenses, scopedOrderId]);

  const breakdown = useMemo(() => {
    const map: Record<string, CategoryTotal> = {};
    let total = 0;
    scopedExpenses.forEach((exp: any) => {
      const key = categoryKey(exp.category);
      const { amount } = getExpenseAmounts(exp, scopedOrderId);
      if (!map[key]) map[key] = { key, label: getCategoryMeta(exp.category).label, amount: 0, count: 0 };
      map[key].amount += amount;
      map[key].count += 1;
      total += amount;
    });
    return { rows: Object.values(map).sort((a, b) => b.amount - a.amount), total };
  }, [scopedExpenses, scopedOrderId]);

  // Category chips: the standard set, plus any custom categories present in the data.
  const categoryChips = useMemo(() => {
    const counts: Record<string, number> = {};
    scopedExpenses.forEach((e: any) => {
      const k = categoryKey(e.category);
      counts[k] = (counts[k] || 0) + 1;
    });
    const extra: { id: string; label: string; icon: any }[] = [];
    expenses.forEach((e: any) => {
      const k = categoryKey(e.category);
      if (!EXPENSE_CATEGORIES.some((c) => c.id === k) && !extra.some((x) => x.id === k)) {
        extra.push(getCategoryMeta(e.category));
      }
    });
    return [...EXPENSE_CATEGORIES, ...extra].map((c) => ({ id: c.id, label: c.label, icon: c.icon, count: counts[c.id] || 0 }));
  }, [expenses, scopedExpenses]);

  const sections = useMemo(() => {
    const sorted = [...filteredExpenses].sort((a: any, b: any) => {
      const ta = a.paymentDate ? new Date(a.paymentDate).getTime() : -Infinity;
      const tb = b.paymentDate ? new Date(b.paymentDate).getTime() : -Infinity;
      const na = isNaN(ta) ? -Infinity : ta;
      const nb = isNaN(tb) ? -Infinity : tb;
      if (na === nb) return 0;
      return nb - na;
    });
    const groups: { key: string; title: string; total: number; data: any[] }[] = [];
    sorted.forEach((exp: any) => {
      const key = dayKey(exp.paymentDate);
      let group = groups[groups.length - 1];
      if (!group || group.key !== key) {
        group = { key, title: dayLabel(key), total: 0, data: [] };
        groups.push(group);
      }
      group.data.push(exp);
      group.total += getExpenseAmounts(exp, scopedOrderId).amount;
    });
    return groups;
  }, [filteredExpenses, scopedOrderId]);

  const selectedOrderObj = scopedOrderId ? orderById[scopedOrderId] : undefined;
  const selectedOrderLabel = selectedOrderObj ? getOrderLabel(selectedOrderObj) : 'Selected event';
  const periodLabel = PERIODS.find((p) => p.id === period)?.label || 'All time';
  const selectedCategoryLabel =
    selectedCategory !== 'all' ? categoryChips.find((c) => c.id === selectedCategory)?.label || getCategoryMeta(selectedCategory).label : null;

  const hasFilters = selectedCategory !== 'all' || selectedOrderId !== 'all' || period !== 'all' || !!searchQuery.trim();
  const clearFilters = () => {
    setSelectedCategory('all');
    setSelectedOrderId('all');
    setPeriod('all');
    setSearchQuery('');
  };

  /* ---------------- Render ---------------- */

  const renderExpenseItem = ({ item }: { item: any }) => {
    const expenseId = getExpenseId(item);
    const linkedOrder = orderById[getExpenseOrderId(item) || ''];
    const eventTitle = scopedOrderId
      ? null // already filtered to one event — don't repeat its name on every card
      : linkedOrder
        ? getOrderLabel(linkedOrder)
        : item.order?.eventName || null;

    return (
      <ExpenseCard
        item={item}
        amounts={getExpenseAmounts(item, scopedOrderId)}
        eventTitle={eventTitle}
        onEdit={() => openEditModal(item)}
        onDelete={() => handleDeleteExpense(expenseId)}
      />
    );
  };

  const listHeader = (
    <View>
      {!!scopedOrderId && (
        <View style={styles.eventBanner}>
          <View style={styles.eventBannerIcon}>
            <Layers size={16} color={Colors.primary} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.eventBannerLabel}>Showing expenses for</Text>
            <Text style={styles.eventBannerTitle} numberOfLines={1}>{selectedOrderLabel}</Text>
          </View>
          <Pressable
            onPress={() => setSelectedOrderId('all')}
            style={styles.eventBannerClear}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Show all events"
          >
            <X size={16} color={Colors.primary} strokeWidth={2.4} />
          </Pressable>
        </View>
      )}

      <ExpenseSummary
        heading={`${selectedCategoryLabel ? `${selectedCategoryLabel} · ` : 'Total spent · '}${periodLabel}`}
        total={stats.totalSpent}
        paid={stats.totalPaid}
        pending={stats.totalPending}
        count={stats.count}
        breakdown={breakdown.rows}
        breakdownTotal={breakdown.total}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={styles.chipScroller}
      >
        <Chip label="All" active={selectedCategory === 'all'} count={scopedExpenses.length} onPress={() => setSelectedCategory('all')} />
        {categoryChips.map((c) => (
          <Chip
            key={c.id}
            label={c.label}
            icon={c.icon}
            count={c.count}
            active={selectedCategory === c.id}
            onPress={() => setSelectedCategory(selectedCategory === c.id ? 'all' : c.id)}
          />
        ))}
      </ScrollView>
    </View>
  );

  const loadingView = (
    <View style={styles.listContent}>
      <View style={[styles.skeletonSummary, Shadows.small]}>
        <Skeleton width="45%" height={12} />
        <Skeleton width="65%" height={30} style={{ marginTop: 12 }} />
        <Skeleton height={6} style={{ marginTop: 18 }} />
        <Skeleton width="80%" height={12} style={{ marginTop: 16 }} />
      </View>
      {[0, 1, 2].map((i) => (
        <SkeletonCard key={i} />
      ))}
    </View>
  );

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Expenses"
        subtitle={`${stats.count} ${stats.count === 1 ? 'record' : 'records'} · ${formatINRCompact(stats.totalSpent)} · ${periodLabel}`}
        onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home'))}
        right={
          <PressableScale
            style={styles.addBtn}
            onPress={() => openAddModal(scopedOrderId || '')}
            accessibilityLabel="Record new expense"
          >
            <Plus size={18} color={Colors.white} strokeWidth={2.6} />
            <Text style={styles.addBtnText}>Add</Text>
          </PressableScale>
        }
      >
        <View style={styles.searchRow}>
          <SearchBar
            style={{ flex: 1 }}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search expenses"
          />
          <IconButton
            icon={Layers}
            onPress={() => setShowOrderFilterModal(true)}
            active={!!scopedOrderId}
            accessibilityLabel="Filter by event"
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.periodRow}
          style={{ marginHorizontal: -Spacing.screen }}
        >
          {PERIODS.map((p) => (
            <Chip
              key={p.id}
              label={p.label}
              icon={p.id === 'all' ? undefined : CalendarDays}
              active={period === p.id}
              onPress={() => setPeriod(p.id)}
            />
          ))}
        </ScrollView>
      </ScreenHeader>

      {loadingExpenses ? (
        loadingView
      ) : isError && expenses.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load expenses"
          message="Check your connection and try again."
          actionLabel="Retry"
          onAction={onRefresh}
        />
      ) : (
        <SectionList
          sections={sections}
          renderItem={renderExpenseItem}
          keyExtractor={(item, index) => String(getExpenseId(item) || index)}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={expenses.length > 0 ? listHeader : undefined}
          renderSectionHeader={({ section }: any) => (
            <View style={styles.dayHeader}>
              <Text style={styles.dayTitle} numberOfLines={1}>{section.title}</Text>
              <Text style={styles.dayMeta} numberOfLines={1}>
                {section.data.length} · {formatINRCompact(section.total)}
              </Text>
            </View>
          )}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />
          }
          ListEmptyComponent={
            <EmptyState
              icon={Wallet}
              title={hasFilters ? 'No matching expenses' : 'No expenses yet'}
              message={
                hasFilters
                  ? 'Try a different period, category or search.'
                  : 'Record payments to supervisors, chefs, labour and vendors to track event costs.'
              }
              actionLabel={hasFilters ? 'Clear filters' : 'Record first expense'}
              onAction={hasFilters ? clearFilters : () => openAddModal()}
            />
          }
        />
      )}

      <ExpenseFormSheet
        visible={modalVisible}
        isEditing={!!editingExpenseId}
        initial={formInitial}
        orders={orders}
        saving={isCreating || isUpdating}
        deleting={isDeleting}
        onClose={() => setModalVisible(false)}
        onSubmit={handleSaveExpense}
        onDelete={
          editingExpenseId ? () => handleDeleteExpense(editingExpenseId, () => setModalVisible(false)) : undefined
        }
      />

      <EventFilterSheet
        visible={showOrderFilterModal}
        orders={orders}
        selectedOrderId={selectedOrderId}
        onSelect={(id) => {
          setSelectedOrderId(id);
          setShowOrderFilterModal(false);
        }}
        onClose={() => setShowOrderFilterModal(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primary,
    ...Shadows.brandGlow,
  },
  addBtnText: { color: Colors.white, fontWeight: '800', fontSize: 14 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  periodRow: { gap: 8, paddingHorizontal: Spacing.screen, paddingTop: 12 },

  listContent: { padding: Spacing.screen, paddingBottom: LIST_BOTTOM_PADDING, flexGrow: 1 },

  eventBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    marginBottom: Spacing.md,
    borderRadius: Radii.lg,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.primarySoft,
  },
  eventBannerIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eventBannerLabel: { ...Typography.caption, color: Colors.textSecondary },
  eventBannerTitle: { ...Typography.bodyBold, color: Colors.primaryDark, marginTop: 1 },
  eventBannerClear: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },

  chipScroller: { marginHorizontal: -Spacing.screen, marginBottom: 4 },
  chipRow: { gap: 8, paddingHorizontal: Spacing.screen },

  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 16,
    paddingBottom: 10,
  },
  dayTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: Colors.text, letterSpacing: -0.2 },
  dayMeta: { fontSize: 12.5, fontWeight: '700', color: Colors.textSecondary },

  skeletonSummary: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
});

export default ExpensesScreen;
