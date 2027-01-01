import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Alert, Linking, Image, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch } from 'react-redux';
import {
  Users,
  UtensilsCrossed,
  Package,
  Wallet,
  UserCheck,
  ChevronRight,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Headphones,
  Truck,
  Receipt,
  Plus,
  CalendarDays,
  ChefHat,
  FileText,
  Inbox,
  ChartColumn,
  PiggyBank,
  HardHat,
  UserCog,
  Bell,
  Milk,
  Layers,
  Calculator,
  MessageSquareText,
  Box,
  Sparkles,
  Palette,
  ShoppingCart,
} from 'lucide-react-native';
import { Colors, Fonts, Radii, Shadows, Spacing } from '../theme/colors';
import { useAuth } from '../services/AuthContext';
import { useToast } from '../components/Toast';
import { hasPermission, Permissions } from '../utils/rbac';
import { ConfirmSheet, FadeInSection } from '../components/ui';
import { apiSlice } from '../services/apiSlice';

const LOGO = require('../assets/skc-logo.png');

const MoreScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const { signOut, user } = useAuth();
  const { showToast } = useToast();
  const [syncing, setSyncing] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
  }, []);

  const handleSync = () => {
    if (syncing) return;
    setSyncing(true);
    dispatch(
      apiSlice.util.invalidateTags([
        'Order', 'Customer', 'Product', 'Stock', 'Material', 'Supervisor', 'Expense', 'Workforce',
        'Analytics', 'Event', 'KitchenPrep', 'Enquiry', 'Quotation', 'WorkforcePayment', 'User', 'Alert',
      ])
    );
    syncTimerRef.current = setTimeout(() => {
      setSyncing(false);
      showToast('Refresh triggered for all modules', 'info', { title: 'Syncing' });
    }, 450);
  };

  const go = (screen: string) => () => navigation.navigate(screen);

  const moduleSections = [
    {
      title: 'SKC Agents & Studio',
      modules: [
        { id: 'Assistant', label: 'SKC assistant', subtitle: 'Ask about revenue, dues, prep & quotes', icon: Sparkles, primary: true, onPress: go('Assistant'), permission: Permissions.VIEW_FINANCIALS },
        { id: 'PosterStudio', label: 'Poster studio', subtitle: 'Branded festival greetings & HD flyers', icon: Palette, onPress: go('PosterStudio'), permission: Permissions.VIEW_FINANCIALS },
      ],
    },
    {
      title: 'Orders & Operations',
      modules: [
        { id: 'NewOrder', label: 'New order', subtitle: 'Create a catering booking', icon: Plus, primary: true, onPress: go('NewOrder'), permission: Permissions.CREATE_ORDER },
        { id: 'EventCalendar', label: 'Event calendar', subtitle: 'Month schedule & daily load', icon: CalendarDays, onPress: go('EventCalendar'), permission: Permissions.VIEW_EVENT_CALENDAR },
        { id: 'KitchenPrep', label: 'Kitchen prep', subtitle: 'Daily cooking sheet & checklist', icon: ChefHat, onPress: go('KitchenPrep'), permission: Permissions.VIEW_KITCHEN_PREP },
        { id: 'ShoppingList', label: 'Shopping list', subtitle: 'What to buy for coming events', icon: ShoppingCart, onPress: go('ShoppingList'), permission: Permissions.VIEW_FINANCIALS },
        { id: 'Quotations', label: 'Quotations', subtitle: 'Review & convert estimates', icon: FileText, onPress: go('Quotations'), permission: Permissions.MANAGE_QUOTATIONS },
        { id: 'Enquiries', label: 'Enquiries', subtitle: 'Incoming customer leads', icon: Inbox, onPress: go('Enquiries'), permission: Permissions.MANAGE_ENQUIRIES },
        { id: 'Delivery', label: 'Delivery & dispatch', subtitle: 'Venues, drivers & tracking', icon: Truck, onPress: () => navigation.navigate('Delivery'), permission: Permissions.VIEW_DELIVERY_TAB },
      ],
    },
    {
      title: 'Finance & Reporting',
      modules: [
        { id: 'Analytics', label: 'Analytics', subtitle: 'Revenue, expenses & trends', icon: ChartColumn, onPress: go('Analytics'), permission: Permissions.VIEW_ANALYTICS },
        { id: 'OrderFinancials', label: 'Profit by event', subtitle: 'Order-level cost & margin', icon: PiggyBank, onPress: go('OrderFinancials'), permission: Permissions.VIEW_ANALYTICS },
        { id: 'Bills', label: 'Bills & invoices', subtitle: 'Receivables & aging dues', icon: Receipt, onPress: () => navigation.navigate('Bills'), permission: Permissions.VIEW_BILLS_TAB },
        { id: 'Expenses', label: 'Expenses', subtitle: 'Purchases & cash ledger', icon: Wallet, onPress: go('Expenses'), permission: Permissions.MANAGE_EXPENSES },
        { id: 'HallExpenses', label: 'Hall expenses', subtitle: 'On-site milk, ice & buys', icon: Milk, onPress: go('HallExpenses'), permission: Permissions.LOG_HALL_EXPENSE },
      ],
    },
    {
      title: 'Catalogue & Clients',
      modules: [
        { id: 'Customers', label: 'Customers', subtitle: 'Client directory & contacts', icon: Users, onPress: go('Customers'), permission: Permissions.MANAGE_CUSTOMERS },
        { id: 'Stock', label: 'Menu & stock', subtitle: 'Dishes, categories & rates', icon: UtensilsCrossed, onPress: go('Stock'), permission: Permissions.MANAGE_MENU_STOCK },
        { id: 'Materials', label: 'Inventory', subtitle: 'Raw materials & vessels', icon: Package, onPress: go('Materials'), permission: Permissions.MANAGE_INVENTORY },
      ],
    },
    {
      title: 'Growth & Quality',
      modules: [
        { id: 'Packages', label: 'Menu packages', subtitle: 'Reusable rate cards & PDF brochures', icon: Layers, onPress: go('Packages'), permission: Permissions.MANAGE_MENU_STOCK },
        { id: 'IngredientCalc', label: 'Cost & materials', subtitle: 'Shopping qty & margin quote guide', icon: Calculator, onPress: go('IngredientCalc'), permission: Permissions.VIEW_FINANCIALS },
        { id: 'Vessels', label: 'Vessel tracker', subtitle: 'Track handis, cylinders & returns', icon: Box, onPress: go('Vessels'), permission: Permissions.MANAGE_ORDERS },
        { id: 'Feedback', label: 'Client feedback', subtitle: 'Ratings, kitchen notes & referrals', icon: MessageSquareText, onPress: go('Feedback'), permission: Permissions.MANAGE_ORDERS },
      ],
    },
    {
      title: 'Team & Administration',
      modules: [
        { id: 'Workforce', label: 'Workforce', subtitle: 'Dues, payouts & shifts', icon: HardHat, onPress: go('Workforce'), permission: Permissions.MANAGE_WORKFORCE },
        { id: 'Supervisors', label: 'Supervisors', subtitle: 'Assigned event supervisors', icon: UserCheck, onPress: go('Supervisors'), permission: Permissions.MANAGE_WORKFORCE },
        { id: 'Users', label: 'App users', subtitle: 'Roles & login PIN access', icon: UserCog, onPress: go('Users'), permission: Permissions.MANAGE_USERS },
        { id: 'Alerts', label: 'Alerts', subtitle: 'Payments, stock & notices', icon: Bell, onPress: go('Alerts'), permission: Permissions.VIEW_ALERTS },
      ],
    },
  ]
    .map((s) => ({ ...s, modules: s.modules.filter((m) => hasPermission(user?.role, m.permission)) }))
    .filter((s) => s.modules.length > 0);

  const settings = [
    {
      id: 'Refresh',
      label: 'Sync data & cache',
      hint: syncing ? 'Refreshing latest data…' : 'Invalidate cache and pull latest records',
      icon: RefreshCw,
      loading: syncing,
      onPress: handleSync,
    },
    {
      id: 'Security',
      label: 'Account details',
      hint: `Signed in as ${user?.role ? user.role.replace(/_/g, ' ') : 'staff'}`,
      icon: ShieldCheck,
      onPress: () =>
        Alert.alert(
          'Account Details',
          `Logged in as: ${user?.username || 'User'}\nRole: ${(user?.role || 'staff').replace(/_/g, ' ').toUpperCase()}`,
          [{ text: 'OK' }]
        ),
    },
    {
      id: 'Help',
      label: 'Help & support',
      hint: 'Contact the SKC operations desk',
      icon: Headphones,
      onPress: () =>
        Alert.alert(
          'Srivatsasa & Koundinya Caterers Support',
          'Phone: 9866525102\nEmail: pujyasri1989cya@gmail.com',
          [
            { text: 'Call', onPress: () => Linking.openURL('tel:9866525102').catch(() => showToast('Could not open dialer', 'error')) },
            { text: 'Email', onPress: () => Linking.openURL('mailto:pujyasri1989cya@gmail.com').catch(() => showToast('Could not open email app', 'error')) },
            { text: 'Close', style: 'cancel' },
          ]
        ),
    },
  ];

  const roleLabel = (user?.role || 'staff').replace(/_/g, ' ').toUpperCase();

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      {/* Clean Corporate Profile Header */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={styles.profileRow}>
          <View style={styles.avatarBox}>
            <Image source={LOGO} style={styles.avatarImg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName} numberOfLines={1}>{user?.username || 'SKC User'}</Text>
            <View style={styles.metaRow}>
              <View style={styles.rolePill}>
                <Text style={styles.roleText}>{roleLabel}</Text>
              </View>
              <View style={styles.statusRow}>
                <View style={styles.activeDot} />
                <Text style={styles.statusText}>Active session</Text>
              </View>
            </View>
          </View>
        </View>
      </View>
      <View style={styles.goldRule} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {moduleSections.map((section, sectionIdx) => (
          <FadeInSection key={section.title} delay={sectionIdx * 40} offset={8} style={styles.sectionWrap}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{section.title.toUpperCase()}</Text>
              <Text style={styles.sectionCount}>{section.modules.length}</Text>
            </View>
            <View style={styles.listCard}>
              {section.modules.map((m, idx) => (
                <Pressable
                  key={m.id}
                  onPress={m.onPress}
                  style={({ pressed }) => [
                    styles.row,
                    idx < section.modules.length - 1 && styles.rowDivider,
                    pressed && styles.rowPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={m.label}
                >
                  <View style={[styles.rowIcon, m.primary && styles.rowIconPrimary]}>
                    <m.icon size={17} color={m.primary ? Colors.white : Colors.textSecondary} strokeWidth={1.85} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{m.label}</Text>
                    <Text style={styles.rowSubtitle} numberOfLines={1}>{m.subtitle}</Text>
                  </View>
                  <ChevronRight size={16} color={Colors.textTertiary} strokeWidth={1.9} />
                </Pressable>
              ))}
            </View>
          </FadeInSection>
        ))}

        <FadeInSection delay={moduleSections.length * 40} offset={8} style={styles.sectionWrap}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>SYSTEM & PREFERENCES</Text>
          </View>
          <View style={styles.listCard}>
            {settings.map((item, idx) => (
              <Pressable
                key={item.id}
                onPress={item.onPress}
                style={({ pressed }) => [
                  styles.row,
                  idx < settings.length - 1 && styles.rowDivider,
                  pressed && styles.rowPressed,
                ]}
              >
                <View style={styles.rowIcon}>
                  {item.loading ? (
                    <ActivityIndicator size="small" color={Colors.primary} />
                  ) : (
                    <item.icon size={17} color={Colors.textSecondary} strokeWidth={1.85} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{item.label}</Text>
                  <Text style={styles.rowSubtitle} numberOfLines={1}>{item.hint}</Text>
                </View>
                <ChevronRight size={16} color={Colors.textTertiary} strokeWidth={1.9} />
              </Pressable>
            ))}
          </View>
        </FadeInSection>

        <Pressable
          style={({ pressed }) => [styles.logoutButton, pressed && { backgroundColor: Colors.errorLight }]}
          onPress={() => setSignOutOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Sign out"
        >
          <LogOut size={16} color={Colors.error} strokeWidth={2} />
          <Text style={styles.logoutText}>Sign out</Text>
        </Pressable>

        <Text style={styles.version}>Srivatsasa & Koundinya Caterers · Executive Suite · v1.0.6</Text>
      </ScrollView>

      <ConfirmSheet
        visible={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        onConfirm={() => {
          setSignOutOpen(false);
          signOut();
        }}
        title="Sign out"
        message="Are you sure you want to end your current session on Srivatsasa & Koundinya Caterers?"
        confirmLabel="Sign out"
        destructive
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  header: {
    backgroundColor: Colors.primaryDark,
    paddingHorizontal: Spacing.screen,
    paddingBottom: 16,
  },
  goldRule: { height: 2, backgroundColor: Colors.secondary },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarBox: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: 52, height: 52, resizeMode: 'contain' },
  userName: { fontFamily: Fonts.bold, fontSize: 18, color: Colors.white, textTransform: 'capitalize' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  rolePill: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: Radii.xs,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  roleText: { fontFamily: Fonts.bold, fontSize: 9.5, color: Colors.secondaryLight, letterSpacing: 0.7 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  activeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#34D399' },
  statusText: { fontFamily: Fonts.medium, fontSize: 11.5, color: 'rgba(255,255,255,0.78)' },

  scrollContent: { paddingHorizontal: Spacing.screen, paddingTop: 12, paddingBottom: 40 },
  sectionWrap: { marginTop: 16 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
    paddingHorizontal: 2,
  },
  sectionTitle: { fontFamily: Fonts.bold, fontSize: 10.5, color: Colors.textTertiary, letterSpacing: 0.8 },
  sectionCount: { fontFamily: Fonts.semiBold, fontSize: 11, color: Colors.textTertiary },

  listCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.small,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rowPressed: { backgroundColor: Colors.surfaceSubtle },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.borderLight },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: Radii.sm,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconPrimary: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryDark,
  },
  rowTitle: { fontFamily: Fonts.semiBold, fontSize: 14, color: Colors.text },
  rowSubtitle: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textSecondary, marginTop: 1 },

  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: Radii.lg,
    backgroundColor: Colors.surface,
    marginTop: 22,
    borderWidth: 1,
    borderColor: '#EBC6CB',
  },
  logoutText: { fontFamily: Fonts.semiBold, fontSize: 14, color: Colors.error },
  version: {
    fontFamily: Fonts.medium,
    textAlign: 'center',
    fontSize: 11,
    color: Colors.textTertiary,
    marginTop: 18,
  },
});

export default MoreScreen;
