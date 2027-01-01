import React from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Alert, Linking, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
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
} from 'lucide-react-native';
import { Colors, Gradients, Radii, Shadows, Spacing } from '../theme/colors';
import { useDispatch } from 'react-redux';
import { apiSlice } from '../services/apiSlice';
import { useAuth } from '../services/AuthContext';
import { useToast } from '../components/Toast';
import { hasPermission, Permissions } from '../utils/rbac';
import { PressableScale } from '../components/ui';

const LOGO = require('../assets/icon.png');

const MoreScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const { signOut, user } = useAuth();
  const { showToast } = useToast();

  const go = (screen: string) => () => navigation.navigate(screen);
  const TEAL = { color: '#0E8A9A', bg: '#E6F6F8' };

  // Grouped so 17 tools stay scannable; each section hides when the role can use none of it
  const moduleSections = [
    {
      title: 'Orders & events',
      modules: [
        { id: 'NewOrder', label: 'New order', subtitle: 'Book a catering event', icon: Plus, color: Colors.primary, bg: Colors.primaryLight, onPress: go('NewOrder'), permission: Permissions.CREATE_ORDER },
        { id: 'EventCalendar', label: 'Event calendar', subtitle: 'Month view & agenda', icon: CalendarDays, color: Colors.info, bg: Colors.infoLight, onPress: go('EventCalendar'), permission: Permissions.VIEW_EVENT_CALENDAR },
        { id: 'KitchenPrep', label: 'Kitchen prep', subtitle: 'What to cook each day', icon: ChefHat, color: Colors.warning, bg: Colors.warningLight, onPress: go('KitchenPrep'), permission: Permissions.VIEW_KITCHEN_PREP },
        { id: 'Quotations', label: 'Quotations', subtitle: 'Confirm into orders', icon: FileText, color: Colors.purple, bg: Colors.purpleLight, onPress: go('Quotations'), permission: Permissions.MANAGE_QUOTATIONS },
        { id: 'Enquiries', label: 'Enquiries', subtitle: 'New customer leads', icon: Inbox, color: Colors.success, bg: Colors.successLight, onPress: go('Enquiries'), permission: Permissions.MANAGE_ENQUIRIES },
        { id: 'Delivery', label: 'Delivery', subtitle: 'Venues & dispatch', icon: Truck, color: Colors.secondary, bg: Colors.accentLight, onPress: () => navigation.navigate('Delivery'), permission: Permissions.VIEW_DELIVERY_TAB },
      ],
    },
    {
      title: 'Money',
      modules: [
        { id: 'HallExpenses', label: 'Hall expenses', subtitle: 'Milk, ice & on-site buys', icon: Milk, color: Colors.info, bg: Colors.infoLight, onPress: go('HallExpenses'), permission: Permissions.LOG_HALL_EXPENSE },
        { id: 'Analytics', label: 'Analytics', subtitle: 'Revenue, profit & trends', icon: ChartColumn, color: Colors.primary, bg: Colors.primaryLight, onPress: go('Analytics'), permission: Permissions.VIEW_ANALYTICS },
        { id: 'OrderFinancials', label: 'Profit by event', subtitle: 'Margin per order', icon: PiggyBank, color: Colors.success, bg: Colors.successLight, onPress: go('OrderFinancials'), permission: Permissions.VIEW_ANALYTICS },
        { id: 'Bills', label: 'Bills & invoices', subtitle: 'Payments & balance', icon: Receipt, ...TEAL, onPress: () => navigation.navigate('Bills'), permission: Permissions.VIEW_BILLS_TAB },
        { id: 'Expenses', label: 'Expenses', subtitle: 'Purchases & cash', icon: Wallet, color: Colors.error, bg: Colors.errorLight, onPress: go('Expenses'), permission: Permissions.MANAGE_EXPENSES },
      ],
    },
    {
      title: 'Kitchen & customers',
      modules: [
        { id: 'Customers', label: 'Customers', subtitle: 'Clients & contacts', icon: Users, color: Colors.info, bg: Colors.infoLight, onPress: go('Customers'), permission: Permissions.MANAGE_CUSTOMERS },
        { id: 'Stock', label: 'Menu & stock', subtitle: 'Dishes & pricing', icon: UtensilsCrossed, color: Colors.success, bg: Colors.successLight, onPress: go('Stock'), permission: Permissions.MANAGE_MENU_STOCK },
        { id: 'Materials', label: 'Inventory', subtitle: 'Raw stock & vessels', icon: Package, color: Colors.warning, bg: Colors.warningLight, onPress: go('Materials'), permission: Permissions.MANAGE_INVENTORY },
      ],
    },
    {
      title: 'Team & admin',
      modules: [
        { id: 'Workforce', label: 'Workforce', subtitle: 'Dues & payments', icon: HardHat, color: Colors.warning, bg: Colors.warningLight, onPress: go('Workforce'), permission: Permissions.MANAGE_WORKFORCE },
        { id: 'Supervisors', label: 'Supervisors', subtitle: 'Event supervisors', icon: UserCheck, color: Colors.purple, bg: Colors.purpleLight, onPress: go('Supervisors'), permission: Permissions.MANAGE_WORKFORCE },
        { id: 'Users', label: 'App users', subtitle: 'Roles & login PINs', icon: UserCog, ...TEAL, onPress: go('Users'), permission: Permissions.MANAGE_USERS },
        { id: 'Alerts', label: 'Alerts', subtitle: 'Payments, stock & events', icon: Bell, color: Colors.error, bg: Colors.errorLight, onPress: go('Alerts'), permission: Permissions.VIEW_ALERTS },
      ],
    },
  ]
    .map((s) => ({ ...s, modules: s.modules.filter((m) => hasPermission(user?.role, m.permission)) }))
    .filter((s) => s.modules.length > 0);

  const settings = [
    {
      id: 'Refresh',
      label: 'Sync data & cache',
      hint: 'Refresh local orders and menu data',
      icon: RefreshCw,
      onPress: () => {
        dispatch(
          apiSlice.util.invalidateTags([
            'Order',
            'Customer',
            'Product',
            'Stock',
            'Material',
            'Supervisor',
            'Expense',
            'Workforce',
            'Analytics',
            'Event',
            'KitchenPrep',
            'Enquiry',
            'Quotation',
            'WorkforcePayment',
            'User',
            'Alert',
          ])
        );
        showToast('Data refresh started', 'success');
      },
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
      hint: 'Call or email the SKC team',
      icon: Headphones,
      onPress: () =>
        Alert.alert(
          'SKC Caterers Support',
          'Need assistance with your catering app?\n\nPhone: 9866525102\nEmail: pujyasri1989cya@gmail.com',
          [
            { text: 'Call', onPress: () => Linking.openURL('tel:9866525102') },
            { text: 'Email', onPress: () => Linking.openURL('mailto:pujyasri1989cya@gmail.com') },
            { text: 'Close', style: 'cancel' },
          ]
        ),
    },
  ];

  const confirmSignOut = () =>
    Alert.alert('Sign out', 'Are you sure you want to sign out of SKC Caterers?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: signOut },
    ]);

  const roleLabel = (user?.role || 'staff').replace(/_/g, ' ');

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Profile Header */}
        <LinearGradient
          colors={Gradients.brand}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, { paddingTop: insets.top + 16 }]}
        >
          <View style={styles.heroDecorA} />
          <View style={styles.heroDecorB} />

          <View style={styles.profileRow}>
            <View style={styles.avatarRing}>
              <Image source={LOGO} style={styles.avatarImg} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName} numberOfLines={1}>
                {user?.username || 'SKC User'}
              </Text>
              <View style={styles.roleBadgeRow}>
                <View style={styles.rolePill}>
                  <ShieldCheck size={12} color={Colors.secondary} />
                  <Text style={styles.roleText}>{roleLabel}</Text>
                </View>
                <View style={styles.statusDot}>
                  <View style={styles.dot} />
                  <Text style={styles.statusText}>Active</Text>
                </View>
              </View>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          {/* Business modules, grouped */}
          {moduleSections.map((section) => (
            <View key={section.title} style={styles.sectionWrap}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                <Text style={styles.sectionCount}>{section.modules.length} {section.modules.length === 1 ? 'tool' : 'tools'}</Text>
              </View>
              <View style={styles.grid2Col}>
                {section.modules.map((m) => (
                  <PressableScale
                    key={m.id}
                    onPress={m.onPress}
                    style={styles.moduleCard}
                    scaleTo={0.96}
                  >
                    <View style={[styles.moduleIconBox, { backgroundColor: m.bg }]}>
                      <m.icon size={22} color={m.color} strokeWidth={2.2} />
                    </View>
                    <View style={styles.moduleContent}>
                      <Text style={styles.moduleTitle} numberOfLines={1}>
                        {m.label}
                      </Text>
                      <Text style={styles.moduleSubtitle} numberOfLines={2}>
                        {m.subtitle}
                      </Text>
                    </View>
                  </PressableScale>
                ))}
              </View>
            </View>
          ))}

          {/* Settings Section */}
          <View style={styles.sectionWrap}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Preferences</Text>
            </View>
            <View style={styles.settingsCard}>
              {settings.map((item, index) => (
                <Pressable
                  key={item.id}
                  onPress={item.onPress}
                  style={({ pressed }) => [
                    styles.settingsRow,
                    index < settings.length - 1 && styles.rowDivider,
                    pressed && { backgroundColor: Colors.surfaceSubtle },
                  ]}
                >
                  <View style={styles.settingsIcon}>
                    <item.icon size={18} color={Colors.textSecondary} strokeWidth={2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.settingsLabel}>{item.label}</Text>
                    <Text style={styles.settingsHint} numberOfLines={1}>
                      {item.hint}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={Colors.textTertiary} />
                </Pressable>
              ))}
            </View>
          </View>

          {/* Sign Out Button */}
          <PressableScale style={styles.logoutButton} onPress={confirmSignOut} scaleTo={0.97}>
            <LogOut size={18} color={Colors.error} strokeWidth={2.2} />
            <Text style={styles.logoutText}>Sign out of account</Text>
          </PressableScale>

          <Text style={styles.version}>Sri Krishna Caterers · v1.0.0</Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  hero: {
    paddingHorizontal: Spacing.screen,
    paddingBottom: 28,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
  },
  heroDecorA: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(255,255,255,0.06)',
    top: -60,
    right: -40,
  },
  heroDecorB: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(201,151,43,0.18)',
    bottom: -40,
    left: -20,
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 4 },
  avatarRing: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: Colors.secondary,
    ...Shadows.small,
  },
  avatarImg: { width: 44, height: 44, borderRadius: 22, resizeMode: 'contain' },
  userName: {
    fontSize: 21,
    fontWeight: '800',
    color: Colors.white,
    letterSpacing: -0.4,
    textTransform: 'capitalize',
  },
  roleBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.25)',
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderWidth: 1,
    borderColor: 'rgba(201,151,43,0.4)',
  },
  roleText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  statusDot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#34D399' },
  statusText: { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.9)' },

  body: { paddingHorizontal: Spacing.screen, paddingTop: 16 },

  sectionWrap: { marginTop: 18 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text, letterSpacing: -0.2 },
  sectionCount: { fontSize: 12, fontWeight: '600', color: Colors.textTertiary },

  /* 2-Column Balanced Module Grid */
  grid2Col: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moduleCard: {
    width: '48%',
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.small,
  },
  moduleIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleContent: { alignSelf: 'stretch' },
  moduleTitle: { fontSize: 14.5, fontWeight: '800', color: Colors.text, letterSpacing: -0.2 },
  moduleSubtitle: { fontSize: 12, color: Colors.textSecondary, marginTop: 3, lineHeight: 16 },

  /* Settings Card */
  settingsCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderLight,
    ...Shadows.small,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.borderLight },
  settingsIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsLabel: { fontSize: 14.5, fontWeight: '700', color: Colors.text },
  settingsHint: { fontSize: 12, color: Colors.textSecondary, marginTop: 1.5 },

  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: Radii.lg,
    backgroundColor: Colors.surface,
    marginTop: 22,
    borderWidth: 1.2,
    borderColor: Colors.errorLight,
    ...Shadows.small,
  },
  logoutText: { fontSize: 14.5, fontWeight: '700', color: Colors.error },
  version: {
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '500',
    color: Colors.textTertiary,
    marginTop: 18,
  },
});

export default MoreScreen;
