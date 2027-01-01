import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import {
  ChevronRight,
  ClipboardList,
  Users,
  UtensilsCrossed,
  CalendarDays,
  ChefHat,
  FileText,
  Inbox,
  Truck,
  Receipt,
  Wallet,
  Package,
  HardHat,
  UserCheck,
  UserCog,
  Bell,
  ChartColumn,
  PiggyBank,
  Milk,
  Plus,
  Layers,
  Calculator,
  MessageSquareText,
  Box,
  Sparkles,
  Palette,
  ShoppingCart,
} from 'lucide-react-native';
import { Colors, Fonts, Radii, TabularNums } from '../theme/colors';
import { AppSheet, SearchBar, StatusBadge, formatINRCompact, formatShortDate } from './ui';
import { hasPermission, Permissions } from '../utils/rbac';

type Props = {
  visible: boolean;
  onClose: () => void;
  navigation: any;
  userRole?: string;
  orders?: any[];
  customers?: any[];
  menuItems?: any[];
};

const QUICK_MODULES = [
  { label: 'New order', hint: 'Create catering booking', icon: Plus, permission: Permissions.CREATE_ORDER, nav: (n: any) => n.navigate('Orders', { screen: 'NewOrder' }) },
  { label: 'Event calendar', hint: 'Month & agenda view', icon: CalendarDays, permission: Permissions.VIEW_EVENT_CALENDAR, nav: (n: any) => n.navigate('MoreStack', { screen: 'EventCalendar' }) },
  { label: 'Kitchen prep', hint: 'Daily cooking sheet', icon: ChefHat, permission: Permissions.VIEW_KITCHEN_PREP, nav: (n: any) => n.navigate('MoreStack', { screen: 'KitchenPrep' }) },
  { label: 'Shopping list', hint: 'Materials for coming events', icon: ShoppingCart, permission: Permissions.VIEW_FINANCIALS, nav: (n: any) => n.navigate('MoreStack', { screen: 'ShoppingList' }) },
  { label: 'Bills & invoices', hint: 'Receivables & dues', icon: Receipt, permission: Permissions.VIEW_BILLS_TAB, nav: (n: any) => n.navigate('Bills') },
  { label: 'Analytics', hint: 'Revenue & margins', icon: ChartColumn, permission: Permissions.VIEW_ANALYTICS, nav: (n: any) => n.navigate('MoreStack', { screen: 'Analytics' }) },
  { label: 'Profit by event', hint: 'Per-order margin', icon: PiggyBank, permission: Permissions.VIEW_ANALYTICS, nav: (n: any) => n.navigate('MoreStack', { screen: 'OrderFinancials' }) },
  { label: 'Hall expenses', hint: 'On-site purchases', icon: Milk, permission: Permissions.LOG_HALL_EXPENSE, nav: (n: any) => n.navigate('MoreStack', { screen: 'HallExpenses' }) },
  { label: 'Expenses', hint: 'Cash & purchases', icon: Wallet, permission: Permissions.MANAGE_EXPENSES, nav: (n: any) => n.navigate('MoreStack', { screen: 'Expenses' }) },
  { label: 'Quotations', hint: 'Pending estimates', icon: FileText, permission: Permissions.MANAGE_QUOTATIONS, nav: (n: any) => n.navigate('MoreStack', { screen: 'Quotations' }) },
  { label: 'Enquiries', hint: 'Customer leads', icon: Inbox, permission: Permissions.MANAGE_ENQUIRIES, nav: (n: any) => n.navigate('MoreStack', { screen: 'Enquiries' }) },
  { label: 'Delivery', hint: 'Dispatch & routes', icon: Truck, permission: Permissions.VIEW_DELIVERY_TAB, nav: (n: any) => n.navigate('Delivery') },
  { label: 'Customers', hint: 'Client directory', icon: Users, permission: Permissions.MANAGE_CUSTOMERS, nav: (n: any) => n.navigate('MoreStack', { screen: 'Customers' }) },
  { label: 'Menu & stock', hint: 'Catalogue & pricing', icon: UtensilsCrossed, permission: Permissions.MANAGE_MENU_STOCK, nav: (n: any) => n.navigate('MoreStack', { screen: 'Stock' }) },
  { label: 'Inventory', hint: 'Materials & vessels', icon: Package, permission: Permissions.MANAGE_INVENTORY, nav: (n: any) => n.navigate('MoreStack', { screen: 'Materials' }) },
  { label: 'Workforce', hint: 'Dues & payouts', icon: HardHat, permission: Permissions.MANAGE_WORKFORCE, nav: (n: any) => n.navigate('MoreStack', { screen: 'Workforce' }) },
  { label: 'Supervisors', hint: 'Event staff', icon: UserCheck, permission: Permissions.MANAGE_WORKFORCE, nav: (n: any) => n.navigate('MoreStack', { screen: 'Supervisors' }) },
  { label: 'App users', hint: 'Roles & login PINs', icon: UserCog, permission: Permissions.MANAGE_USERS, nav: (n: any) => n.navigate('MoreStack', { screen: 'Users' }) },
  { label: 'Alerts', hint: 'Payments & low stock', icon: Bell, permission: Permissions.VIEW_ALERTS, nav: (n: any) => n.navigate('MoreStack', { screen: 'Alerts' }) },
  { label: 'Menu packages', hint: 'Rate cards & PDF brochures', icon: Layers, permission: Permissions.MANAGE_MENU_STOCK, nav: (n: any) => n.navigate('MoreStack', { screen: 'Packages' }) },
  { label: 'Cost & materials', hint: 'Ingredient & margin calculator', icon: Calculator, permission: Permissions.VIEW_FINANCIALS, nav: (n: any) => n.navigate('MoreStack', { screen: 'IngredientCalc' }) },
  { label: 'Vessel tracker', hint: 'Equipment & return log', icon: Box, permission: Permissions.MANAGE_ORDERS, nav: (n: any) => n.navigate('MoreStack', { screen: 'Vessels' }) },
  { label: 'Client feedback', hint: 'Ratings & referrals', icon: MessageSquareText, permission: Permissions.MANAGE_ORDERS, nav: (n: any) => n.navigate('MoreStack', { screen: 'Feedback' }) },
  { label: 'SKC assistant', hint: 'Ask about dues, prep & quotes', icon: Sparkles, permission: Permissions.VIEW_FINANCIALS, nav: (n: any) => n.navigate('MoreStack', { screen: 'Assistant' }) },
  { label: 'Poster studio', hint: 'Festival greetings & HD posters', icon: Palette, permission: Permissions.VIEW_FINANCIALS, nav: (n: any) => n.navigate('MoreStack', { screen: 'PosterStudio' }) },
];

export const GlobalSearchModal = ({
  visible,
  onClose,
  navigation,
  userRole,
  orders = [],
  customers = [],
  menuItems = [],
}: Props) => {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const canOrders = hasPermission(userRole, Permissions.VIEW_ORDERS_TAB);
  const canMoney = hasPermission(userRole, Permissions.VIEW_DASHBOARD_STATS);
  const canCustomers = hasPermission(userRole, Permissions.VIEW_CUSTOMERS);
  const canMenu = hasPermission(userRole, Permissions.MANAGE_MENU_STOCK);
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (navTimerRef.current) clearTimeout(navTimerRef.current);
  }, []);

  const matchedModules = useMemo(() => {
    const allowed = QUICK_MODULES.filter((m) => hasPermission(userRole, m.permission));
    if (!q) return allowed.slice(0, 6);
    return allowed.filter((m) => m.label.toLowerCase().includes(q) || m.hint.toLowerCase().includes(q)).slice(0, 6);
  }, [q, userRole]);

  const matchedOrders = useMemo(() => {
    if (!q || !canOrders) return [];
    return orders
      .filter((o) => {
        const name = String(o.customer?.name || '').toLowerCase();
        const event = String(o.eventName || '').toLowerCase();
        const venue = String(o.venue || o.address || '').toLowerCase();
        const id = String(o.id || '').toLowerCase();
        return name.includes(q) || event.includes(q) || venue.includes(q) || id.includes(q);
      })
      .slice(0, 5);
  }, [q, orders, canOrders]);

  const matchedCustomers = useMemo(() => {
    if (!q || !canCustomers) return [];
    return customers
      .filter((c) => String(c.name || '').toLowerCase().includes(q) || String(c.phone || '').includes(q))
      .slice(0, 4);
  }, [q, customers, canCustomers]);

  const matchedDishes = useMemo(() => {
    if (!q || !canMenu) return [];
    return menuItems
      .filter((m) => String(m.name || '').toLowerCase().includes(q) || String(m.nameTelugu || '').toLowerCase().includes(q))
      .slice(0, 4);
  }, [q, menuItems, canMenu]);

  const run = (fn: () => void) => {
    setQuery('');
    onClose();
    if (navTimerRef.current) clearTimeout(navTimerRef.current);
    // Wait for AppSheet exit animation (~180ms) before navigating so the Modal doesn't drop touches.
    navTimerRef.current = setTimeout(fn, 220);
  };

  const hasAny = matchedModules.length > 0 || matchedOrders.length > 0 || matchedCustomers.length > 0 || matchedDishes.length > 0;

  return (
    <AppSheet
      visible={visible}
      onClose={() => {
        setQuery('');
        onClose();
      }}
      title="Quick search"
      subtitle="Jump to orders, clients, dishes, or tools"
      showClose
      maxBodyHeight={460}
      avoidKeyboard
    >
      <SearchBar
        value={query}
        onChangeText={setQuery}
        placeholder="Search order ID, client, dish, or screen…"
        autoFocus
        style={{ marginBottom: 14 }}
      />

      {!hasAny && (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No matches for "{query.trim()}"</Text>
        </View>
      )}

      {matchedOrders.length > 0 && (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>ORDERS</Text>
          {matchedOrders.map((o) => (
            <Pressable
              key={o.id}
              onPress={() => run(() => navigation.navigate('Orders', { screen: 'OrderDetail', params: { order: o } }))}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <View style={styles.iconBox}>
                <ClipboardList size={16} color={Colors.textSecondary} strokeWidth={1.8} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{o.customer?.name || 'Walk-in customer'}</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  #{String(o.id || '').slice(-6).toUpperCase()} · {formatShortDate(o.eventDate || o.createdAt)}
                  {o.eventName ? ` · ${o.eventName}` : ''}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 3 }}>
                {canMoney && <Text style={styles.amount}>{formatINRCompact(o.totalAmount)}</Text>}
                <StatusBadge status={o.status} size="sm" />
              </View>
            </Pressable>
          ))}
        </View>
      )}

      {matchedCustomers.length > 0 && (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>CUSTOMERS</Text>
          {matchedCustomers.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => run(() => navigation.navigate('Orders', { screen: 'OrdersHome', params: { customerId: c.id } }))}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <View style={styles.iconBox}>
                <Users size={16} color={Colors.textSecondary} strokeWidth={1.8} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{c.name}</Text>
                <Text style={styles.rowSub} numberOfLines={1}>{c.phone || 'No phone'}</Text>
              </View>
              <ChevronRight size={16} color={Colors.textTertiary} />
            </Pressable>
          ))}
        </View>
      )}

      {matchedDishes.length > 0 && (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>MENU</Text>
          {matchedDishes.map((m) => (
            <Pressable
              key={m.id}
              onPress={() => run(() => navigation.navigate('MoreStack', { screen: 'Stock' }))}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <View style={styles.iconBox}>
                <UtensilsCrossed size={16} color={Colors.textSecondary} strokeWidth={1.8} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{m.name}</Text>
                {!!m.category && <Text style={styles.rowSub} numberOfLines={1}>{m.category}</Text>}
              </View>
              {!!m.price && <Text style={styles.amount}>{formatINRCompact(m.price)}</Text>}
            </Pressable>
          ))}
        </View>
      )}

      {matchedModules.length > 0 && (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>{q ? 'TOOLS' : 'QUICK JUMP'}</Text>
          {matchedModules.map((m) => (
            <Pressable
              key={m.label}
              onPress={() => run(() => m.nav(navigation))}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <View style={styles.iconBox}>
                <m.icon size={16} color={Colors.textSecondary} strokeWidth={1.8} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{m.label}</Text>
                <Text style={styles.rowSub} numberOfLines={1}>{m.hint}</Text>
              </View>
              <ChevronRight size={16} color={Colors.textTertiary} />
            </Pressable>
          ))}
        </View>
      )}
    </AppSheet>
  );
};

const styles = StyleSheet.create({
  group: { marginBottom: 14 },
  groupTitle: {
    fontFamily: Fonts.bold,
    fontSize: 10.5,
    letterSpacing: 0.8,
    color: Colors.textTertiary,
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: Radii.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.borderLight,
  },
  rowPressed: {
    backgroundColor: Colors.surfaceSubtle,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: Radii.sm,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontFamily: Fonts.semiBold, fontSize: 14, color: Colors.text },
  rowSub: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textSecondary, marginTop: 1, ...TabularNums },
  amount: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.text, ...TabularNums },
  empty: { paddingVertical: 28, alignItems: 'center' },
  emptyText: { fontFamily: Fonts.medium, fontSize: 13.5, color: Colors.textSecondary },
});
