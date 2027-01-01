import React, { useState, useCallback, useMemo } from 'react';
import { StyleSheet, View, Text, FlatList, RefreshControl, Alert, Pressable } from 'react-native';
import {
  Plus,
  Phone,
  MapPin,
  MessageCircle,
  ClipboardList,
  MoreVertical,
  Users,
  SearchX,
  AlertTriangle,
  Mail,
} from 'lucide-react-native';
import { Colors, Fonts, Radii, Shadows, Spacing, TabularNums } from '../theme/colors';
import { useGetCustomersQuery, useDeleteCustomerMutation, Customer } from '../services/customerApi';
import { useAuth } from '../services/AuthContext';
import { hasPermission, Permissions } from '../utils/rbac';
import { useToast } from '../components/Toast';
import {
  Avatar,
  EmptyState,
  PressableScale,
  ScreenHeader,
  SearchBar,
  SkeletonCard,
} from '../components/ui';
import { openDialer, openWhatsApp } from '../components/customers/contactActions';

const CustomersScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');

  const {
    data: customers = [],
    isLoading,
    isFetching,
    error,
    refetch,
  } = useGetCustomersQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [deleteCustomer] = useDeleteCustomerMutation();

  // The Orders tab only exists for roles that can see it (see navigation/index.tsx).
  const canViewOrders = hasPermission(user?.role, Permissions.VIEW_ORDERS_TAB);
  // Supervisors can look up customers but not add, edit or delete them
  const canManage = hasPermission(user?.role, Permissions.MANAGE_CUSTOMERS);

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const filteredCustomers = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return customers;
    const queryDigits = query.replace(/\D/g, '');
    return customers.filter((customer) => {
      const phoneDigits = (customer.phone || '').replace(/\D/g, '');
      return (
        customer.name?.toLowerCase().includes(query) ||
        customer.phone?.toLowerCase().includes(query) ||
        (queryDigits.length >= 3 && phoneDigits.includes(queryDigits)) ||
        customer.address?.toLowerCase().includes(query) ||
        (customer as any).email?.toLowerCase().includes(query)
      );
    });
  }, [customers, searchQuery]);

  const handleEdit = useCallback((customer: Customer) => {
    navigation.navigate('CustomerForm', { customer });
  }, [navigation]);

  const handleAdd = useCallback(() => {
    navigation.navigate('CustomerForm');
  }, [navigation]);

  const handleBack = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('Home');
  }, [navigation]);

  const handleCall = useCallback(async (phone?: string) => {
    if (!phone) return;
    const ok = await openDialer(phone);
    if (!ok) showToast('Could not open the phone dialer', 'error');
  }, [showToast]);

  const handleWhatsApp = useCallback(async (customer: Customer) => {
    if (!customer.phone) return;
    const ok = await openWhatsApp(customer.phone);
    if (!ok) showToast('Could not open WhatsApp', 'error');
  }, [showToast]);

  const handleViewOrders = useCallback((id: string) => {
    navigation.navigate('Orders', { screen: 'OrdersHome', params: { customerId: id } });
  }, [navigation]);

  const confirmDelete = useCallback((customer: Customer) => {
    Alert.alert(
      'Delete customer',
      `Delete ${customer.name || 'this customer'}? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCustomer(customer.id).unwrap();
              showToast('Customer deleted', 'success');
            } catch (err: any) {
              // The server refuses to delete customers that still have orders and explains why in `details`.
              const msg = err?.data?.details || err?.data?.error || 'Failed to delete customer';
              Alert.alert('Could not delete', msg);
            }
          },
        },
      ]
    );
  }, [deleteCustomer, showToast]);

  const openMenu = useCallback((customer: Customer) => {
    Alert.alert(customer.name || 'Customer', customer.phone || undefined, [
      { text: 'Edit details', onPress: () => handleEdit(customer) },
      ...(canViewOrders ? [{ text: 'View orders', onPress: () => handleViewOrders(customer.id) }] : []),
      { text: 'Delete customer', style: 'destructive' as const, onPress: () => confirmDelete(customer) },
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }, [canViewOrders, confirmDelete, handleEdit, handleViewOrders]);

  const renderCustomerItem = ({ item }: { item: Customer }) => {
    const hasPhone = !!item.phone?.trim();
    const email = (item as any).email as string | undefined;
    return (
      <PressableScale
        style={styles.card}
        onPress={canManage ? () => handleEdit(item) : undefined}
        scaleTo={canManage ? 0.985 : 1}
        accessibilityLabel={canManage ? `Edit ${item.name}` : item.name}
      >
        <View style={styles.cardTop}>
          <Avatar name={item.name} size={46} />
          <View style={styles.cardInfo}>
            <Text style={styles.name} numberOfLines={1}>{item.name || 'Unnamed customer'}</Text>
            <View style={styles.metaRow}>
              <Phone size={13} color={Colors.textTertiary} strokeWidth={2.2} />
              <Text style={[styles.metaText, !hasPhone && styles.metaMissing]} numberOfLines={1}>
                {hasPhone ? item.phone : 'No phone number'}
              </Text>
            </View>
          </View>
          {canManage && (
          <Pressable
            onPress={() => openMenu(item)}
            style={({ pressed }) => [styles.menuBtn, pressed && { backgroundColor: Colors.surfaceSubtle }]}
            accessibilityRole="button"
            accessibilityLabel={`More actions for ${item.name}`}
            hitSlop={4}
          >
            <MoreVertical size={20} color={Colors.textSecondary} />
          </Pressable>
          )}
        </View>

        <View style={styles.details}>
          <View style={styles.detailRow}>
            <MapPin size={14} color={Colors.textTertiary} strokeWidth={2.2} style={styles.detailIcon} />
            <Text style={[styles.detailText, !item.address && styles.metaMissing]} numberOfLines={2}>
              {item.address || 'No address saved'}
            </Text>
          </View>
          {!!email && (
            <View style={styles.detailRow}>
              <Mail size={14} color={Colors.textTertiary} strokeWidth={2.2} style={styles.detailIcon} />
              <Text style={styles.detailText} numberOfLines={1}>{email}</Text>
            </View>
          )}
        </View>

        <View style={styles.actions}>
          <ActionButton
            icon={Phone}
            label="Call"
            tint={Colors.text}
            bg={Colors.surfaceSubtle}
            disabled={!hasPhone}
            onPress={() => handleCall(item.phone)}
          />
          <ActionButton
            icon={MessageCircle}
            label="WhatsApp"
            tint={Colors.success}
            bg={Colors.successLight}
            disabled={!hasPhone}
            onPress={() => handleWhatsApp(item)}
          />
          {canViewOrders && (
            <ActionButton
              icon={ClipboardList}
              label="Orders"
              tint={Colors.text}
              bg={Colors.surfaceSubtle}
              onPress={() => handleViewOrders(item.id)}
            />
          )}
        </View>
      </PressableScale>
    );
  };

  const isSearching = searchQuery.trim().length > 0;
  const subtitle = isLoading
    ? 'Loading…'
    : isSearching
    ? `${filteredCustomers.length} of ${customers.length} customers`
    : `${customers.length} ${customers.length === 1 ? 'customer' : 'customers'} saved`;

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Customers"
        subtitle={subtitle}
        onBack={navigation.canGoBack() ? handleBack : undefined}
        right={
          canManage ? (
            <PressableScale style={styles.newBtn} onPress={handleAdd} accessibilityLabel="Add customer">
              <Plus size={18} color={Colors.white} strokeWidth={2.6} />
              <Text style={styles.newBtnText}>New</Text>
            </PressableScale>
          ) : undefined
        }
      >
        <SearchBar
          style={styles.search}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search name, phone or area"
        />
      </ScreenHeader>

      {isLoading ? (
        <View style={styles.list}>
          {[0, 1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </View>
      ) : error && customers.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load customers"
          message="Check your connection and try again."
          actionLabel="Retry"
          onAction={onRefresh}
        />
      ) : (
        <FlatList
          data={filteredCustomers}
          renderItem={renderCustomerItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={
            <RefreshControl refreshing={isFetching && !isLoading} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />
          }
          ListEmptyComponent={
            isSearching ? (
              <EmptyState
                icon={SearchX}
                title="No matches"
                message={`No customer matches "${searchQuery.trim()}".`}
                actionLabel="Clear search"
                onAction={() => setSearchQuery('')}
              />
            ) : (
              <EmptyState
                icon={Users}
                title="No customers yet"
                message="Customers you add will appear here with quick call and WhatsApp actions."
                actionLabel={canManage ? 'Add customer' : undefined}
                onAction={handleAdd}
              />
            )
          }
        />
      )}
    </View>
  );
};

const ActionButton = ({
  icon: Icon,
  label,
  tint,
  bg,
  onPress,
  disabled,
}: {
  icon: any;
  label: string;
  tint: string;
  bg: string;
  onPress: () => void;
  disabled?: boolean;
}) => (
  <PressableScale
    style={[styles.actionBtn, { backgroundColor: bg }]}
    onPress={onPress}
    disabled={disabled}
    scaleTo={0.95}
    accessibilityLabel={label}
  >
    <Icon size={15} color={tint} strokeWidth={2.3} />
    <Text style={[styles.actionText, { color: tint }]} numberOfLines={1}>{label}</Text>
  </PressableScale>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.primary,
  },
  newBtnText: { fontFamily: Fonts.semiBold, color: Colors.white, fontSize: 13 },
  search: { marginTop: 10 },

  list: { paddingHorizontal: Spacing.screen, paddingTop: 10, paddingBottom: 32, flexGrow: 1 },

  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardInfo: { flex: 1, minWidth: 0 },
  name: { fontFamily: Fonts.semiBold, fontSize: 14.5, color: Colors.text, letterSpacing: -0.2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  metaText: { fontFamily: Fonts.regular, flex: 1, fontSize: 12, color: Colors.textSecondary, ...TabularNums },
  metaMissing: { color: Colors.textTertiary, fontStyle: 'italic' },
  menuBtn: {
    width: 34,
    height: 34,
    marginRight: -6,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },

  details: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.borderLight,
    gap: 4,
  },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  detailIcon: { marginTop: 2 },
  detailText: { fontFamily: Fonts.regular, flex: 1, fontSize: 12, color: Colors.textSecondary, lineHeight: 16 },

  actions: { flexDirection: 'row', gap: 6, marginTop: 9 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 6,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  actionText: { fontFamily: Fonts.semiBold, fontSize: 12, flexShrink: 1 },
});

export default CustomersScreen;
