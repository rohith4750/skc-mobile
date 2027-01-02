import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { View, ActivityIndicator, Image } from 'react-native';
import TabBar from '../components/TabBar';

import PinLoginScreen from '../screens/PinLoginScreen';
import HomeScreen from '../screens/HomeScreen';
import OrdersScreen from '../screens/OrdersScreen';
import OrderDetailScreen from '../screens/OrderDetailScreen';
import NewOrderScreen from '../screens/NewOrderScreen';
import BillsScreen from '../screens/BillsScreen';
import BillDetailScreen from '../screens/BillDetailScreen';
import DeliveryScreen from '../screens/DeliveryScreen';
import MoreScreen from '../screens/MoreScreen';

// Secondary modules (More stack)
import CustomersScreen from '../screens/CustomersScreen';
import CustomerFormScreen from '../screens/CustomerFormScreen';
import StockScreen from '../screens/StockScreen';
import MenuItemFormScreen from '../screens/MenuItemFormScreen';
import MaterialsScreen from '../screens/MaterialsScreen';
import ExpensesScreen from '../screens/ExpensesScreen';
import SupervisorsScreen from '../screens/SupervisorsScreen';

// Feature areas (More stack)
import EventCalendarScreen from '../screens/EventCalendarScreen';
import KitchenPrepScreen from '../screens/KitchenPrepScreen';
import AnalyticsScreen from '../screens/AnalyticsScreen';
import OrderFinancialsScreen from '../screens/OrderFinancialsScreen';
import EnquiriesScreen from '../screens/EnquiriesScreen';
import EnquiryDetailScreen from '../screens/EnquiryDetailScreen';
import QuotationsScreen from '../screens/QuotationsScreen';
import WorkforceScreen from '../screens/WorkforceScreen';
import UsersScreen from '../screens/UsersScreen';
import UserFormScreen from '../screens/UserFormScreen';
import AlertsScreen from '../screens/AlertsScreen';
import HallExpensesScreen from '../screens/HallExpensesScreen';
import PackagesScreen from '../screens/PackagesScreen';
import VesselsScreen from '../screens/VesselsScreen';
import FeedbackScreen from '../screens/FeedbackScreen';
import ShoppingListScreen from '../screens/ShoppingListScreen';
import IngredientCalcScreen from '../screens/IngredientCalcScreen';
import PosterStudioScreen from '../screens/PosterStudioScreen';
import AssistantScreen from '../screens/AssistantScreen';

import { useDeviceUpload } from '../components/useDeviceUpload';
import { useAuth } from '../services/AuthContext';
import { Colors } from '../theme/colors';
import { hasPermission, Permissions, UserRole } from '../utils/rbac';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const stackOptions = {
  headerShown: false,
  animation: 'slide_from_right' as const,
  contentStyle: { backgroundColor: Colors.background },
};

/**
 * Order screens are registered in stacks that open orders, gated by permission so
 * restricted roles cannot reach NewOrder or OrderDetail without access.
 */
const useOrderScreens = () => {
  const { user } = useAuth();
  const canViewOrder =
    hasPermission(user?.role, Permissions.VIEW_ORDERS_TAB) ||
    hasPermission(user?.role, Permissions.VIEW_DELIVERY_TAB) ||
    hasPermission(user?.role, Permissions.VIEW_BILLS_TAB);
  const canCreateOrder = hasPermission(user?.role, Permissions.CREATE_ORDER);

  return (
    <>
      {canViewOrder && <Stack.Screen name="OrderDetail" component={OrderDetailScreen} />}
      {canCreateOrder && <Stack.Screen name="NewOrder" component={NewOrderScreen} />}
      {/* Opened from an order; its dishes without a recipe open the dish form */}
      {hasPermission(user?.role, Permissions.VIEW_FINANCIALS) && <Stack.Screen name="ShoppingList" component={ShoppingListScreen} />}
      {hasPermission(user?.role, Permissions.MANAGE_MENU_STOCK) && <Stack.Screen name="MenuItemForm" component={MenuItemFormScreen} />}
    </>
  );
};

// --- Nested Stacks ---

const OrdersStack = () => {
  const orderScreens = useOrderScreens();
  return (
    <Stack.Navigator screenOptions={stackOptions}>
      <Stack.Screen name="OrdersHome" component={OrdersScreen} />
      {orderScreens}
    </Stack.Navigator>
  );
};

const BillsStack = () => {
  const orderScreens = useOrderScreens();
  return (
    <Stack.Navigator screenOptions={stackOptions}>
      <Stack.Screen name="BillsHome" component={BillsScreen} />
      <Stack.Screen name="BillDetail" component={BillDetailScreen} />
      {orderScreens}
    </Stack.Navigator>
  );
};

const DeliveryStack = () => {
  const orderScreens = useOrderScreens();
  return (
    <Stack.Navigator screenOptions={stackOptions}>
      <Stack.Screen name="DeliveryHome" component={DeliveryScreen} />
      {orderScreens}
    </Stack.Navigator>
  );
};

const MoreStack = () => {
  const { user } = useAuth();
  const orderScreens = useOrderScreens();
  const can = (p: (typeof Permissions)[keyof typeof Permissions]) => hasPermission(user?.role, p);

  return (
    <Stack.Navigator screenOptions={stackOptions}>
      <Stack.Screen name="MoreGrid" component={MoreScreen} />
      {orderScreens}
      {can(Permissions.VIEW_CUSTOMERS) && <Stack.Screen name="Customers" component={CustomersScreen} />}
      {can(Permissions.MANAGE_CUSTOMERS) && <Stack.Screen name="CustomerForm" component={CustomerFormScreen} />}
      {can(Permissions.MANAGE_MENU_STOCK) && (
        <>
          <Stack.Screen name="Stock" component={StockScreen} />
          <Stack.Screen name="Packages" component={PackagesScreen} />
        </>
      )}
      {can(Permissions.MANAGE_INVENTORY) && <Stack.Screen name="Materials" component={MaterialsScreen} />}
      {can(Permissions.MANAGE_EXPENSES) && <Stack.Screen name="Expenses" component={ExpensesScreen} />}
      {can(Permissions.MANAGE_WORKFORCE) && <Stack.Screen name="Supervisors" component={SupervisorsScreen} />}
      {can(Permissions.VIEW_FINANCIALS) && (
        <>
          <Stack.Screen name="IngredientCalc" component={IngredientCalcScreen} />
          <Stack.Screen name="PosterStudio" component={PosterStudioScreen} />
          <Stack.Screen name="Assistant" component={AssistantScreen} />
        </>
      )}
      {can(Permissions.MANAGE_ORDERS) && (
        <>
          <Stack.Screen name="Vessels" component={VesselsScreen} />
          <Stack.Screen name="Feedback" component={FeedbackScreen} />
        </>
      )}

      {/* Feature areas: only registered for roles that may use them */}
      {can(Permissions.VIEW_EVENT_CALENDAR) && <Stack.Screen name="EventCalendar" component={EventCalendarScreen} />}
      {can(Permissions.VIEW_KITCHEN_PREP) && <Stack.Screen name="KitchenPrep" component={KitchenPrepScreen} />}
      {can(Permissions.VIEW_ANALYTICS) && (
        <>
          <Stack.Screen name="Analytics" component={AnalyticsScreen} />
          <Stack.Screen name="OrderFinancials" component={OrderFinancialsScreen} />
        </>
      )}
      {can(Permissions.MANAGE_ENQUIRIES) && (
        <>
          <Stack.Screen name="Enquiries" component={EnquiriesScreen} />
          <Stack.Screen name="EnquiryDetail" component={EnquiryDetailScreen} />
        </>
      )}
      {can(Permissions.MANAGE_QUOTATIONS) && <Stack.Screen name="Quotations" component={QuotationsScreen} />}
      {can(Permissions.MANAGE_WORKFORCE) && <Stack.Screen name="Workforce" component={WorkforceScreen} />}
      {can(Permissions.MANAGE_USERS) && (
        <>
          <Stack.Screen name="Users" component={UsersScreen} />
          <Stack.Screen name="UserForm" component={UserFormScreen} />
        </>
      )}
      {can(Permissions.VIEW_ALERTS) && <Stack.Screen name="Alerts" component={AlertsScreen} />}
      {can(Permissions.LOG_HALL_EXPENSE) && <Stack.Screen name="HallExpenses" component={HallExpensesScreen} />}
    </Stack.Navigator>
  );
};

// Supervisor: customers are a tab of their own (read-only)
const CustomersTabStack = () => (
  <Stack.Navigator screenOptions={stackOptions}>
    <Stack.Screen name="CustomersHome" component={CustomersScreen} />
  </Stack.Navigator>
);

// Tapping a tab always returns to that tab's first screen
const resetToFirst = (tab: string, screen: string) => ({ navigation }: any) => ({
  tabPress: (e: any) => {
    e.preventDefault();
    navigation.navigate(tab, { screen });
  },
});

// --- Main Navigation ---

const MainTabs = () => {
  const { user } = useAuth();

  const canViewBills = hasPermission(user?.role, Permissions.VIEW_BILLS_TAB);
  const canViewOrders = hasPermission(user?.role, Permissions.VIEW_ORDERS_TAB);
  const canViewDelivery = hasPermission(user?.role, Permissions.VIEW_DELIVERY_TAB);

  // Records older versions kept on this phone only; anything that fails is tried again next time
  useDeviceUpload('all', hasPermission(user?.role, Permissions.MANAGE_ORDERS));

  // Supervisor: only order details and customer details. No Home dashboard (it is built around money).
  if (hasPermission(user?.role, [UserRole.SUPERVISOR])) {
    return (
      <Tab.Navigator tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, animation: 'fade' }} initialRouteName="Orders">
        <Tab.Screen name="Orders" component={OrdersStack} listeners={resetToFirst('Orders', 'OrdersHome')} />
        <Tab.Screen name="CustomersTab" component={CustomersTabStack} listeners={resetToFirst('CustomersTab', 'CustomersHome')} />
        <Tab.Screen name="MoreStack" component={MoreStack} options={{ tabBarLabel: 'More' }} listeners={resetToFirst('MoreStack', 'MoreGrid')} />
      </Tab.Navigator>
    );
  }

  return (
    <Tab.Navigator tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Tab.Screen name="Home" component={HomeScreen} />
      {canViewOrders && <Tab.Screen name="Orders" component={OrdersStack} listeners={resetToFirst('Orders', 'OrdersHome')} />}
      {canViewBills && <Tab.Screen name="Bills" component={BillsStack} listeners={resetToFirst('Bills', 'BillsHome')} />}
      {canViewDelivery && <Tab.Screen name="Delivery" component={DeliveryStack} listeners={resetToFirst('Delivery', 'DeliveryHome')} />}
      <Tab.Screen
        name="MoreStack"
        component={MoreStack}
        options={{ tabBarLabel: 'More' }}
        listeners={resetToFirst('MoreStack', 'MoreGrid')}
      />
    </Tab.Navigator>
  );
};

const AppNavigator = () => {
  const { token, isLoading } = useAuth();

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.white, gap: 24 }}>
        <Image source={require('../assets/skc-logo.png')} style={{ width: 112, height: 112, resizeMode: 'contain' }} />
        <ActivityIndicator size="small" color={Colors.primary} />
      </View>
    );
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade_from_bottom' }}>
      {token === null ? (
        <Stack.Screen name="PinLogin" component={PinLoginScreen} />
      ) : (
        <Stack.Screen name="Main" component={MainTabs} />
      )}
    </Stack.Navigator>
  );
};

export default AppNavigator;
