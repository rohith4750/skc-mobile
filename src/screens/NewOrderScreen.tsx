import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Modal,
  FlatList,
  Pressable,
  BackHandler,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Plus,
  Minus,
  X,
  Calendar,
  Clock,
  Trash2,
  Check,
  MapPin,
  Users,
  Truck,
  Droplets,
  Receipt,
  Tag,
  ArrowRight,
  UserPlus,
  ChevronRight,
  Sparkles,
  Store,
  StickyNote,
  Phone,
  Search,
} from 'lucide-react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Colors, Radii, Shadows, Spacing } from '../theme/colors';
import { HandwritingCard, useHandwritingScan } from '../components/orders/HandwritingScan';
import { useToast } from '../components/Toast';
import { useGetCustomersQuery, useCreateCustomerMutation } from '../services/customerApi';
import { useGetMenuQuery, useCreateMenuItemMutation } from '../services/menuApi';
import { useCreateOrderMutation, useUpdateOrderMutation, useGetOrdersQuery } from '../services/orderApi';
import {
  AppSheet,
  Avatar,
  Button,
  Chip,
  EmptyState,
  PressableScale,
  ScreenHeader,
  SearchBar,
  formatINR,
} from '../components/ui';

const PAYMENT_METHODS = [
  { label: 'Cash', value: 'cash' },
  { label: 'UPI', value: 'upi' },
  { label: 'Card', value: 'card' },
  { label: 'Net Banking', value: 'bank_transfer' },
  { label: 'Other', value: 'other' }
];

// The only session types SKC uses
const MENU_TYPES = [
  { label: 'Breakfast', value: 'breakfast' },
  { label: 'Lunch', value: 'lunch' },
  { label: 'Snacks', value: 'snacks' },
  { label: 'Saree', value: 'saree' },
  { label: 'Dinner', value: 'dinner' },
];

/**
 * Menu items are tagged with the sessions they belong to (MenuItem.type).
 * Picking a session shows only that session's dishes; aliases cover older tags in the menu data.
 */
const SESSION_MENU_TAGS: Record<string, string[]> = {
  breakfast: ['breakfast', 'tiffins', 'tiffin'],
  lunch: ['lunch'],
  snacks: ['snacks', 'evening', '3pm-5pm'],
  saree: ['saree', 'saare'],
  dinner: ['dinner'],
};

const itemMatchesSession = (item: any, menuType?: string): boolean => {
  const tags = SESSION_MENU_TAGS[(menuType || '').toLowerCase()];
  if (!tags) return true; // no session chosen (or a stall): show everything
  const types = Array.isArray(item?.type) ? item.type : [item?.type];
  return types.some((t: any) => tags.includes(String(t || '').toLowerCase()));
};

interface FormMealType {
  id: string;
  eventName: string;
  venue: string;
  menuType: string;
  selectedMenuItems: string[];
  pricingMethod: 'manual' | 'plate-based';
  numberOfPlates: string;
  platePrice: string;
  manualAmount: string;
  date: string;
  time: string;
  services: string[];
  numberOfMembers: string;
  itemCustomizations: Record<string, string>;
  itemQuantities: Record<string, string>;
  itemPrices: Record<string, string>;
  description: string;
}

interface FormStall {
  id: string;
  category: string;
  description: string;
  selectedMenuItems: string[];
  itemCustomizations: Record<string, string>;
  itemQuantities: Record<string, string>;
  pricingMethod: 'manual' | 'plate-based';
  numberOfPlates: string;
  platePrice: string;
  manualAmount: string;
  cost: string;
  numberOfMembers: string;
  eventName: string;
  venue: string;
  date: string;
  time: string;
  services: string[];
}

const FOOD_CATEGORIES = [
  { id: 'all', label: 'All Items' },
  { id: 'rice', label: '🍚 Rice & Biryani' },
  { id: 'curry', label: '🍛 Curries' },
  { id: 'dal', label: '🍲 Dal & Liquids' },
  { id: 'roti', label: '🫓 Rotis & Breads' },
  { id: 'starter', label: '🧆 Starters' },
  { id: 'sweets', label: '🍬 Sweets' },
  { id: 'chutney', label: '🥒 Pickles' },
  { id: 'drinks', label: '🍹 Drinks' },
  { id: 'breakfast', label: '🥞 Breakfast' },
  { id: 'common', label: '🍽️ Extras' },
  { id: 'all_catalogue', label: '🌐 Full menu' },
];

const BREAKFAST_CATEGORIES = [
  { id: 'all_breakfast', label: '🥞 All Tiffins' },
  { id: 'breakfast', label: '🥟 Tiffins & Mains' },
  { id: 'chutney', label: '🥒 Chutney & Sambar' },
  { id: 'drinks', label: '☕ Tea & Coffee' },
  { id: 'sweets', label: '🍬 Sweets' },
  { id: 'common', label: '🍽️ Extras' },
  { id: 'all_catalogue', label: '🌐 Full menu' },
];

export const isBreakfastOrTiffin = (menuType?: string, eventName?: string): boolean => {
  const s = `${menuType || ''} ${eventName || ''}`.toLowerCase();
  return s.includes('breakfast') || s.includes('tiffin') || s.includes('morning');
};

export const isBreakfastItem = (item: any): boolean => {
  const types = Array.isArray(item?.type)
    ? item.type.map((t: any) => String(t || '').toLowerCase())
    : [String(item?.type || '').toLowerCase()];
  const category = String(item?.category || '').toLowerCase();
  const desc = String(item?.description || '').toLowerCase();
  const name = String(item?.name || '').toLowerCase();

  // Explicit type or category
  if (
    types.some((t: string) => t.includes('breakfast') || t.includes('tiffin')) ||
    category.includes('breakfast') ||
    category.includes('tiffin') ||
    desc.includes('breakfast') ||
    desc.includes('tiffin')
  ) {
    return true;
  }

  // Common breakfast dish names (South Indian & Indian tiffins)
  const breakfastKeywords = [
    'idli', 'idly', 'dosa', 'dosai', 'upma', 'uppittu', 'pesarattu', 'uthappa', 'uttapam', 'uthappam',
    'pongal', 'poori', 'puri', 'wada', 'vada', 'bonda', 'bajji', 'mysore bonda', 'poha', 'bhatura',
    'kesari bath', 'khara bath', 'chow chow bath', 'sheera', 'appam', 'puttu', 'idiyappam',
    'semiya', 'sevai', 'vermicelli', 'parotta', 'paratha', 'aloo paratha', 'akki rotti',
    'ragi rotti', 'paniyaram', 'punugulu', 'pesarattu upma', 'rava dosa', 'masala dosa',
    'set dosa', 'onion dosa', 'ghee roast', 'rava idli', 'thatte idli', 'button idli',
    'sambar idli', 'sambar vada', 'curd vada'
  ];

  return breakfastKeywords.some(kw => name.includes(kw));
};

export const isBreakfastSweet = (item: any): boolean => {
  const name = String(item?.name || '').toLowerCase();
  return (
    name.includes('kesari') || name.includes('sheera') || name.includes('pongali') ||
    name.includes('halwa') || name.includes('payasam') || name.includes('kheer') ||
    name.includes('jamoon') || name.includes('jamun')
  );
};

const getItemSubCategory = (item: any): string => {
  const types = Array.isArray(item?.type) ? item.type.map((t: any) => String(t || '').toLowerCase()) : [String(item?.type || '').toLowerCase()];
  const category = String(item?.category || '').toLowerCase();
  const desc = String(item?.description || '').toLowerCase();
  const name = String(item?.name || '').toLowerCase();

  // If item is explicitly or clearly breakfast/tiffin
  if (isBreakfastItem(item)) {
    return 'breakfast';
  }

  // Drinks & Beverages
  if (
    types.includes('welcome_drink') || types.includes('soup') || category.includes('drink') || category.includes('water') ||
    name.includes('juice') || name.includes('soup') || name.includes('water') || name.includes('coffee') || name.includes('tea')
  ) {
    return 'drinks';
  }

  // Chutney & Pickles & Sambars
  if (
    types.includes('pickle') || types.includes('chutney') || category.includes('pickle') || category.includes('chutney') ||
    name.includes('pickle') || name.includes('chutney') || name.includes('pachadi') || name.includes('podi')
  ) {
    return 'chutney';
  }

  // Sweets
  if (
    types.includes('sweets') || types.includes('saree') || types.includes('saare') ||
    category.includes('sweet') || category.includes('saare') || desc.includes('sweet') ||
    name.includes('laddu') || name.includes('jamoon') || name.includes('jamun') || name.includes('payasam') ||
    name.includes('halwa') || name.includes('kheer') || name.includes('burfi') || name.includes('peda') ||
    name.includes('mysorepak') || name.includes('jilebi') || name.includes('badusha') || name.includes('pongali') ||
    name.includes('kesari') || name.includes('sheera')
  ) {
    return 'sweets';
  }

  // Rice & Biryani
  if (
    types.includes('rice') || category.includes('rice') || desc.includes('rice') ||
    name.includes('rice') || name.includes('biryani') || name.includes('pulihora') || name.includes('pulao') ||
    name.includes('bath') || name.includes('baath') || name.includes('fried rice')
  ) {
    return 'rice';
  }

  // Dal & Liquids
  if (
    types.includes('dal') || types.includes('liquid') || category.includes('dal') || category.includes('liquid') ||
    name.includes('pappu') || name.includes('dal') || name.includes('sambar') || name.includes('rasam') ||
    name.includes('pulusu') || name.includes('chaaru')
  ) {
    return 'dal';
  }

  // Roti & Breads
  if (
    types.includes('roti') || category.includes('roti') || desc.includes('roti') ||
    name.includes('roti') || name.includes('naan') || name.includes('pulka') || name.includes('paratha') || name.includes('kulcha')
  ) {
    return 'roti';
  }

  // Starters
  if (
    types.includes('starter') || types.includes('fry') || category.includes('starter') || category.includes('fry') ||
    name.includes('fry') || name.includes('pakoda') || name.includes('bajji') || name.includes('65') || name.includes('manchuria')
  ) {
    return 'starter';
  }

  // Curries
  if (
    types.includes('north_indian') || types.includes('south_indian_curry') || category.includes('curry') ||
    name.includes('curry') || name.includes('masala') || name.includes('kurma') || name.includes('paneer') || name.includes('aalu')
  ) {
    return 'curry';
  }

  return 'common';
};

const DRAFT_KEY = 'skc_new_order_draft_v1';

const NewOrderScreen = ({ route, navigation }: any) => {
  const orderToEdit = route.params?.orderToEdit;
  const duplicateFrom = route.params?.duplicateFrom;
  const prefillSource = orderToEdit || duplicateFrom;
  const isEditing = !!orderToEdit;
  const { showToast } = useToast();
  const [draftBanner, setDraftBanner] = useState(false);

  // Queries & Mutations
  const { data: customers = [], isLoading: loadingCustomers } = useGetCustomersQuery();
  const { data: menuItems = [], isLoading: loadingMenu } = useGetMenuQuery();
  const { data: existingOrders = [] } = useGetOrdersQuery();
  const [createCustomer, { isLoading: isSavingCustomer }] = useCreateCustomerMutation();
  const [createMenuItem, { isLoading: isCreatingMenuItem }] = useCreateMenuItemMutation();
  const [createOrder, { isLoading: isCreatingOrder }] = useCreateOrderMutation();
  const [updateOrder, { isLoading: isUpdatingOrder }] = useUpdateOrderMutation();

  // Quick Add Dish Form State
  const [quickAddDishModalVisible, setQuickAddDishModalVisible] = useState(false);
  const [quickAddDishForm, setQuickAddDishForm] = useState({ name: '', nameTelugu: '', category: 'breakfast' });
  const [quickAddTargetMealId, setQuickAddTargetMealId] = useState<string | null>(null);

  // Form State
  const [customerId, setCustomerId] = useState('');
  const [eventName, setEventName] = useState('');
  const [orderType, setOrderType] = useState<'EVENT' | 'LUNCH_PACK'>('EVENT');
  const [mealTypes, setMealTypes] = useState<FormMealType[]>([]);
  const [stalls, setStalls] = useState<FormStall[]>([]);
  const [showStalls, setShowStalls] = useState(false);
  const [discount, setDiscount] = useState('');
  const [transportCost, setTransportCost] = useState('');
  const [serviceCost, setServiceCost] = useState('');
  const [waterBottlesCost, setWaterBottlesCost] = useState('');
  const [advancePaid, setAdvancePaid] = useState('');
  const [isFullyPaid, setIsFullyPaid] = useState(false);
  const [previousPartialAdvance, setPreviousPartialAdvance] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card' | 'bank_transfer' | 'other'>('cash');
  const [paymentNotes, setPaymentNotes] = useState('');
  const handwriting = useHandwritingScan();

  // Accordion section state
  const [expandedSection, setExpandedSection] = useState<'customer' | 'meals' | 'stalls' | 'financials' | null>('customer');
  const [expandedMealCards, setExpandedMealCards] = useState<Record<string, boolean>>({});
  const [expandedStallCards, setExpandedStallCards] = useState<Record<string, boolean>>({});

  // Checkout-style step: 0 Customer, 1 Menu, 2 Extras, 3 Payment
  const [step, setStep] = useState(0);

  // Date & Time Picker State
  const [activeDatePickerMealId, setActiveDatePickerMealId] = useState<string | null>(null);
  const [activeTimePickerMealId, setActiveTimePickerMealId] = useState<string | null>(null);

  const getDateObj = (dateStr: string) => {
    if (!dateStr) return new Date();
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
        return new Date(year, month, day);
      }
    }
    const parsed = new Date(dateStr);
    return isNaN(parsed.getTime()) ? new Date() : parsed;
  };

  const formatDateStr = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getTimeObj = (timeStr: string) => {
    const d = new Date();
    if (!timeStr) return d;
    try {
      const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)?/i);
      if (match) {
        let hours = parseInt(match[1], 10);
        const minutes = parseInt(match[2], 10);
        const ampm = match[3];
        if (ampm) {
          if (ampm.toUpperCase() === 'PM' && hours < 12) hours += 12;
          if (ampm.toUpperCase() === 'AM' && hours === 12) hours = 0;
        }
        d.setHours(hours, minutes, 0, 0);
        return d;
      }
    } catch (e) {}
    return d;
  };

  const formatTimeStr = (d: Date) => {
    let hours = d.getHours();
    const minutes = d.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const minStr = minutes < 10 ? `0${minutes}` : `${minutes}`;
    return `${hours}:${minStr} ${ampm}`;
  };

  
  // Modals & Search State
  const [customerModalVisible, setCustomerModalVisible] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [newCustomerModalVisible, setNewCustomerModalVisible] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState({ name: '', phone: '', address: '' });

  const [itemModalVisible, setItemModalVisible] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeMealIdForItemSelection, setActiveMealIdForItemSelection] = useState<string | null>(null);
  const [activeStallIdForItemSelection, setActiveStallIdForItemSelection] = useState<string | null>(null);

  const resetForm = () => {
    setCustomerId('');
    setEventName('');
    setOrderType('EVENT');
    setMealTypes([]);
    setStalls([]);
    setShowStalls(false);
    setDiscount('');
    setTransportCost('');
    setServiceCost('');
    setWaterBottlesCost('');
    setAdvancePaid('');
    setIsFullyPaid(false);
    setPreviousPartialAdvance('');
    setPaymentMethod('cash');
    setPaymentNotes('');
    handwriting.reset();
    setExpandedSection('customer');
    setExpandedMealCards({});
    setExpandedStallCards({});
    setStep(0);
    setCustomerSearch('');
  };

  const toLocalDateStr = (d: Date = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const originalAdvanceRef = React.useRef<number>(0);

  const generateId = () => Math.random().toString(36).substring(2, 9);

  // Initialize or prefill when editing or duplicating
  useEffect(() => {
    if (prefillSource) {
      const orderToEdit = prefillSource;
      setCustomerId(orderToEdit.customerId || orderToEdit.customer?.id || '');
      setEventName(orderToEdit.eventName || '');
      setOrderType(orderToEdit.orderType || 'EVENT');
      setDiscount(orderToEdit.discount ? String(orderToEdit.discount) : '');
      setTransportCost(orderToEdit.transportCost ? String(orderToEdit.transportCost) : '');
      setServiceCost(orderToEdit.serviceCost ? String(orderToEdit.serviceCost) : '');
      setWaterBottlesCost(orderToEdit.waterBottlesCost ? String(orderToEdit.waterBottlesCost) : '');
      const origAdv = isEditing ? Number(orderToEdit.advancePaid) || 0 : 0;
      originalAdvanceRef.current = origAdv;
      const advStr = origAdv > 0 ? String(origAdv) : '';
      setAdvancePaid(advStr);
      const origTotal = Number(orderToEdit.totalAmount) || 0;
      const hasExplicitRemaining =
        orderToEdit.remainingAmount !== null &&
        orderToEdit.remainingAmount !== undefined &&
        orderToEdit.remainingAmount !== '';
      const isFull =
        isEditing &&
        origTotal > 0 &&
        ((hasExplicitRemaining && Number(orderToEdit.remainingAmount) === 0 && origAdv > 0) ||
          (origAdv > 0 && origAdv >= origTotal));
      setIsFullyPaid(isFull);
      setPreviousPartialAdvance(isFull ? '' : advStr);
      setPaymentMethod(orderToEdit.paymentMethod || 'cash');
      setPaymentNotes(orderToEdit.internalNote || '');

      const allItems = Array.isArray(orderToEdit.items) ? orderToEdit.items : [];
      const stallIds = new Set(
        (Array.isArray(orderToEdit.stalls) ? orderToEdit.stalls : [])
          .map((s: any) => s?.id)
          .filter(Boolean)
      );

      if (orderToEdit.mealTypeAmounts && typeof orderToEdit.mealTypeAmounts === 'object' && Object.keys(orderToEdit.mealTypeAmounts).length > 0) {
        const assignedItemIndices = new Set<number>();
        const mealEntries = Object.entries(orderToEdit.mealTypeAmounts).filter(([, data]) => data && typeof data === 'object');

        // Pass 1: exact mealType === session id matches
        const loadedMeals: FormMealType[] = mealEntries.map(([id, data]: [string, any]) => {
          const selectedItems: string[] = [];
          const itemQuantities: Record<string, string> = {};
          const itemCustomizations: Record<string, string> = {};
          const itemPrices: Record<string, string> = {};

          allItems.forEach((i: any, idx: number) => {
            if (assignedItemIndices.has(idx)) return;
            if (i.mealType !== id) return;
            const itemId = i.menuItemId || i.menuItem?.id || i.id;
            if (itemId) {
              if (!selectedItems.includes(itemId)) selectedItems.push(itemId);
              assignedItemIndices.add(idx);
              itemQuantities[itemId] = String(i.quantity ?? 1);
              if (i.customization) itemCustomizations[itemId] = String(i.customization);
              if (i.price) itemPrices[itemId] = String(i.price);
            }
          });

          return {
            id,
            eventName: data.eventName || orderToEdit.eventName || '',
            venue: data.venue || '',
            menuType: data.menuType || '',
            selectedMenuItems: selectedItems,
            pricingMethod: data.pricingMethod || 'manual',
            numberOfPlates: data.numberOfPlates ? String(data.numberOfPlates) : '',
            platePrice: data.platePrice ? String(data.platePrice) : '',
            manualAmount: data.manualAmount ? String(data.manualAmount) : (data.amount ? String(data.amount) : ''),
            date: data.date || orderToEdit.eventDate || '',
            time: data.time || '',
            services: data.services || [],
            numberOfMembers: data.numberOfMembers ? String(data.numberOfMembers) : '',
            itemCustomizations,
            itemQuantities,
            itemPrices,
            description: data.description || '',
          };
        });

        // Pass 2: legacy mealType matching session menuType (assign each row at most once)
        loadedMeals.forEach((mt) => {
          const sessionType = (mt.menuType || '').toLowerCase();
          if (!sessionType) return;
          allItems.forEach((i: any, idx: number) => {
            if (assignedItemIndices.has(idx)) return;
            if (stallIds.has(i.mealType)) return;
            const itemMealType = String(i.mealType || '').toLowerCase();
            if (itemMealType !== sessionType) return;
            const itemId = i.menuItemId || i.menuItem?.id || i.id;
            if (itemId) {
              if (!mt.selectedMenuItems.includes(itemId)) mt.selectedMenuItems.push(itemId);
              assignedItemIndices.add(idx);
              mt.itemQuantities[itemId] = String(i.quantity ?? 1);
              if (i.customization) mt.itemCustomizations[itemId] = String(i.customization);
              if (i.price) mt.itemPrices[itemId] = String(i.price);
            }
          });
        });

        // Pass 3: genuinely unassigned non-stall items go into the first session
        if (loadedMeals.length > 0) {
          allItems.forEach((i: any, idx: number) => {
            if (assignedItemIndices.has(idx)) return;
            if (stallIds.has(i.mealType)) return;
            const itemId = i.menuItemId || i.menuItem?.id || i.id;
            if (itemId && !loadedMeals[0].selectedMenuItems.includes(itemId)) {
              loadedMeals[0].selectedMenuItems.push(itemId);
              loadedMeals[0].itemQuantities[itemId] = String(i.quantity ?? 1);
              if (i.customization) loadedMeals[0].itemCustomizations[itemId] = String(i.customization);
              if (i.price) loadedMeals[0].itemPrices[itemId] = String(i.price);
            }
          });
        }

        setMealTypes(loadedMeals);
        const initialExpanded: Record<string, boolean> = {};
        loadedMeals.forEach(m => initialExpanded[m.id] = true);
        setExpandedMealCards(initialExpanded);
      } else {
        // Fallback: group all non-stall items into a single session without double-counting extra charges
        const defaultId = generateId();
        const selectedItems: string[] = [];
        const itemQuantities: Record<string, string> = {};
        const itemCustomizations: Record<string, string> = {};
        const itemPrices: Record<string, string> = {};

        allItems.forEach((i: any) => {
          if (stallIds.has(i.mealType)) return;
          const itemId = i.menuItemId || i.menuItem?.id || i.id;
          if (itemId) {
            if (!selectedItems.includes(itemId)) {
              selectedItems.push(itemId);
            }
            itemQuantities[itemId] = String(i.quantity ?? 1);
            if (i.customization) itemCustomizations[itemId] = String(i.customization);
            if (i.price) itemPrices[itemId] = String(i.price);
          }
        });

        const baseAmount = Math.max(
          0,
          (Number(orderToEdit.totalAmount) || 0) -
            (Number(orderToEdit.transportCost) || 0) -
            (Number(orderToEdit.serviceCost) || 0) -
            (Number(orderToEdit.waterBottlesCost) || 0) +
            (Number(orderToEdit.discount) || 0)
        );

        const defaultMeal: FormMealType = {
          id: defaultId,
          eventName: orderToEdit.eventName || '',
          venue: '',
          menuType: 'session',
          selectedMenuItems: selectedItems,
          pricingMethod: 'manual',
          numberOfPlates: '',
          platePrice: '',
          manualAmount: String(baseAmount),
          date: orderToEdit.eventDate || toLocalDateStr(),
          time: '',
          services: [],
          numberOfMembers: '',
          itemCustomizations,
          itemQuantities,
          itemPrices,
          description: '',
        };

        setMealTypes([defaultMeal]);
        setExpandedMealCards({ [defaultId]: true });
      }

      // Parse stalls if available (coerce itemQuantities to strings for TextInput)
      if (Array.isArray(orderToEdit.stalls) && orderToEdit.stalls.length > 0) {
        setShowStalls(true);
        const loadedStalls: FormStall[] = orderToEdit.stalls.map((s: any) => ({
          id: s.id || generateId(),
          category: s.category || '',
          description: s.description || '',
          selectedMenuItems: s.selectedMenuItems || [],
          itemCustomizations: s.itemCustomizations || {},
          itemQuantities: s.itemQuantities && typeof s.itemQuantities === 'object'
            ? Object.fromEntries(Object.entries(s.itemQuantities).map(([k, v]) => [k, String(v ?? 1)]))
            : {},
          pricingMethod: s.pricingMethod || 'manual',
          numberOfPlates: s.numberOfPlates ? String(s.numberOfPlates) : '',
          platePrice: s.platePrice ? String(s.platePrice) : '',
          manualAmount: s.manualAmount ? String(s.manualAmount) : '',
          cost: s.cost ? String(s.cost) : '',
          numberOfMembers: s.numberOfMembers ? String(s.numberOfMembers) : '',
          eventName: s.eventName || '',
          venue: s.venue || '',
          date: s.date || '',
          time: s.time || '',
          services: s.services || [],
        }));
        setStalls(loadedStalls);
      }
    } else {
      originalAdvanceRef.current = 0;
      if (mealTypes.length === 0) {
        handleAddMealType();
      }
    }
  }, [isEditing, prefillSource]);

  // Check for saved draft on fresh New Order open
  useEffect(() => {
    if (isEditing || duplicateFrom) return;
    AsyncStorage.getItem(DRAFT_KEY)
      .then((raw) => {
        if (!raw) return;
        const draft = JSON.parse(raw);
        if (draft && (draft.customerId || draft.eventName || (draft.mealTypes && draft.mealTypes.length > 0))) {
          setCustomerId(draft.customerId || '');
          setEventName(draft.eventName || '');
          if (draft.orderType) setOrderType(draft.orderType);
          if (Array.isArray(draft.mealTypes) && draft.mealTypes.length > 0) setMealTypes(draft.mealTypes);
          if (Array.isArray(draft.stalls)) setStalls(draft.stalls);
          if (draft.discount) setDiscount(draft.discount);
          if (draft.transportCost) setTransportCost(draft.transportCost);
          if (draft.serviceCost) setServiceCost(draft.serviceCost);
          if (draft.waterBottlesCost) setWaterBottlesCost(draft.waterBottlesCost);
          if (draft.paymentNotes) setPaymentNotes(draft.paymentNotes);
          if (draft.handwrittenText) handwriting.reset(draft.handwrittenText);
          setDraftBanner(true);
        }
      })
      .catch(() => {});
  }, [isEditing, duplicateFrom]);

  // Autosave in-progress draft (debounced)
  useEffect(() => {
    if (isEditing || duplicateFrom) return;
    const hasContent = Boolean(customerId || eventName.trim() || handwriting.text.trim() || mealTypes.some((m) => m.selectedMenuItems.length > 0));
    if (!hasContent) return;
    const t = setTimeout(() => {
      AsyncStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          customerId,
          eventName,
          orderType,
          mealTypes,
          stalls,
          discount,
          transportCost,
          serviceCost,
          waterBottlesCost,
          paymentNotes,
          handwrittenText: handwriting.text,
        })
      ).catch(() => {});
    }, 600);
    return () => clearTimeout(t);
  }, [isEditing, duplicateFrom, customerId, eventName, orderType, mealTypes, stalls, discount, transportCost, serviceCost, waterBottlesCost, paymentNotes, handwriting.text]);

  const discardDraft = async () => {
    await AsyncStorage.removeItem(DRAFT_KEY).catch(() => {});
    setDraftBanner(false);
    resetForm();
    showToast('Draft discarded', 'info');
  };

  const getDateConflicts = (dateStr: string) => {
    if (!dateStr || !Array.isArray(existingOrders)) return { count: 0, plates: 0 };
    const matches = existingOrders.filter((o: any) => {
      if (isEditing && o.id === orderToEdit?.id) return false;
      if (String(o.status || '').toLowerCase() === 'cancelled') return false;
      const d = o.eventDate ? String(o.eventDate).split('T')[0] : '';
      return d === dateStr;
    });
    const plates = matches.reduce((sum: number, o: any) => sum + Number(o.numberOfMembers || 0), 0);
    return { count: matches.length, plates };
  };

  // Keep unsaved new orders intact on tab switches; only initialize if empty.
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      const currentOrderToEdit = route.params?.orderToEdit;
      const currentDuplicateFrom = route.params?.duplicateFrom;
      if (!currentOrderToEdit && !currentDuplicateFrom && mealTypes.length === 0) {
        AsyncStorage.getItem(DRAFT_KEY)
          .then((raw) => {
            if (raw) return;
            const freshMealId = Math.random().toString(36).substring(2, 9);
            const freshMeal: FormMealType = {
              id: freshMealId,
              eventName: '',
              venue: '',
              menuType: '',
              selectedMenuItems: [],
              pricingMethod: 'manual',
              numberOfPlates: '',
              platePrice: '',
              manualAmount: '',
              date: toLocalDateStr(),
              time: '',
              services: [],
              numberOfMembers: '',
              itemCustomizations: {},
              itemQuantities: {},
              itemPrices: {},
              description: ''
            };
            setMealTypes([freshMeal]);
            setExpandedMealCards({ [freshMealId]: true });
          })
          .catch(() => {});
      }
    });
    return unsubscribe;
  }, [navigation, route.params, mealTypes.length]);


  const filteredCustomersList = useMemo(() => {
    if (!customerSearch.trim()) return customers;
    const query = customerSearch.toLowerCase();
    return customers.filter(c => 
      c.name.toLowerCase().includes(query) || c.phone.includes(query)
    );
  }, [customers, customerSearch]);

  /** Session type of the meal whose dishes are being picked (empty for stalls). */
  const activeSessionType = useMemo(() => {
    if (!activeMealIdForItemSelection) return '';
    return mealTypes.find(mt => mt.id === activeMealIdForItemSelection)?.menuType || '';
  }, [activeMealIdForItemSelection, mealTypes]);

  const isBreakfastSession = useMemo(() => {
    if (activeMealIdForItemSelection) {
      const meal = mealTypes.find(mt => mt.id === activeMealIdForItemSelection);
      return isBreakfastOrTiffin(meal?.menuType, meal?.eventName);
    }
    return false;
  }, [activeMealIdForItemSelection, mealTypes]);

  const currentPickerCategories = useMemo(() => {
    if (isBreakfastSession) return BREAKFAST_CATEGORIES;
    const t = MENU_TYPES.find(x => x.value === activeSessionType);
    // First chip names the session so it's clear the list is limited to it
    return t
      ? FOOD_CATEGORIES.map(c => (c.id === 'all' ? { ...c, label: `${SESSION_EMOJI[t.value] || ''} All ${t.label}`.trim() } : c))
      : FOOD_CATEGORIES;
  }, [isBreakfastSession, activeSessionType]);

  const filteredMenuItemsList = useMemo(() => {
    let activeMenu = menuItems.filter(item => item.isActive);

    // 1. Only this session's dishes (Breakfast → breakfast items, Lunch → lunch items, ...),
    //    unless the user explicitly asks for the full menu
    if (selectedCategory !== 'all_catalogue') {
      activeMenu = activeMenu.filter(item => itemMatchesSession(item, activeSessionType));
    }

    // 2. Optional sub-category within the session
    if (!['all', 'all_breakfast', 'all_catalogue'].includes(selectedCategory)) {
      activeMenu = selectedCategory === 'breakfast' && isBreakfastSession
        ? activeMenu.filter(item => isBreakfastItem(item))
        : activeMenu.filter(item => getItemSubCategory(item) === selectedCategory);
    }

    if (!itemSearch.trim()) return activeMenu;
    const query = itemSearch.toLowerCase();
    return activeMenu.filter(item => 
      item.name.toLowerCase().includes(query) || 
      (item.nameTelugu && item.nameTelugu.includes(query))
    );
  }, [menuItems, selectedCategory, itemSearch, isBreakfastSession, activeSessionType]);

  const selectedCustomerObj = useMemo(() => {
    return customers.find(c => c.id === customerId);
  }, [customers, customerId]);

  // Total pricing calculations
  const totals = useMemo(() => {
    let mealTypesTotal = 0;
    let waterTotal = 0;

    mealTypes.forEach(mt => {
      let mtTotal = 0;
      mt.selectedMenuItems.forEach(itemId => {
        const item = menuItems.find(m => m.id === itemId);
        if (item && item.price) {
          const qty = parseFloat(mt.itemQuantities[itemId] || '1');
          if (item.name.toLowerCase().includes('water') && item.name.toLowerCase().includes('bottle')) {
            waterTotal += item.price * qty;
          } else if (mt.menuType !== 'saree') {
            // Saree sessions price items from mt.itemPrices below; don't double-charge catalog price.
            mtTotal += item.price * qty;
          }
        }
      });

      if (mt.pricingMethod === 'plate-based') {
        const plates = parseFloat(mt.numberOfPlates) || parseFloat(mt.numberOfMembers) || 0;
        mtTotal += plates * (parseFloat(mt.platePrice) || 0);
      } else if (mt.menuType === 'saree') {
        const sareeTotal = mt.selectedMenuItems.reduce((sum, itemId) => {
          const price = parseFloat(mt.itemPrices[itemId] || '0') || 0;
          const qty = parseFloat(mt.itemQuantities[itemId] || '1') || 0;
          return sum + (price * qty);
        }, 0);
        mtTotal += sareeTotal;
      } else {
        mtTotal += parseFloat(mt.manualAmount) || 0;
      }
      mealTypesTotal += mtTotal;
    });

    const stallsTotal = showStalls ? stalls.reduce((sum, s) => {
      let sTotal = 0;
      if (s.pricingMethod === 'plate-based') {
        const plates = parseFloat(s.numberOfPlates) || parseFloat(s.numberOfMembers) || 0;
        sTotal = plates * (parseFloat(s.platePrice) || 0);
      } else {
        sTotal = parseFloat(s.manualAmount) || parseFloat(s.cost) || 0;
      }
      return sum + sTotal;
    }, 0) : 0;

    const transport = parseFloat(transportCost) || 0;
    const service = parseFloat(serviceCost) || 0;
    const discountVal = parseFloat(discount) || 0;
    const waterBottles = waterTotal > 0 ? waterTotal : (parseFloat(waterBottlesCost) || 0);

    const total = Math.max(0, mealTypesTotal + transport + service + waterBottles + stallsTotal - discountVal);
    const advance = parseFloat(advancePaid) || 0;
    const balance = Math.max(0, total - advance);

    return { total, balance, waterTotal, stallsTotal, mealTypesTotal };
  }, [mealTypes, stalls, showStalls, transportCost, serviceCost, discount, waterBottlesCost, advancePaid, menuItems]);

  // Keep advancePaid updated if full paid toggle is active
  useEffect(() => {
    if (isFullyPaid) {
      setAdvancePaid(String(totals.total));
    }
  }, [totals.total, isFullyPaid]);


  const handleAddMealType = () => {
    const id = generateId();
    const newMeal: FormMealType = {
      id,
      eventName: '',
      venue: '',
      menuType: '',
      selectedMenuItems: [],
      pricingMethod: 'manual',
      numberOfPlates: '',
      platePrice: '',
      manualAmount: '',
      date: '',
      time: '',
      services: [],
      numberOfMembers: '',
      itemCustomizations: {},
      itemQuantities: {},
      itemPrices: {},
      description: ''
    };
    // Pre-fill date & venue from the previous session — most events share them
    setMealTypes(prev => {
      const last = prev[prev.length - 1];
      return [...prev, { ...newMeal, date: last?.date || newMeal.date, venue: last?.venue || '' }];
    });
    setExpandedMealCards(prev => ({ ...prev, [id]: true }));
  };

  const handleRemoveMealType = (id: string) => {
    if (mealTypes.length === 1) {
      showToast('You must have at least one meal session', 'error');
      return;
    }
    Alert.alert('Remove Session', 'Are you sure you want to delete this session?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => {
          setMealTypes(prev => prev.filter(mt => mt.id !== id));
      }}
    ]);
  };

  const handleUpdateMealField = (id: string, field: keyof FormMealType, value: any) => {
    setMealTypes(prev => prev.map(mt => {
      if (mt.id === id) {
        const updated = { ...mt, [field]: value } as FormMealType;
        if (field === 'numberOfMembers' && mt.pricingMethod === 'plate-based') {
          updated.numberOfPlates = value;
        }
        if (field === 'pricingMethod' && value === 'plate-based') {
          updated.numberOfPlates = mt.numberOfMembers;
        }
        return updated;
      }
      return mt;
    }));
  };

  const handleSelectCommonItems = (mealId: string) => {
    const commonItems = menuItems.filter(item => {
      const isCommonFlag = item.isCommon === true;
      const nameMatch = item.name.toLowerCase().includes('common');
      return isCommonFlag || nameMatch;
    });

    if (commonItems.length === 0) {
      showToast('No common items found', 'error');
      return;
    }

    setMealTypes(prev => prev.map(mt => {
      if (mt.id === mealId) {
        const newIds = Array.from(new Set([...mt.selectedMenuItems, ...commonItems.map(i => i.id)]));
        const newQuantities = { ...mt.itemQuantities };
        const newCustomizations = { ...mt.itemCustomizations };

        commonItems.forEach(item => {
          if (!newQuantities[item.id]) newQuantities[item.id] = '1';
          if (!newCustomizations[item.id] && item.description) {
            newCustomizations[item.id] = item.description;
          }
        });

        return {
          ...mt,
          selectedMenuItems: newIds,
          itemQuantities: newQuantities,
          itemCustomizations: newCustomizations
        };
      }
      return mt;
    }));
    showToast('Common items added', 'success');
  };

  const handleAddStall = () => {
    const id = generateId();
    const newStall: FormStall = {
      id,
      category: '',
      description: '',
      selectedMenuItems: [],
      itemCustomizations: {},
      itemQuantities: {},
      pricingMethod: 'manual',
      numberOfPlates: '',
      platePrice: '',
      manualAmount: '',
      cost: '',
      numberOfMembers: '',
      eventName: '',
      venue: '',
      date: '',
      time: '',
      services: []
    };
    setStalls(prev => [...prev, newStall]);
    setExpandedStallCards(prev => ({ ...prev, [id]: true }));
    setShowStalls(true);
  };

  const handleRemoveStall = (id: string) => {
    setStalls(prev => prev.filter(s => s.id !== id));
    if (stalls.length <= 1) setShowStalls(false);
  };

  const handleUpdateStallField = (id: string, field: keyof FormStall, value: any) => {
    setStalls(prev => prev.map(s => {
      if (s.id === id) {
        const updated = { ...s, [field]: value } as FormStall;
        if (field === 'numberOfMembers' && s.pricingMethod === 'plate-based') {
          updated.numberOfPlates = value;
        }
        if (field === 'pricingMethod' && value === 'plate-based') {
          updated.numberOfPlates = s.numberOfMembers;
        }
        return updated;
      }
      return s;
    }));
  };

  const openItemSelector = (mealId: string | null, stallId: string | null, menuTypeOverride?: string) => {
    setActiveMealIdForItemSelection(mealId);
    setActiveStallIdForItemSelection(stallId);
    setItemSearch('');

    if (mealId) {
      const meal = mealTypes.find(mt => mt.id === mealId);
      if (isBreakfastOrTiffin(menuTypeOverride ?? meal?.menuType, meal?.eventName)) {
        setSelectedCategory('all_breakfast');
      } else {
        setSelectedCategory('all');
      }
    } else {
      setSelectedCategory('all');
    }

    setItemModalVisible(true);
  };

  const handleQuickAddDish = async () => {
    if (!quickAddDishForm.name.trim()) {
      Alert.alert('Required', 'Dish name is required');
      return;
    }

    try {
      const newDishPayload = {
        name: quickAddDishForm.name.trim(),
        nameTelugu: quickAddDishForm.nameTelugu.trim() || undefined,
        type: [quickAddDishForm.category],
        isCommon: false,
        isActive: true,
      };

      const createdDish = await createMenuItem(newDishPayload).unwrap();
      const dishId = createdDish.id || (createdDish as any)._id;

      showToast(`Added "${createdDish.name}" to menu & session!`, 'success');

      // Add newly created dish to target meal session
      const targetId = quickAddTargetMealId || activeMealIdForItemSelection;
      if (targetId) {
        setMealTypes(prev => prev.map(mt => {
          if (mt.id === targetId) {
            const isSelected = mt.selectedMenuItems.includes(dishId);
            if (!isSelected) {
              return {
                ...mt,
                selectedMenuItems: [...mt.selectedMenuItems, dishId],
                itemQuantities: { ...mt.itemQuantities, [dishId]: '1' },
                itemCustomizations: { ...mt.itemCustomizations }
              };
            }
          }
          return mt;
        }));
      }

      setQuickAddDishForm({ name: '', nameTelugu: '', category: 'breakfast' });
      setQuickAddDishModalVisible(false);
    } catch (err: any) {
      console.error('Failed to create quick menu item:', err);
      Alert.alert('Error', 'Failed to save new dish to menu');
    }
  };

  const handleToggleItem = (itemId: string) =>
    toggleDishFor(activeMealIdForItemSelection, activeStallIdForItemSelection, itemId);

  const toggleDishFor = (mealId: string | null, stallId: string | null, itemId: string) => {
    if (mealId) {
      setMealTypes(prev => prev.map(mt => {
        if (mt.id === mealId) {
          const isSelected = mt.selectedMenuItems.includes(itemId);
          const newIds = isSelected 
            ? mt.selectedMenuItems.filter(id => id !== itemId)
            : [...mt.selectedMenuItems, itemId];
          
          const newQuantities = { ...mt.itemQuantities };
          const newCustomizations = { ...mt.itemCustomizations };
          const newPrices = { ...mt.itemPrices };

          if (!isSelected) {
            newQuantities[itemId] = '1';
            newPrices[itemId] = '';
            const item = menuItems.find(i => i.id === itemId);
            if (item?.description) {
              newCustomizations[itemId] = item.description;
            }
          } else {
            delete newQuantities[itemId];
            delete newCustomizations[itemId];
            delete newPrices[itemId];
          }

          return {
            ...mt,
            selectedMenuItems: newIds,
            itemQuantities: newQuantities,
            itemCustomizations: newCustomizations,
            itemPrices: newPrices
          };
        }
        return mt;
      }));
    } else if (stallId) {
      setStalls(prev => prev.map(st => {
        if (st.id === stallId) {
          const isSelected = st.selectedMenuItems.includes(itemId);
          const newIds = isSelected 
            ? st.selectedMenuItems.filter(id => id !== itemId)
            : [...st.selectedMenuItems, itemId];
          
          const newQuantities = { ...st.itemQuantities };
          const newCustomizations = { ...st.itemCustomizations };

          if (!isSelected) {
            newQuantities[itemId] = '1';
            const item = menuItems.find(i => i.id === itemId);
            if (item?.description) {
              newCustomizations[itemId] = item.description;
            }
          } else {
            delete newQuantities[itemId];
            delete newCustomizations[itemId];
          }

          return {
            ...st,
            selectedMenuItems: newIds,
            itemQuantities: newQuantities,
            itemCustomizations: newCustomizations
          };
        }
        return st;
      }));
    }
  };

  const handleSaveCustomer = async () => {
    if (!newCustomerForm.name.trim() || !newCustomerForm.phone.trim() || !newCustomerForm.address.trim()) {
      Alert.alert('Validation Error', 'Name, Phone and Address are required.');
      return;
    }
    try {
      const result = await createCustomer(newCustomerForm).unwrap();
      setCustomerId(result.id);
      setNewCustomerModalVisible(false);
      setNewCustomerForm({ name: '', phone: '', address: '' });
      showToast('Customer created and selected!', 'success');
    } catch (err) {
      console.error(err);
      Alert.alert('Error', 'Failed to create customer');
    }
  };

  /** Keeps the handwritten note with the order: the internal note is saved on the order itself. */
  const addHandwritingToNote = (text: string) => {
    if (paymentNotes.includes(text)) {
      showToast('Already in the internal note', 'info');
      return;
    }
    setPaymentNotes(paymentNotes.trim() ? `${paymentNotes.trim()}\n\n${text}` : text);
    showToast('Added to the internal note in the Payment step', 'success');
  };

  const handleSubmit = async () => {
    if (!customerId) {
      Alert.alert('Validation Error', 'Please select a customer.');
      return;
    }
    if (!eventName.trim()) {
      Alert.alert('Validation Error', 'Please enter an event name.');
      return;
    }
    if (mealTypes.length === 0) {
      Alert.alert('Validation Error', 'Please add at least one meal session.');
      return;
    }

    for (let i = 0; i < mealTypes.length; i++) {
      const mt = mealTypes[i];
      if (!mt.menuType) {
        Alert.alert('Validation Error', `Please select a session type for Session #${i + 1}`);
        return;
      }
      if (mt.selectedMenuItems.length === 0) {
        Alert.alert('Validation Error', `Please select at least one item for session: ${mt.menuType}`);
        return;
      }
      if (!mt.date) {
        Alert.alert('Validation Error', `Please provide a date (YYYY-MM-DD) for session: ${mt.menuType}`);
        return;
      }
    }

    try {
      const mealTypeAmountsPayload: Record<string, any> = {};
      mealTypes.forEach(mt => {
        const sessionItemsSubtotal = mt.selectedMenuItems.reduce((sum, itemId) => {
          const item = menuItems.find((m) => m.id === itemId);
          if (!item || !item.price || isWaterItem(item) || mt.menuType === 'saree') return sum;
          return sum + item.price * (parseFloat(mt.itemQuantities[itemId] || '1') || 0);
        }, 0);
        const sareeAmount = mt.menuType === 'saree'
          ? mt.selectedMenuItems.reduce((sum, itemId) => {
              const price = parseFloat(mt.itemPrices[itemId] || '0') || 0;
              const qty = parseFloat(mt.itemQuantities[itemId] || '1') || 0;
              return sum + price * qty;
            }, 0)
          : 0;
        const baseAmount = mt.pricingMethod === 'plate-based'
          ? (parseFloat(mt.numberOfPlates) || parseFloat(mt.numberOfMembers) || 0) * (parseFloat(mt.platePrice) || 0)
          : mt.menuType === 'saree'
          ? sareeAmount
          : parseFloat(mt.manualAmount) || 0;

        mealTypeAmountsPayload[mt.id] = {
          menuType: mt.menuType,
          amount: baseAmount + sessionItemsSubtotal,
          date: mt.date,
          time: mt.time,
          venue: mt.venue,
          services: mt.services,
          numberOfMembers: parseInt(mt.numberOfMembers) || 0,
          pricingMethod: mt.pricingMethod,
          numberOfPlates: parseFloat(mt.numberOfPlates) || 0,
          platePrice: parseFloat(mt.platePrice) || 0,
          manualAmount: parseFloat(mt.manualAmount) || 0,
          eventName: mt.eventName || eventName,
          description: mt.description,
          itemPrices: mt.menuType === 'saree' ? Object.fromEntries(
            Object.entries(mt.itemPrices).map(([k, v]) => [k, parseFloat(v) || 0])
          ) : undefined
        };
      });

      const orderItems = mealTypes.flatMap(mt =>
        mt.selectedMenuItems.map(menuItemId => ({
          menuItemId,
          quantity: parseFloat(mt.itemQuantities[menuItemId] || '1'),
          mealType: mt.id,
          customization: mt.itemCustomizations[menuItemId] || null,
          price: mt.menuType === 'saree' ? parseFloat(mt.itemPrices[menuItemId]) || 0 : undefined
        }))
      );

      const stallItems = stalls.flatMap(s =>
        s.selectedMenuItems.map(menuItemId => ({
          menuItemId,
          quantity: parseFloat(s.itemQuantities[menuItemId] || '1'),
          mealType: s.id,
          customization: s.itemCustomizations[menuItemId] || null
        }))
      );

      const stallsPayload = stalls.map(s => ({
        id: s.id,
        category: s.category,
        description: s.description,
        selectedMenuItems: s.selectedMenuItems,
        itemCustomizations: s.itemCustomizations,
        itemQuantities: s.itemQuantities,
        pricingMethod: s.pricingMethod,
        numberOfPlates: parseFloat(s.numberOfPlates) || 0,
        platePrice: parseFloat(s.platePrice) || 0,
        manualAmount: parseFloat(s.manualAmount) || 0,
        cost: s.pricingMethod === 'plate-based'
          ? (parseFloat(s.numberOfPlates) || parseFloat(s.numberOfMembers) || 0) * (parseFloat(s.platePrice) || 0)
          : parseFloat(s.manualAmount) || parseFloat(s.cost) || 0,
        numberOfMembers: parseInt(s.numberOfMembers) || 0,
        eventName: s.eventName || eventName,
        venue: s.venue,
        date: s.date,
        time: s.time,
        services: s.services
      }));

      const sortedDates = mealTypes
        .map(mt => mt.date)
        .filter(Boolean)
        .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
      
      const primaryDate = sortedDates[0] || toLocalDateStr();
      const submittedAdvance = Math.max(0, parseFloat(advancePaid) || 0);
      // On edit, only send the newly collected delta as additionalPayment so the backend
      // never double-records the historical advance payment.
      const additionalPayment = isEditing
        ? Math.max(0, submittedAdvance - originalAdvanceRef.current)
        : submittedAdvance;

      const payload = {
        customerId,
        eventName,
        orderType,
        items: [...orderItems, ...stallItems],
        totalAmount: totals.total,
        advancePaid: submittedAdvance,
        remainingAmount: totals.balance,
        mealTypeAmounts: mealTypeAmountsPayload,
        stalls: stallsPayload,
        transportCost: Math.max(0, parseFloat(transportCost) || 0),
        serviceCost: Math.max(0, parseFloat(serviceCost) || 0),
        waterBottlesCost: totals.waterTotal > 0 ? totals.waterTotal : Math.max(0, parseFloat(waterBottlesCost) || 0),
        discount: Math.max(0, parseFloat(discount) || 0),
        paymentMethod,
        additionalPayment,
        internalNote: paymentNotes,
        eventDate: primaryDate
      };

      if (isEditing && orderToEdit?.id) {
        await updateOrder({ id: orderToEdit.id, ...payload }).unwrap();
        showToast('Order updated successfully!', 'success');
      } else {
        await createOrder({ ...payload, status: 'pending' }).unwrap();
        await AsyncStorage.removeItem(DRAFT_KEY).catch(() => {});
        showToast('Order created successfully!', 'success');
      }

      resetForm();
      navigation.setParams({ orderToEdit: undefined });
      navigation.goBack();
    } catch (err: any) {
      console.error('Error submitting order:', err);
      const errMsg = err?.data?.error || 'Failed to submit order.';
      Alert.alert('Submission Error', errMsg);
    }
  };

  const insets = useSafeAreaInsets();
  const scrollRef = useRef<any>(null);
  const isSubmitting = isCreatingOrder || isUpdatingOrder;

  /* ---------------- Derived helpers ---------------- */

  const isWaterItem = (item: any) => {
    const n = (item?.name || '').toLowerCase();
    return n.includes('water') && n.includes('bottle');
  };

  /** Session subtotal — mirrors the `totals` calculation (water bottle items are billed separately). */
  const sessionTotal = (mt: FormMealType) => {
    let t = 0;
    mt.selectedMenuItems.forEach((itemId) => {
      const item = menuItems.find((m) => m.id === itemId);
      if (item?.price && !isWaterItem(item) && mt.menuType !== 'saree') {
        t += item.price * parseFloat(mt.itemQuantities[itemId] || '1');
      }
    });
    if (mt.pricingMethod === 'plate-based') {
      t += (parseFloat(mt.numberOfPlates) || parseFloat(mt.numberOfMembers) || 0) * (parseFloat(mt.platePrice) || 0);
    } else if (mt.menuType === 'saree') {
      t += mt.selectedMenuItems.reduce(
        (sum, id) => sum + (parseFloat(mt.itemPrices[id] || '0') || 0) * (parseFloat(mt.itemQuantities[id] || '1') || 0),
        0
      );
    } else {
      t += parseFloat(mt.manualAmount) || 0;
    }
    return t;
  };

  const stallTotal = (s: FormStall) =>
    s.pricingMethod === 'plate-based'
      ? (parseFloat(s.numberOfPlates) || parseFloat(s.numberOfMembers) || 0) * (parseFloat(s.platePrice) || 0)
      : parseFloat(s.manualAmount) || parseFloat(s.cost) || 0;

  const sessionLabel = (mt: FormMealType, index: number) => {
    const t = MENU_TYPES.find((x) => x.value === mt.menuType);
    if (t) return `${SESSION_EMOJI[t.value] || ''} ${t.label}`.trim();
    return mt.menuType ? mt.menuType.charAt(0).toUpperCase() + mt.menuType.slice(1) : `Session ${index + 1}`;
  };

  const niceDate = (d: string) =>
    d ? getDateObj(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';

  const totalDishes = mealTypes.reduce((n, mt) => n + mt.selectedMenuItems.length, 0);
  const waterCharge = totals.waterTotal > 0 ? totals.waterTotal : parseFloat(waterBottlesCost) || 0;

  /** Set a dish quantity for a session or stall. Quantity 0 removes the dish (allows typing "." / "0."). */
  const setDishQty = (mealId: string | null, stallId: string | null, itemId: string, qty: string) => {
    const trimmed = qty.trim();
    const isIntermediateDecimal = trimmed === '' || trimmed === '.' || trimmed === '0.' || trimmed.endsWith('.');
    const n = Number(trimmed);
    if (!isIntermediateDecimal && (isNaN(n) || n <= 0)) {
      toggleDishFor(mealId, stallId, itemId); // remove
      return;
    }
    if (mealId) {
      setMealTypes((prev) => prev.map((mt) => (mt.id === mealId ? { ...mt, itemQuantities: { ...mt.itemQuantities, [itemId]: qty } } : mt)));
    } else if (stallId) {
      setStalls((prev) => prev.map((st) => (st.id === stallId ? { ...st, itemQuantities: { ...st.itemQuantities, [itemId]: qty } } : st)));
    }
  };

  const pickerTarget = activeMealIdForItemSelection
    ? mealTypes.find((m) => m.id === activeMealIdForItemSelection)
    : stalls.find((s) => s.id === activeStallIdForItemSelection);

  const setAdvance = (value: number | string, full = false) => {
    const str = String(value);
    setAdvancePaid(str);
    setIsFullyPaid(full && totals.total > 0);
    if (!full) setPreviousPartialAdvance(str);
  };

  /* ---------------- Step navigation ---------------- */

  const validateStep = (s: number): string | null => {
    if (s === 0) {
      if (!customerId) return 'Please select a customer';
      if (!eventName.trim()) return 'Please enter an event name';
    }
    if (s === 1) {
      if (mealTypes.length === 0) return 'Add at least one session';
      for (let i = 0; i < mealTypes.length; i++) {
        const mt = mealTypes[i];
        if (!mt.menuType) return `Choose a type for session ${i + 1}`;
        if (!mt.date) return `Pick a date for ${sessionLabel(mt, i)}`;
        if (mt.selectedMenuItems.length === 0) return `Add at least one dish to ${sessionLabel(mt, i)}`;
      }
    }
    return null;
  };

  const stepOpacity = useRef(new Animated.Value(1)).current;
  const stepSlide = useRef(new Animated.Value(0)).current;
  const prevStepRef = useRef(step);

  useEffect(() => {
    const dir = step >= prevStepRef.current ? 1 : -1;
    prevStepRef.current = step;
    stepOpacity.setValue(0);
    stepSlide.setValue(dir * 26);
    Animated.parallel([
      Animated.timing(stepOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(stepSlide, { toValue: 0, speed: 20, bounciness: 2, useNativeDriver: true }),
    ]).start();
  }, [step, stepOpacity, stepSlide]);

  const goToStep = (target: number) => {
    if (target <= step) {
      setStep(target);
    } else {
      for (let i = step; i < target; i++) {
        const err = validateStep(i);
        if (err) {
          showToast(err, 'error');
          setStep(i);
          return;
        }
      }
      setStep(target);
    }
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const goNext = () => {
    if (step < STEPS.length - 1) goToStep(step + 1);
    else handleSubmit();
  };

  const exitScreen = () => {
    resetForm();
    navigation.setParams({ orderToEdit: undefined });
    navigation.goBack();
  };

  const goBack = () => (step > 0 ? goToStep(step - 1) : exitScreen());

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step > 0) {
        setStep((s) => s - 1);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [step]);

  /* ---------------- Step 1: Customer ---------------- */

  const renderCustomerStep = () => (
    <>
      <Text style={styles.stepTitle}>Who is this order for?</Text>
      <Text style={styles.stepSubtitle}>Pick an existing customer or add a new one.</Text>

      {selectedCustomerObj ? (
        <View style={[styles.card, styles.selectedCustomer]}>
          <Avatar name={selectedCustomerObj.name} size={50} />
          <View style={{ flex: 1 }}>
            <Text style={styles.custName} numberOfLines={1}>{selectedCustomerObj.name}</Text>
            <View style={styles.inlineRow}>
              <Phone size={12} color={Colors.textTertiary} />
              <Text style={styles.custMeta}>{selectedCustomerObj.phone}</Text>
            </View>
            {!!selectedCustomerObj.address && (
              <View style={styles.inlineRow}>
                <MapPin size={12} color={Colors.textTertiary} />
                <Text style={styles.custMeta} numberOfLines={1}>{selectedCustomerObj.address}</Text>
              </View>
            )}
          </View>
          <Pressable onPress={() => setCustomerId('')} hitSlop={10}>
            <Text style={styles.linkText}>Change</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <SearchBar value={customerSearch} onChangeText={setCustomerSearch} placeholder="Search by name or phone" />

          <PressableScale
            style={styles.addCustomerRow}
            onPress={() => {
              const q = customerSearch.trim();
              const isPhone = /^[\d\s+]+$/.test(q);
              setNewCustomerForm({ name: isPhone ? '' : q, phone: isPhone ? q : '', address: '' });
              setNewCustomerModalVisible(true);
            }}
          >
            <View style={styles.addCustomerIcon}>
              <UserPlus size={18} color={Colors.primary} />
            </View>
            <Text style={styles.addCustomerText}>
              {customerSearch.trim() ? `Add "${customerSearch.trim()}" as new customer` : 'Add new customer'}
            </Text>
            <ChevronRight size={18} color={Colors.primary} />
          </PressableScale>

          <View style={[styles.card, { paddingVertical: 4 }]}>
            {loadingCustomers ? (
              <ActivityIndicator color={Colors.primary} style={{ paddingVertical: 24 }} />
            ) : filteredCustomersList.length === 0 ? (
              <EmptyState icon={Users} title="No customers found" message="Try another name or add them as a new customer." />
            ) : (
              filteredCustomersList.slice(0, 30).map((c, idx, arr) => (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    setCustomerId(c.id);
                    setCustomerSearch('');
                  }}
                  style={({ pressed }) => [styles.custRow, idx < arr.length - 1 && styles.divider, pressed && { opacity: 0.6 }]}
                >
                  <Avatar name={c.name} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.custRowName} numberOfLines={1}>{c.name}</Text>
                    <Text style={styles.custMeta}>{c.phone}</Text>
                  </View>
                  <ChevronRight size={18} color={Colors.textTertiary} />
                </Pressable>
              ))
            )}
          </View>
          {filteredCustomersList.length > 30 && (
            <Text style={styles.helperText}>Showing 30 of {filteredCustomersList.length} — search to find others.</Text>
          )}
        </>
      )}

      <HandwritingCard scan={handwriting} onAddToNote={addHandwritingToNote} />

      <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Event</Text>
      <Field
        label="Event name"
        icon={Sparkles}
        value={eventName}
        onChangeText={setEventName}
        placeholder="e.g. Wedding reception, Housewarming"
      />
    </>
  );

  /* ---------------- Step 2: Menu (sessions) ---------------- */

  const renderDishRows = (target: { mealId: string | null; stallId: string | null }, ids: string[], data: any) =>
    ids.map((itemId) => {
      const dish = menuItems.find((i) => i.id === itemId);
      if (!dish) return null;
      const isSaree = target.mealId && data.menuType === 'saree';
      return (
        <View key={itemId} style={styles.dishRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.dishName} numberOfLines={1}>{dish.name}</Text>
            {!!dish.nameTelugu && <Text style={styles.dishTelugu} numberOfLines={1}>{dish.nameTelugu}</Text>}
            {target.mealId && (
              <TextInput
                style={styles.noteInput}
                value={data.itemCustomizations[itemId] || ''}
                onChangeText={(t) => handleUpdateMealField(target.mealId!, 'itemCustomizations', { ...data.itemCustomizations, [itemId]: t })}
                placeholder="Add note (spice level, sweetness…)"
                placeholderTextColor={Colors.textTertiary}
              />
            )}
            {isSaree && (
              <View style={styles.sareePriceBox}>
                <Text style={styles.fieldPrefix}>₹</Text>
                <TextInput
                  style={styles.sareePriceInput}
                  value={data.itemPrices[itemId] || ''}
                  keyboardType="numeric"
                  onChangeText={(t) => handleUpdateMealField(target.mealId!, 'itemPrices', { ...data.itemPrices, [itemId]: t })}
                  placeholder="Price per unit"
                  placeholderTextColor={Colors.textTertiary}
                />
              </View>
            )}
          </View>
          <QtyStepper
            value={data.itemQuantities[itemId] ?? '1'}
            onChange={(q) => setDishQty(target.mealId, target.stallId, itemId, q)}
          />
        </View>
      );
    });

  const renderSession = (mt: FormMealType, index: number) => {
    const suggestions = menuItems
      .filter((item) => {
        // Quick add only offers dishes of this session's type (none until a type is chosen)
        if (!mt.menuType || !item.isActive || mt.selectedMenuItems.includes(item.id)) return false;
        return itemMatchesSession(item, mt.menuType);
      })
      .slice(0, 12);

    return (
      <View key={mt.id} style={[styles.card, { marginBottom: 16 }]}>
        <View style={styles.sessionHeader}>
          <View style={styles.sessionIndex}>
            <Text style={styles.sessionIndexText}>{index + 1}</Text>
          </View>
          <Text style={styles.sessionTitle} numberOfLines={1}>{sessionLabel(mt, index)}</Text>
          {mealTypes.length > 1 && (
            <Pressable onPress={() => handleRemoveMealType(mt.id)} hitSlop={10} style={styles.trashBtn} accessibilityLabel="Remove session">
              <Trash2 size={16} color={Colors.error} />
            </Pressable>
          )}
        </View>

        <Text style={styles.fieldLabel}>Session type</Text>
        <View style={styles.chipWrap}>
          {MENU_TYPES.map((t) => (
            <Chip
              key={t.value}
              label={`${SESSION_EMOJI[t.value] || ''} ${t.label}`}
              active={mt.menuType === t.value}
              onPress={() => {
                handleUpdateMealField(mt.id, 'menuType', t.value);
                // Picking a session opens its menu straight away when no dishes are chosen yet
                if (mt.selectedMenuItems.length === 0) openItemSelector(mt.id, null, t.value);
              }}
            />
          ))}
        </View>

        <View style={styles.row2}>
          <PickerButton
            style={{ flex: 1.3 }}
            label="Date"
            icon={Calendar}
            value={mt.date ? niceDate(mt.date) : ''}
            placeholder="Pick date"
            onPress={() => setActiveDatePickerMealId(mt.id)}
          />
          <PickerButton
            style={{ flex: 1 }}
            label="Time"
            icon={Clock}
            value={mt.time}
            placeholder="Optional"
            onPress={() => setActiveTimePickerMealId(mt.id)}
          />
        </View>
        {activeDatePickerMealId === mt.id && (
          <DateTimePicker
            value={getDateObj(mt.date)}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            onChange={(event: any, d?: Date) => {
              setActiveDatePickerMealId(null);
              if (d && event.type !== 'dismissed') handleUpdateMealField(mt.id, 'date', formatDateStr(d));
            }}
          />
        )}
        {activeTimePickerMealId === mt.id && (
          <DateTimePicker
            value={getTimeObj(mt.time)}
            mode="time"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(event: any, d?: Date) => {
              setActiveTimePickerMealId(null);
              if (d && event.type !== 'dismissed') handleUpdateMealField(mt.id, 'time', formatTimeStr(d));
            }}
          />
        )}

        {(() => {
          const conflict = getDateConflicts(mt.date);
          if (conflict.count === 0) return null;
          return (
            <View style={{ backgroundColor: Colors.warningLight, borderColor: '#EDD9B8', borderWidth: 1, borderRadius: Radii.md, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 10 }}>
              <Text style={{ fontSize: 12, fontWeight: '600', color: Colors.warning }}>
                {conflict.count} other {conflict.count === 1 ? 'event' : 'events'} already booked on {mt.date}
                {conflict.plates > 0 ? ` · ${conflict.plates} guests` : ''}
              </Text>
            </View>
          );
        })()}

        <View style={styles.row2}>
          <Field
            style={{ flex: 1.3 }}
            label="Venue"
            icon={MapPin}
            value={mt.venue}
            onChangeText={(t: string) => handleUpdateMealField(mt.id, 'venue', t)}
            placeholder="Hall / location"
          />
          <Field
            style={{ flex: 1 }}
            label="Guests"
            icon={Users}
            value={mt.numberOfMembers}
            keyboardType="numeric"
            onChangeText={(t: string) => handleUpdateMealField(mt.id, 'numberOfMembers', t)}
            placeholder="0"
          />
        </View>

        <Text style={styles.fieldLabel}>Pricing</Text>
        <Segmented
          value={mt.pricingMethod}
          onChange={(v: string) => handleUpdateMealField(mt.id, 'pricingMethod', v)}
          options={[
            { value: 'manual', label: mt.menuType === 'saree' ? 'Per item' : 'Fixed amount' },
            { value: 'plate-based', label: 'Per plate' },
          ]}
        />
        {mt.pricingMethod === 'plate-based' ? (
          <View style={styles.row2}>
            <Field
              style={{ flex: 1 }}
              label="Plates"
              value={mt.numberOfPlates}
              keyboardType="numeric"
              onChangeText={(t: string) => handleUpdateMealField(mt.id, 'numberOfPlates', t)}
              placeholder="0"
            />
            <Field
              style={{ flex: 1 }}
              label="Price per plate"
              prefix="₹"
              value={mt.platePrice}
              keyboardType="numeric"
              onChangeText={(t: string) => handleUpdateMealField(mt.id, 'platePrice', t)}
              placeholder="0"
            />
          </View>
        ) : mt.menuType !== 'saree' ? (
          <Field
            label="Session amount"
            prefix="₹"
            value={mt.manualAmount}
            keyboardType="numeric"
            onChangeText={(t: string) => handleUpdateMealField(mt.id, 'manualAmount', t)}
            placeholder="0"
          />
        ) : (
          <Text style={styles.helperText}>Set a price on each item below.</Text>
        )}

        {/* Dishes */}
        <View style={styles.dishHeader}>
          <Text style={styles.sectionTitle}>Dishes · {mt.selectedMenuItems.length}</Text>
          <View style={{ flexDirection: 'row', gap: 14 }}>
            <Pressable onPress={() => handleSelectCommonItems(mt.id)} hitSlop={8}>
              <Text style={styles.linkText}>+ Common</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setQuickAddTargetMealId(mt.id);
                setQuickAddDishForm({ name: '', nameTelugu: '', category: 'breakfast' });
                setQuickAddDishModalVisible(true);
              }}
              hitSlop={8}
            >
              <Text style={styles.linkText}>+ New dish</Text>
            </Pressable>
          </View>
        </View>

        {renderDishRows({ mealId: mt.id, stallId: null }, mt.selectedMenuItems, mt)}

        <PressableScale style={styles.addDishesBtn} onPress={() => openItemSelector(mt.id, null)}>
          <Plus size={18} color={Colors.primary} strokeWidth={2.5} />
          <Text style={styles.addDishesText}>{mt.selectedMenuItems.length ? 'Add more dishes' : 'Add dishes from menu'}</Text>
        </PressableScale>

        {suggestions.length > 0 && (
          <>
            <Text style={styles.quickLabel}>Quick add</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {suggestions.map((item) => (
                <Chip key={item.id} icon={Plus} label={item.name} onPress={() => toggleDishFor(mt.id, null, item.id)} />
              ))}
            </ScrollView>
          </>
        )}

        <View style={styles.sessionFooter}>
          <Text style={styles.sessionFooterLabel}>Session total</Text>
          <Text style={styles.sessionFooterValue}>{formatINR(sessionTotal(mt))}</Text>
        </View>
      </View>
    );
  };

  const renderMenuStep = () => (
    <>
      <Text style={styles.stepTitle}>Build the menu</Text>
      <Text style={styles.stepSubtitle}>Add a session for each meal — breakfast, lunch, dinner and so on.</Text>
      {mealTypes.map(renderSession)}
      <PressableScale style={styles.addSessionBtn} onPress={handleAddMealType}>
        <Plus size={18} color={Colors.primary} strokeWidth={2.5} />
        <Text style={styles.addDishesText}>Add another session</Text>
      </PressableScale>
    </>
  );

  /* ---------------- Step 3: Extras ---------------- */

  const renderExtrasStep = () => (
    <>
      <Text style={styles.stepTitle}>Extras & charges</Text>
      <Text style={styles.stepSubtitle}>Everything here is optional — skip if it doesn't apply.</Text>

      <View style={[styles.card, { marginBottom: 16 }]}>
        <Text style={[styles.sectionTitle, { marginBottom: 14 }]}>Additional charges</Text>
        <View style={styles.row2}>
          <Field style={{ flex: 1 }} label="Transport" icon={Truck} prefix="₹" value={transportCost} keyboardType="numeric" onChangeText={setTransportCost} placeholder="0" />
          <Field
            style={{ flex: 1 }}
            label="Water bottles"
            icon={Droplets}
            prefix="₹"
            value={totals.waterTotal > 0 ? String(totals.waterTotal) : waterBottlesCost}
            editable={totals.waterTotal === 0}
            keyboardType="numeric"
            onChangeText={setWaterBottlesCost}
            placeholder="0"
          />
        </View>
        {totals.waterTotal > 0 && <Text style={[styles.helperText, { marginTop: -6 }]}>Water is calculated from the bottles added in your sessions.</Text>}
        <View style={styles.row2}>
          <Field style={{ flex: 1 }} label="Other charges" icon={Receipt} prefix="₹" value={serviceCost} keyboardType="numeric" onChangeText={setServiceCost} placeholder="0" />
          <Field style={{ flex: 1 }} label="Discount" icon={Tag} prefix="₹" value={discount} keyboardType="numeric" onChangeText={setDiscount} placeholder="0" />
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.inlineRowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Stalls & counters</Text>
            <Text style={styles.helperText}>Live counters like chaat, dosa or welcome drinks.</Text>
          </View>
          <Store size={22} color={Colors.textTertiary} />
        </View>

        {showStalls &&
          stalls.map((stall, index) => (
            <View key={stall.id} style={styles.stallBox}>
              <View style={styles.sessionHeader}>
                <View style={styles.sessionIndex}>
                  <Text style={styles.sessionIndexText}>{index + 1}</Text>
                </View>
                <Text style={styles.sessionTitle} numberOfLines={1}>{stall.category || 'New stall'}</Text>
                <Pressable onPress={() => handleRemoveStall(stall.id)} hitSlop={10} style={styles.trashBtn} accessibilityLabel="Remove stall">
                  <Trash2 size={16} color={Colors.error} />
                </Pressable>
              </View>
              <Field label="Stall name" value={stall.category} onChangeText={(t: string) => handleUpdateStallField(stall.id, 'category', t)} placeholder="e.g. Chaat counter" />
              <Text style={styles.fieldLabel}>Pricing</Text>
              <Segmented
                value={stall.pricingMethod}
                onChange={(v: string) => handleUpdateStallField(stall.id, 'pricingMethod', v)}
                options={[
                  { value: 'manual', label: 'Fixed amount' },
                  { value: 'plate-based', label: 'Per plate' },
                ]}
              />
              {stall.pricingMethod === 'plate-based' ? (
                <View style={styles.row2}>
                  <Field style={{ flex: 1 }} label="Plates" value={stall.numberOfPlates} keyboardType="numeric" onChangeText={(t: string) => handleUpdateStallField(stall.id, 'numberOfPlates', t)} placeholder="0" />
                  <Field style={{ flex: 1 }} label="Price per plate" prefix="₹" value={stall.platePrice} keyboardType="numeric" onChangeText={(t: string) => handleUpdateStallField(stall.id, 'platePrice', t)} placeholder="0" />
                </View>
              ) : (
                <Field label="Stall amount" prefix="₹" value={stall.manualAmount} keyboardType="numeric" onChangeText={(t: string) => handleUpdateStallField(stall.id, 'manualAmount', t)} placeholder="0" />
              )}
              {renderDishRows({ mealId: null, stallId: stall.id }, stall.selectedMenuItems, stall)}
              <PressableScale style={styles.addDishesBtn} onPress={() => openItemSelector(null, stall.id)}>
                <Plus size={18} color={Colors.primary} strokeWidth={2.5} />
                <Text style={styles.addDishesText}>{stall.selectedMenuItems.length ? 'Add more items' : 'Add stall items'}</Text>
              </PressableScale>
            </View>
          ))}

        <Button title="Add a stall" icon={Plus} variant="ghost" onPress={handleAddStall} style={{ marginTop: 14, height: 46 }} />
      </View>
    </>
  );

  /* ---------------- Step 4: Review & payment ---------------- */

  const advanceNum = parseFloat(advancePaid) || 0;
  const advanceOptions = [
    { label: 'No advance', amount: 0 },
    { label: '25%', amount: Math.round(totals.total * 0.25) },
    { label: '50%', amount: Math.round(totals.total * 0.5) },
  ];

  const renderPaymentStep = () => (
    <>
      <Text style={styles.stepTitle}>Review & payment</Text>
      <Text style={styles.stepSubtitle}>Check the details, then record any advance received.</Text>

      {/* Summary */}
      <View style={[styles.card, { marginBottom: 16 }]}>
        <View style={styles.summaryTop}>
          <Avatar name={selectedCustomerObj?.name} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={styles.custName} numberOfLines={1}>{eventName || 'Event'}</Text>
            <Text style={styles.custMeta} numberOfLines={1}>{selectedCustomerObj?.name} · {selectedCustomerObj?.phone}</Text>
          </View>
          <Pressable onPress={() => goToStep(0)} hitSlop={10}>
            <Text style={styles.linkText}>Edit</Text>
          </Pressable>
        </View>
        {mealTypes.map((mt, i) => (
          <Pressable key={mt.id} onPress={() => goToStep(1)} style={styles.summaryRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryName}>{sessionLabel(mt, i)}</Text>
              <Text style={styles.summaryMeta} numberOfLines={1}>
                {[niceDate(mt.date), mt.time, mt.numberOfMembers ? `${mt.numberOfMembers} guests` : '', `${mt.selectedMenuItems.length} dishes`]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <Text style={styles.summaryAmount}>{formatINR(sessionTotal(mt))}</Text>
          </Pressable>
        ))}
      </View>

      {/* Bill */}
      <View style={[styles.card, { marginBottom: 16 }]}>
        <Text style={[styles.sectionTitle, { marginBottom: 10 }]}>Bill details</Text>
        <BillRow label={`Sessions (${mealTypes.length})`} value={formatINR(totals.mealTypesTotal)} />
        {showStalls && totals.stallsTotal > 0 && <BillRow label={`Stalls (${stalls.length})`} value={formatINR(totals.stallsTotal)} />}
        {waterCharge > 0 && <BillRow label="Water bottles" value={formatINR(waterCharge)} />}
        {(parseFloat(transportCost) || 0) > 0 && <BillRow label="Transport" value={formatINR(transportCost)} />}
        {(parseFloat(serviceCost) || 0) > 0 && <BillRow label="Other charges" value={formatINR(serviceCost)} />}
        {(parseFloat(discount) || 0) > 0 && <BillRow label="Discount" value={`− ${formatINR(discount)}`} positive />}
        <View style={styles.billDivider} />
        <View style={styles.inlineRowBetween}>
          <Text style={styles.grandLabel}>Grand total</Text>
          <Text style={styles.grandValue}>{formatINR(totals.total)}</Text>
        </View>
      </View>

      {/* Payment */}
      <View style={styles.card}>
        <Text style={[styles.sectionTitle, { marginBottom: 14 }]}>Advance received</Text>
        <Field
          prefix="₹"
          value={advancePaid}
          keyboardType="numeric"
          onChangeText={(val: string) => {
            const n = parseFloat(val) || 0;
            setAdvance(val, n === totals.total && totals.total > 0);
          }}
          placeholder="0"
          inputStyle={{ fontSize: 20, fontWeight: '800' }}
        />
        <View style={[styles.chipWrap, { marginTop: -4 }]}>
          {advanceOptions.map((o) => (
            <Chip key={o.label} label={o.label} active={!isFullyPaid && advanceNum === o.amount && (o.amount > 0 || advancePaid !== '')} onPress={() => setAdvance(o.amount)} />
          ))}
          <Chip icon={Check} label="Fully paid" active={isFullyPaid} onPress={() => setAdvance(totals.total, true)} />
        </View>

        <View style={styles.balanceBox}>
          <Text style={styles.balanceLabel}>Balance due</Text>
          <Text style={[styles.balanceValue, totals.balance === 0 && { color: Colors.success }]}>
            {totals.balance === 0 && totals.total > 0 ? 'Paid in full' : formatINR(totals.balance)}
          </Text>
        </View>

        <Text style={styles.fieldLabel}>Payment method</Text>
        <View style={styles.chipWrap}>
          {PAYMENT_METHODS.map((m) => (
            <Chip key={m.value} label={m.label} active={paymentMethod === m.value} onPress={() => setPaymentMethod(m.value as any)} />
          ))}
        </View>

        <Field
          style={{ marginTop: 16 }}
          label="Internal note"
          icon={StickyNote}
          value={paymentNotes}
          onChangeText={setPaymentNotes}
          placeholder="Setup details, preferences… (not shown to customer)"
          multiline
          inputStyle={{ minHeight: 64, textAlignVertical: 'top', paddingTop: 12 }}
        />
      </View>
    </>
  );

  /* ---------------- Render ---------------- */

  const isLastStep = step === STEPS.length - 1;

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={isEditing ? `Edit order #${orderToEdit.id?.slice(-6)?.toUpperCase()}` : 'New order'}
        subtitle={`Step ${step + 1} of ${STEPS.length} · ${STEPS[step]}`}
        onBack={goBack}
        right={
          step > 0 ? (
            <Pressable onPress={exitScreen} hitSlop={10}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          ) : undefined
        }
      >
        <StepIndicator current={step} onPress={goToStep} />
      </ScreenHeader>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          {draftBanner && !isEditing && (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: Colors.primaryLight, borderColor: Colors.primarySoft, borderWidth: 1, borderRadius: Radii.md, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 12 }}>
              <Text style={{ fontSize: 12.5, fontWeight: '600', color: Colors.primary }}>Resumed saved draft</Text>
              <Pressable onPress={discardDraft} hitSlop={8}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: Colors.error }}>Discard</Text>
              </Pressable>
            </View>
          )}
          <Animated.View style={{ opacity: stepOpacity, transform: [{ translateX: stepSlide }] }}>
            {step === 0 && renderCustomerStep()}
            {step === 1 && renderMenuStep()}
            {step === 2 && renderExtrasStep()}
            {step === 3 && renderPaymentStep()}
          </Animated.View>
        </ScrollView>

        {/* Sticky checkout bar */}
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.barLabel}>{isLastStep ? 'Balance due' : 'Order total'}</Text>
            <Text style={styles.barValue}>{formatINR(isLastStep ? totals.balance : totals.total)}</Text>
            <Text style={styles.barMeta} numberOfLines={1}>
              {isLastStep
                ? `of ${formatINR(totals.total)} total`
                : `${mealTypes.length} ${mealTypes.length === 1 ? 'session' : 'sessions'} · ${totalDishes} dishes`}
            </Text>
          </View>
          <Button
            title={isLastStep ? (isEditing ? 'Save changes' : 'Place order') : 'Continue'}
            icon={isLastStep ? Check : ArrowRight}
            onPress={goNext}
            loading={isSubmitting}
            style={{ minWidth: 170 }}
          />
        </View>
      </KeyboardAvoidingView>

      {/* ---------- Dish picker (full screen) ---------- */}
      <Modal visible={itemModalVisible} animationType="slide" onRequestClose={() => setItemModalVisible(false)} statusBarTranslucent>
        <View style={[styles.container, { paddingTop: insets.top }]}>
          <View style={styles.pickerHeader}>
            <Pressable onPress={() => setItemModalVisible(false)} style={styles.pickerClose} hitSlop={8} accessibilityLabel="Close">
              <X size={20} color={Colors.text} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={styles.pickerTitle}>Add dishes</Text>
              <Text style={styles.custMeta} numberOfLines={1}>
                {activeMealIdForItemSelection
                  ? `to ${sessionLabel(pickerTarget as FormMealType, mealTypes.findIndex((m) => m.id === activeMealIdForItemSelection))}`
                  : `to ${(pickerTarget as FormStall)?.category || 'stall'}`}
              </Text>
            </View>
          </View>
          <View style={{ paddingHorizontal: Spacing.screen }}>
            <SearchBar value={itemSearch} onChangeText={setItemSearch} placeholder="Search dishes in English or Telugu" />
          </View>
          <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
              {currentPickerCategories.map((cat) => (
                <Chip key={cat.id} label={cat.label} active={selectedCategory === cat.id} onPress={() => setSelectedCategory(cat.id)} />
              ))}
            </ScrollView>
          </View>

          {loadingMenu ? (
            <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 40 }} />
          ) : (
            <FlatList
              data={filteredMenuItemsList}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingHorizontal: Spacing.screen, paddingBottom: 24 }}
              ItemSeparatorComponent={() => <View style={styles.pickerSeparator} />}
              renderItem={({ item }) => {
                const selected = pickerTarget?.selectedMenuItems.includes(item.id);
                const qty = (pickerTarget?.itemQuantities as any)?.[item.id] ?? '1';
                return (
                  <View style={styles.pickerRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickerName}>{item.name}</Text>
                      {!!item.nameTelugu && <Text style={styles.dishTelugu}>{item.nameTelugu}</Text>}
                      {!!item.price && <Text style={styles.pickerPrice}>{formatINR(item.price)}</Text>}
                    </View>
                    {selected ? (
                      <QtyStepper
                        value={qty}
                        onChange={(q) => setDishQty(activeMealIdForItemSelection, activeStallIdForItemSelection, item.id, q)}
                      />
                    ) : (
                      <PressableScale style={styles.addBtn} onPress={() => handleToggleItem(item.id)} scaleTo={0.92}>
                        <Text style={styles.addBtnText}>ADD</Text>
                        <Plus size={12} color={Colors.success} strokeWidth={3} style={styles.addBtnPlus} />
                      </PressableScale>
                    )}
                  </View>
                );
              }}
              ListEmptyComponent={
                <View>
                  <EmptyState
                    icon={Search}
                    title={itemSearch.trim() ? `No dish named "${itemSearch.trim()}"` : 'No dishes in this category'}
                    message={itemSearch.trim() ? 'You can add it to your menu right now.' : undefined}
                    actionLabel={itemSearch.trim() ? `Create "${itemSearch.trim()}"` : undefined}
                    onAction={() => {
                      setQuickAddTargetMealId(activeMealIdForItemSelection);
                      setQuickAddDishForm({
                        name: itemSearch.trim(),
                        nameTelugu: '',
                        category: selectedCategory !== 'all' ? selectedCategory : 'breakfast',
                      });
                      setQuickAddDishModalVisible(true);
                    }}
                  />
                </View>
              }
            />
          )}

          <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
            <Button
              title={`Done · ${pickerTarget?.selectedMenuItems.length || 0} selected`}
              onPress={() => setItemModalVisible(false)}
              style={{ flex: 1 }}
            />
          </View>
        </View>

        {/* New dish sheet must live inside the picker modal so it can stack on top of it */}
        {renderNewDishSheet()}
      </Modal>

      {/* ---------- New customer sheet ---------- */}
      <Sheet visible={newCustomerModalVisible} onClose={() => setNewCustomerModalVisible(false)} title="New customer">
        <Field label="Full name" icon={Users} value={newCustomerForm.name} onChangeText={(t: string) => setNewCustomerForm({ ...newCustomerForm, name: t })} placeholder="Customer name" autoFocus />
        <Field label="Phone" icon={Phone} value={newCustomerForm.phone} keyboardType="phone-pad" onChangeText={(t: string) => setNewCustomerForm({ ...newCustomerForm, phone: t })} placeholder="10-digit mobile number" />
        <Field
          label="Address"
          icon={MapPin}
          value={newCustomerForm.address}
          multiline
          onChangeText={(t: string) => setNewCustomerForm({ ...newCustomerForm, address: t })}
          placeholder="Full address"
          inputStyle={{ minHeight: 56, textAlignVertical: 'top', paddingTop: 12 }}
        />
        <Button title="Save & select" icon={Check} onPress={handleSaveCustomer} loading={isSavingCustomer} style={{ marginTop: 4 }} />
      </Sheet>

      {/* New dish sheet when opened from a session card (picker closed) */}
      {!itemModalVisible && renderNewDishSheet()}
    </View>
  );

  function renderNewDishSheet() {
    return (
      <Sheet visible={quickAddDishModalVisible} onClose={() => setQuickAddDishModalVisible(false)} title="Add a new dish">
        <Field label="Dish name" value={quickAddDishForm.name} onChangeText={(t: string) => setQuickAddDishForm({ ...quickAddDishForm, name: t })} placeholder="e.g. Ghee karam dosa" />
        <Field label="Telugu name (optional)" value={quickAddDishForm.nameTelugu} onChangeText={(t: string) => setQuickAddDishForm({ ...quickAddDishForm, nameTelugu: t })} placeholder="e.g. నేతి కారం దోశ" />
        <Text style={styles.fieldLabel}>Category</Text>
        <View style={[styles.chipWrap, { marginBottom: 16 }]}>
          {FOOD_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
            <Chip key={cat.id} label={cat.label} active={quickAddDishForm.category === cat.id} onPress={() => setQuickAddDishForm({ ...quickAddDishForm, category: cat.id })} />
          ))}
        </View>
        <Button title="Save & add" icon={Check} onPress={handleQuickAddDish} loading={isCreatingMenuItem} />
      </Sheet>
    );
  }
};

/* ================================================================== */
/* Small building blocks                                              */
/* ================================================================== */

const STEPS = ['Customer', 'Menu', 'Extras', 'Payment'];

const SESSION_EMOJI: Record<string, string> = {
  breakfast: '🥞',
  lunch: '🍛',
  'hi-tea': '☕',
  snacks: '🍿',
  tiffin: '🥘',
  dinner: '🍽️',
  saree: '🎁',
  session: '📋',
};

const StepIndicator = ({ current, onPress }: { current: number; onPress: (i: number) => void }) => (
  <View style={styles.stepper}>
    {STEPS.map((label, i) => {
      const done = i < current;
      const active = i === current;
      return (
        <Pressable key={label} onPress={() => onPress(i)} style={styles.stepItem} hitSlop={6}>
          <View style={[styles.stepBar, (done || active) && styles.stepBarActive]} />
          <View style={styles.stepLabelRow}>
            {done && <Check size={11} color={Colors.success} strokeWidth={3} />}
            <Text style={[styles.stepLabel, active && styles.stepLabelActive, done && styles.stepLabelDone]}>{label}</Text>
          </View>
        </Pressable>
      );
    })}
  </View>
);

const Field = ({ label, icon: Icon, prefix, style, inputStyle, ...props }: any) => {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ marginBottom: 14 }, style]}>
      {!!label && <Text style={styles.fieldLabel}>{label}</Text>}
      <View style={[styles.fieldBox, focused && styles.fieldBoxFocused, props.editable === false && { opacity: 0.6 }]}>
        {Icon && <Icon size={16} color={focused ? Colors.primary : Colors.textTertiary} />}
        {!!prefix && <Text style={styles.fieldPrefix}>{prefix}</Text>}
        <TextInput
          style={[styles.fieldInput, inputStyle]}
          placeholderTextColor={Colors.textTertiary}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...props}
        />
      </View>
    </View>
  );
};

const PickerButton = ({ label, icon: Icon, value, placeholder, onPress, style }: any) => (
  <View style={[{ marginBottom: 14 }, style]}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <Pressable onPress={onPress} style={({ pressed }) => [styles.fieldBox, pressed && { opacity: 0.7 }]}>
      <Icon size={16} color={value ? Colors.primary : Colors.textTertiary} />
      <Text style={[styles.fieldInput, !value && { color: Colors.textTertiary }]} numberOfLines={1}>
        {value || placeholder}
      </Text>
    </Pressable>
  </View>
);

const Segmented = ({ options, value, onChange }: any) => (
  <View style={styles.segmented}>
    {options.map((o: any) => {
      const active = value === o.value;
      return (
        <Pressable key={o.value} onPress={() => onChange(o.value)} style={[styles.segment, active && styles.segmentActive]}>
          <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{o.label}</Text>
        </Pressable>
      );
    })}
  </View>
);

const QtyStepper = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => {
  const n = parseFloat(value) || 0;
  return (
    <View style={styles.qty}>
      <Pressable onPress={() => onChange(String(Math.max(0, n - 1)))} hitSlop={6} style={styles.qtyBtn} accessibilityLabel="Decrease quantity">
        <Minus size={14} color={Colors.white} strokeWidth={3} />
      </Pressable>
      <TextInput
        style={styles.qtyInput}
        value={value}
        onChangeText={onChange}
        keyboardType="numeric"
        selectTextOnFocus
        maxLength={5}
      />
      <Pressable onPress={() => onChange(String(n + 1))} hitSlop={6} style={styles.qtyBtn} accessibilityLabel="Increase quantity">
        <Plus size={14} color={Colors.white} strokeWidth={3} />
      </Pressable>
    </View>
  );
};

const BillRow = ({ label, value, positive }: { label: string; value: string; positive?: boolean }) => (
  <View style={styles.billRow}>
    <Text style={styles.billLabel}>{label}</Text>
    <Text style={[styles.billValue, positive && { color: Colors.success }]}>{value}</Text>
  </View>
);

const Sheet = ({ visible, onClose, title, children }: any) => (
  <AppSheet
    visible={visible}
    onClose={onClose}
    title={title}
    showClose
    maxBodyHeight={520}
    avoidKeyboard
  >
    <View style={{ paddingTop: 10 }}>{children}</View>
  </AppSheet>
);

/* ================================================================== */
/* Styles                                                             */
/* ================================================================== */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scrollContent: { padding: Spacing.screen, paddingBottom: 32 },
  cancelText: { fontSize: 14, fontWeight: '700', color: Colors.textSecondary },

  // Step indicator
  stepper: { flexDirection: 'row', gap: 6, marginTop: 14 },
  stepItem: { flex: 1, gap: 6 },
  stepBar: { height: 4, borderRadius: 2, backgroundColor: Colors.surfaceSubtle },
  stepBarActive: { backgroundColor: Colors.primary },
  stepLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  stepLabel: { fontSize: 11.5, fontWeight: '600', color: Colors.textTertiary },
  stepLabelActive: { color: Colors.primary, fontWeight: '800' },
  stepLabelDone: { color: Colors.text },

  stepTitle: { fontSize: 22, fontWeight: '800', color: Colors.text, letterSpacing: -0.5 },
  stepSubtitle: { fontSize: 14, color: Colors.textSecondary, marginTop: 4, marginBottom: 18, lineHeight: 20 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: Colors.text, letterSpacing: -0.2 },
  helperText: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 4, marginBottom: 10, lineHeight: 18 },
  linkText: { fontSize: 13.5, fontWeight: '800', color: Colors.primary },

  card: { backgroundColor: Colors.surface, borderRadius: Radii.xl, padding: 16, ...Shadows.small },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  inlineRowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  row2: { flexDirection: 'row', gap: 12 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },

  // Customer step
  selectedCustomer: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1.5, borderColor: Colors.primarySoft },
  custName: { fontSize: 16.5, fontWeight: '800', color: Colors.text, letterSpacing: -0.2 },
  custMeta: { flexShrink: 1, fontSize: 12.5, color: Colors.textSecondary },
  addCustomerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginVertical: 12,
    borderRadius: Radii.lg,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.primarySoft,
    borderStyle: 'dashed',
  },
  addCustomerIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  addCustomerText: { flex: 1, fontSize: 14.5, fontWeight: '700', color: Colors.primary },
  custRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  custRowName: { fontSize: 15, fontWeight: '700', color: Colors.text },

  // Fields
  fieldLabel: { fontSize: 13, fontWeight: '700', color: Colors.text, marginBottom: 8 },
  fieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: Radii.md,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1.5,
    borderColor: Colors.surfaceSubtle,
  },
  fieldBoxFocused: { backgroundColor: Colors.white, borderColor: Colors.primary },
  fieldPrefix: { fontSize: 15, fontWeight: '700', color: Colors.textSecondary },
  fieldInput: { flex: 1, fontSize: 15, color: Colors.text, paddingVertical: 12 },

  segmented: { flexDirection: 'row', backgroundColor: Colors.surfaceSubtle, borderRadius: Radii.md, padding: 4, marginBottom: 14 },
  segment: { flex: 1, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: Colors.white, ...Shadows.small },
  segmentText: { fontSize: 13.5, fontWeight: '600', color: Colors.textSecondary },
  segmentTextActive: { color: Colors.primary, fontWeight: '800' },

  // Sessions
  sessionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  sessionIndex: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  sessionIndexText: { color: Colors.white, fontWeight: '800', fontSize: 13 },
  sessionTitle: { flex: 1, fontSize: 18, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  trashBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: Colors.errorLight, alignItems: 'center', justifyContent: 'center' },
  dishHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, marginBottom: 6 },
  dishRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  dishName: { fontSize: 14.5, fontWeight: '700', color: Colors.text },
  dishTelugu: { fontSize: 12, color: Colors.textTertiary, marginTop: 1 },
  noteInput: { fontSize: 12.5, color: Colors.textSecondary, paddingVertical: 4, paddingHorizontal: 0, marginTop: 2 },
  sareePriceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: Colors.surfaceSubtle,
    alignSelf: 'flex-start',
    minWidth: 140,
  },
  sareePriceInput: { flex: 1, fontSize: 13.5, color: Colors.text, paddingVertical: 6 },
  addDishesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    marginTop: 12,
    borderRadius: Radii.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.primarySoft,
    backgroundColor: Colors.primaryLight,
  },
  addDishesText: { fontSize: 14.5, fontWeight: '800', color: Colors.primary },
  addSessionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 54,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.primary,
    backgroundColor: Colors.surface,
  },
  quickLabel: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary, marginTop: 14, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.6 },
  sessionFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  sessionFooterLabel: { fontSize: 13.5, fontWeight: '600', color: Colors.textSecondary },
  sessionFooterValue: { fontSize: 17, fontWeight: '800', color: Colors.text },
  stallBox: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: Colors.borderLight },

  // Qty stepper (Swiggy style)
  qty: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.success, borderRadius: 10, height: 36, ...Shadows.small },
  qtyBtn: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
  qtyInput: { minWidth: 30, textAlign: 'center', color: Colors.white, fontWeight: '800', fontSize: 14.5, paddingVertical: 0 },

  // Summary & bill
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12 },
  summaryName: { fontSize: 14.5, fontWeight: '700', color: Colors.text },
  summaryMeta: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  summaryAmount: { fontSize: 14.5, fontWeight: '800', color: Colors.text },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  billLabel: { fontSize: 14, color: Colors.textSecondary },
  billValue: { fontSize: 14, fontWeight: '600', color: Colors.text },
  billDivider: { height: 1, backgroundColor: Colors.border, marginVertical: 10, borderStyle: 'dashed' },
  grandLabel: { fontSize: 16, fontWeight: '800', color: Colors.text },
  grandValue: { fontSize: 20, fontWeight: '800', color: Colors.text, letterSpacing: -0.4 },
  balanceBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.warningLight,
    borderRadius: Radii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
  },
  balanceLabel: { fontSize: 14, fontWeight: '700', color: Colors.text },
  balanceValue: { fontSize: 17, fontWeight: '800', color: Colors.warning },

  // Bottom bar
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: Spacing.screen,
    paddingTop: 12,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    ...Shadows.large,
  },
  barLabel: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  barValue: { fontSize: 21, fontWeight: '800', color: Colors.text, letterSpacing: -0.5 },
  barMeta: { fontSize: 11.5, color: Colors.textTertiary },

  // Dish picker
  pickerHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Spacing.screen, paddingVertical: 12 },
  pickerClose: { width: 38, height: 38, borderRadius: 19, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border },
  pickerTitle: { fontSize: 20, fontWeight: '800', color: Colors.text, letterSpacing: -0.4 },
  categoryRow: { gap: 8, paddingHorizontal: Spacing.screen, paddingVertical: 12 },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  pickerSeparator: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.border },
  pickerName: { fontSize: 15.5, fontWeight: '700', color: Colors.text },
  pickerPrice: { fontSize: 13.5, fontWeight: '700', color: Colors.text, marginTop: 4 },
  addBtn: {
    width: 92,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.small,
  },
  addBtnText: { fontSize: 14.5, fontWeight: '800', color: Colors.success, letterSpacing: 0.5 },
  addBtnPlus: { position: 'absolute', top: 3, right: 5 },

  // Bottom sheet
  backdrop: { flex: 1, backgroundColor: Colors.overlay },
  sheet: { backgroundColor: Colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10 },
  sheetHandle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: Colors.border, marginBottom: 14 },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: Colors.text, letterSpacing: -0.4 },
});

export default NewOrderScreen;
