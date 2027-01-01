import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Linking,
  Share,
  Image,
  Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Sparkles,
  Send,
  ArrowRight,
  MessageCircle,
  Trash2,
  Share2,
  Phone,
  Camera,
  Image as ImageIcon,
  X,
  CheckCircle2,
  Receipt,
  ClipboardList,
  UtensilsCrossed,
} from 'lucide-react-native';
import { Colors, Fonts, Radii, Spacing, TabularNums } from '../theme/colors';
import { ScreenHeader, formatINR, formatINRCompact, formatShortDate } from '../components/ui';
import { useGetOrdersQuery } from '../services/orderApi';
import { useGetCustomersQuery } from '../services/customerApi';
import { useCreateMenuItemMutation, useGetMenuQuery } from '../services/menuApi';
import {
  useCreateExpenseMutation,
  useGetBillsQuery,
  useGetExpensesQuery,
  useGetMaterialsQuery,
  useGetWorkforceQuery,
} from '../services/adminApi';
import { useGetAlertsQuery } from '../services/teamApi';
import { useAuth } from '../services/AuthContext';
import { hasPermission, Permissions } from '../utils/rbac';
import { useToast } from '../components/Toast';
import {
  ScanMode,
  ScannedExpenseDraft,
  ScannedMenuDish,
  ScannedOrderDraft,
  useAskAgentMutation,
  useScanImageMutation,
} from '../services/agentApi';

type AttachedImage = {
  uri: string;
  base64: string;
  mimeType: string;
};

const SCAN_MODES: { key: ScanMode; label: string }[] = [
  { key: 'auto', label: 'Auto detect' },
  { key: 'hall_expense', label: 'Receipt → Expense' },
  { key: 'order', label: 'Order note' },
  { key: 'menu', label: 'Menu card' },
];

type MsgAction = {
  label: string;
  onPress: () => void;
  whatsapp?: boolean;
  phone?: boolean;
};

type ChatMessage = {
  id: string;
  role: 'agent' | 'user';
  text: string;
  live?: boolean;
  action?: MsgAction;
  imageUri?: string;
  expenseDraft?: ScannedExpenseDraft;
  orderDraft?: ScannedOrderDraft;
  menuDraft?: ScannedMenuDish[];
  /** Serializable hint so persisted messages keep quick navigation after restart. */
  suggestedScreen?: string;
};

const STORAGE_PREFIX = 'skc_assistant_history_v1';
const MAX_SAVED_MESSAGES = 30;

const isExcluded = (o: any) => {
  const s = String(o?.status || '').toLowerCase();
  return s === 'cancelled' || s === 'quotation';
};

const isQuotation = (o: any) => String(o?.status || '').toLowerCase() === 'quotation';

const parseLocalDate = (raw: unknown): Date | null => {
  if (!raw) return null;
  const s = String(raw).trim();
  const literal = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?$)/);
  const d = literal ? new Date(Number(literal[1]), Number(literal[2]) - 1, Number(literal[3])) : new Date(s);
  return isNaN(d.getTime()) ? null : d;
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const cleanPhone = (phone?: string | null) => String(phone || '').replace(/\D/g, '').slice(-10);

const buildWelcome = (username?: string): ChatMessage => ({
  id: 'welcome',
  role: 'agent',
  text: `Namaste${username ? `, ${username}` : ''}! I am your SKC Business Assistant for Srivatsasa & Koundinya Caterers.\n\nTry asking about:\n• Today's summary, monthly revenue & profit\n• Overdue bills & WhatsApp reminders\n• This week's events & tomorrow's prep\n• Open quotations & booking confirmations\n• Low stock, workforce dues, or menu lookup`,
});

const AssistantScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<any>(null);
  const { user } = useAuth();
  const { showToast } = useToast();

  const canMoney = hasPermission(user?.role, Permissions.VIEW_DASHBOARD_STATS);
  const canBills = hasPermission(user?.role, Permissions.VIEW_BILLS_TAB);
  const canAlerts = hasPermission(user?.role, Permissions.VIEW_ALERTS);
  const canAnalytics = hasPermission(user?.role, Permissions.VIEW_ANALYTICS);
  const canKitchenPrep = hasPermission(user?.role, Permissions.VIEW_KITCHEN_PREP);
  const canCalendar = hasPermission(user?.role, Permissions.VIEW_EVENT_CALENDAR);
  const canCustomers = hasPermission(user?.role, Permissions.VIEW_CUSTOMERS);
  const canOrders = hasPermission(user?.role, Permissions.VIEW_ORDERS_TAB);
  const canExpenses = hasPermission(user?.role, Permissions.MANAGE_EXPENSES);
  const canInventory = hasPermission(user?.role, Permissions.MANAGE_INVENTORY);
  const canWorkforce = hasPermission(user?.role, Permissions.MANAGE_WORKFORCE);
  const canWorkforcePay = hasPermission(user?.role, Permissions.MANAGE_WORKFORCE_PAYMENTS);
  const canMenu = hasPermission(user?.role, Permissions.MANAGE_MENU_STOCK);
  const canQuotes = hasPermission(user?.role, Permissions.MANAGE_QUOTATIONS);
  const canLogHallExpense = hasPermission(user?.role, Permissions.LOG_HALL_EXPENSE);
  const canCreateOrder = hasPermission(user?.role, Permissions.CREATE_ORDER);

  const { data: orders = [] } = useGetOrdersQuery(undefined, { skip: !canOrders && !canMoney });
  const { data: customers = [] } = useGetCustomersQuery(undefined, { skip: !canCustomers });
  const { data: menuItems = [] } = useGetMenuQuery(undefined, { skip: !canMenu && !canOrders });
  const { data: bills = [] } = useGetBillsQuery(undefined, { skip: !canBills });
  const { data: expenses = [] } = useGetExpensesQuery(undefined, { skip: !canExpenses });
  const { data: materials = [] } = useGetMaterialsQuery(undefined, { skip: !canInventory });
  const { data: workforce = [] } = useGetWorkforceQuery(undefined, { skip: !canWorkforce });
  const { data: alertsData } = useGetAlertsQuery(undefined, { skip: !canAlerts });
  const [askAgent, { isLoading: asking }] = useAskAgentMutation();
  const [scanImage, { isLoading: scanning }] = useScanImageMutation();
  const [createExpense] = useCreateExpenseMutation();
  const [createMenuItem] = useCreateMenuItemMutation();

  const busy = asking || scanning;
  const historyKey = user?.id ? `${STORAGE_PREFIX}:${user.id}` : STORAGE_PREFIX;
  const [input, setInput] = useState('');
  const [attachedImage, setAttachedImage] = useState<AttachedImage | null>(null);
  const [scanMode, setScanMode] = useState<ScanMode>('auto');
  const [savedDrafts, setSavedDrafts] = useState<Record<string, boolean>>({});
  const [savingDraftId, setSavingDraftId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [buildWelcome(user?.username)]);

  // Load saved conversation per user
  useEffect(() => {
    let active = true;
    setHydrated(false);
    AsyncStorage.getItem(historyKey)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(
            parsed
              .filter((m: any) => m && typeof m.text === 'string' && (m.role === 'agent' || m.role === 'user'))
              .map((m: any) => ({
                id: String(m.id || `m_${Math.random()}`),
                role: m.role,
                text: m.text,
                live: !!m.live,
                suggestedScreen: m.suggestedScreen,
              }))
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHydrated(true);
      });
    return () => {
      active = false;
    };
  }, [historyKey]);

  // Persist conversation (without function closures)
  useEffect(() => {
    if (!hydrated) return;
    const serializable = messages.slice(-MAX_SAVED_MESSAGES).map(({ id, role, text, live, suggestedScreen }) => ({
      id,
      role,
      text,
      live,
      suggestedScreen,
    }));
    AsyncStorage.setItem(historyKey, JSON.stringify(serializable)).catch(() => {});
  }, [messages, historyKey, hydrated]);

  const prompts = useMemo(
    () =>
      [
        canMoney && "Today's summary",
        canExpenses && 'Monthly profit',
        canBills && 'Overdue bills',
        "This week's events",
        "Tomorrow's prep",
        canQuotes && 'Open quotations',
        canInventory && 'Low stock',
        canWorkforce && 'Workforce summary',
        canMoney && 'Draft booking confirmation',
        canBills && 'Draft payment reminder',
        'Top clients',
        'Quote for 250 guests',
        'Hidden dishes',
        'Festival greeting',
      ].filter(Boolean) as string[],
    [canMoney, canExpenses, canBills, canQuotes, canInventory, canWorkforce]
  );

  const screenAction = (screen?: string): MsgAction | undefined => {
    switch (screen) {
      case 'Bills': return canBills ? { label: 'Open Bills', onPress: () => navigation.navigate('Bills') } : undefined;
      case 'KitchenPrep': return canKitchenPrep ? { label: 'Open Kitchen Prep', onPress: () => navigation.navigate('KitchenPrep') } : undefined;
      case 'EventCalendar': return canCalendar ? { label: 'Open Calendar', onPress: () => navigation.navigate('EventCalendar') } : undefined;
      case 'Analytics': return canAnalytics ? { label: 'Open Analytics', onPress: () => navigation.navigate('Analytics') } : undefined;
      case 'OrderFinancials': return canAnalytics ? { label: 'Profit by Event', onPress: () => navigation.navigate('OrderFinancials') } : undefined;
      case 'Expenses': return canExpenses ? { label: 'Open Expenses', onPress: () => navigation.navigate('Expenses') } : undefined;
      case 'Materials': return canInventory ? { label: 'Open Inventory', onPress: () => navigation.navigate('Materials') } : undefined;
      case 'Workforce': return canWorkforce ? { label: 'Open Workforce', onPress: () => navigation.navigate('Workforce') } : undefined;
      case 'Stock': return canMenu ? { label: 'Open Menu & Stock', onPress: () => navigation.navigate('Stock') } : undefined;
      case 'Quotations': return canQuotes ? { label: 'Open Quotations', onPress: () => navigation.navigate('Quotations') } : undefined;
      case 'Customers': return canCustomers ? { label: 'Open Customers', onPress: () => navigation.navigate('Customers') } : undefined;
      case 'IngredientCalc': return canOrders ? { label: 'Open Cost Calculator', onPress: () => navigation.navigate('IngredientCalc') } : undefined;
      case 'Alerts': return canAlerts ? { label: 'Open Alerts', onPress: () => navigation.navigate('Alerts') } : undefined;
      case 'PosterStudio': return canOrders ? { label: 'Open Poster Studio', onPress: () => navigation.navigate('PosterStudio') } : undefined;
      case 'Orders': return canOrders ? { label: 'View Orders', onPress: () => navigation.navigate('Orders', { screen: 'OrdersHome' }) } : undefined;
      default: return undefined;
    }
  };

  const openWhatsApp = (phone: string, text: string) => {
    const digits = cleanPhone(phone);
    if (!digits) {
      showToast('No phone number found', 'error');
      return;
    }
    Linking.openURL(`https://wa.me/91${digits}?text=${encodeURIComponent(text)}`).catch(() =>
      showToast('Could not open WhatsApp', 'error')
    );
  };

  const shareReply = async (text: string) => {
    try {
      await Share.share({ message: text });
    } catch {
      showToast('Could not share message', 'error');
    }
  };

  const answerQuery = (raw: string): Omit<ChatMessage, 'id' | 'role'> => {
    const q = raw.toLowerCase();
    const activeOrders = orders.filter((o: any) => !isExcluded(o));
    const quoteOrders = orders.filter((o: any) => isQuotation(o));
    const today = startOfDay(new Date());

    // 1. Overdue / Pending Bills & Payment reminder
    if (q.includes('overdue') || q.includes('unpaid') || q.includes('due') || q.includes('reminder')) {
      if (!canBills) return { text: 'Billing details are restricted to super admin accounts.' };
      const dueList = (Array.isArray(bills) ? bills : [])
        .filter((b: any) => String(b?.order?.status || '').toLowerCase() !== 'cancelled')
        .map((b: any) => {
          const total = Number(b.totalAmount ?? b.order?.totalAmount ?? 0);
          const paid = Number(b.paidAmount ?? 0);
          const due = b.remainingAmount != null ? Math.max(0, Number(b.remainingAmount)) : Math.max(0, total - paid);
          return { b, due, name: b.order?.customer?.name || 'Walk-in', phone: b.order?.customer?.phone };
        })
        .filter((x) => x.due > 0)
        .sort((a, b) => b.due - a.due);

      if (dueList.length === 0) return { text: 'Great news — there are no unpaid or overdue bills right now!' };

      if (q.includes('reminder')) {
        const top = dueList[0];
        const msg = `Namaskaram ${top.name},\n\nThis is a polite reminder from Srivatsasa & Koundinya Caterers regarding your pending balance of ${formatINR(top.due)}. Kindly confirm once the payment is arranged.\n\nWarm regards,\nSrivatsasa & Koundinya Caterers\n9866525102`;
        return {
          text: `Ready payment reminder for ${top.name} (${formatINR(top.due)} due):\n\n"${msg}"`,
          action: cleanPhone(top.phone)
            ? { label: 'Send on WhatsApp', whatsapp: true, onPress: () => openWhatsApp(top.phone, msg) }
            : screenAction('Bills'),
        };
      }

      const totalDue = dueList.reduce((s, x) => s + x.due, 0);
      const lines = dueList.slice(0, 6).map((x, i) => `${i + 1}. ${x.name} — ${formatINR(x.due)}`).join('\n');
      return {
        text: `You have ${dueList.length} pending bills totalling ${formatINR(totalDue)}.\n\nTop balances:\n${lines}`,
        suggestedScreen: 'Bills',
        action: screenAction('Bills'),
      };
    }

    // 2. Draft Booking Confirmation (WhatsApp)
    if (q.includes('booking confirm') || q.includes('confirmation')) {
      const nextOrder = activeOrders
        .map((o: any) => ({ o, d: parseLocalDate(o.eventDate) }))
        .filter((x) => x.d && startOfDay(x.d) >= today)
        .sort((a, b) => a.d!.getTime() - b.d!.getTime())[0];
      const target = nextOrder?.o || activeOrders[0];
      if (!target) return { text: 'No active orders found to draft a confirmation for.' };
      const custName = target.customer?.name || 'Valued Guest';
      const phone = target.customer?.phone || '';
      const dateText = nextOrder?.d ? formatShortDate(nextOrder.d) : 'TBD';
      const guests = Number(target.numberOfMembers || 0);
      const total = Number(target.totalAmount || 0);
      const adv = Number(target.advancePaid || 0);
      const bal = target.remainingAmount != null ? Math.max(0, Number(target.remainingAmount)) : Math.max(0, total - adv);
      const moneyLines = canMoney && total > 0 ? `\n• Total: ${formatINR(total)}\n• Advance: ${formatINR(adv)}\n• Balance: ${formatINR(bal)}` : '';
      const msg = `Namaskaram ${custName},\n\nYour catering booking with Srivatsasa & Koundinya Caterers is confirmed!\n• Event: ${target.eventName || 'Catering Event'}\n• Date: ${dateText}${target.venue ? `\n• Venue: ${target.venue}` : ''}${guests > 0 ? `\n• Guests: ${guests}` : ''}${moneyLines}\n\nThank you for choosing us!\n9866525102`;
      return {
        text: `Booking confirmation for ${custName}:\n\n"${msg}"`,
        action: cleanPhone(phone)
          ? { label: 'Send on WhatsApp', whatsapp: true, onPress: () => openWhatsApp(phone, msg) }
          : screenAction('Orders'),
      };
    }

    // 3. Open Quotations follow-up
    if (q.includes('quotation') || q.includes('open quote') || q.includes('follow up') || q.includes('followup')) {
      if (!canQuotes) return { text: 'Quotations are restricted for your role.' };
      if (quoteOrders.length === 0) return { text: 'No open quotations right now.' };
      const totalVal = quoteOrders.reduce((s: number, o: any) => s + Number(o.totalAmount || 0), 0);
      const sorted = [...quoteOrders].sort(
        (a: any, b: any) => (parseLocalDate(a.eventDate || a.createdAt)?.getTime() || Infinity) - (parseLocalDate(b.eventDate || b.createdAt)?.getTime() || Infinity)
      );
      const lines = sorted
        .slice(0, 5)
        .map((o: any, i: number) => {
          const d = parseLocalDate(o.eventDate);
          return `${i + 1}. ${o.customer?.name || o.eventName || 'Walk-in'}${d ? ` · ${formatShortDate(d)}` : ''}${canMoney ? ` (${formatINRCompact(Number(o.totalAmount || 0))})` : ''}`;
        })
        .join('\n');
      const first = sorted[0];
      const followMsg = `Namaskaram ${first.customer?.name || 'there'},\n\nFollowing up on your catering quotation from Srivatsasa & Koundinya Caterers${first.eventName ? ` for ${first.eventName}` : ''}. Please let us know if you'd like any menu updates or to confirm the booking!\n\n9866525102`;
      return {
        text: `Open quotations: ${quoteOrders.length}${canMoney ? ` (${formatINR(totalVal)} pipeline)` : ''}\n\n${lines}`,
        suggestedScreen: 'Quotations',
        action: cleanPhone(first.customer?.phone)
          ? { label: `Follow up ${first.customer?.name?.split(' ')[0] || ''}`.trim(), whatsapp: true, onPress: () => openWhatsApp(first.customer?.phone || '', followMsg) }
          : screenAction('Quotations'),
      };
    }

    // 4. This week's upcoming events
    if (q.includes('week') || q.includes('upcoming') || q.includes('next 7')) {
      const weekEnd = new Date(today);
      weekEnd.setDate(weekEnd.getDate() + 7);
      const upcoming = activeOrders
        .map((o: any) => ({ o, d: parseLocalDate(o.eventDate) }))
        .filter((x) => x.d && startOfDay(x.d) >= today && startOfDay(x.d) <= weekEnd)
        .sort((a, b) => a.d!.getTime() - b.d!.getTime());
      if (upcoming.length === 0) {
        return {
          text: 'No confirmed events scheduled in the next 7 days.',
          suggestedScreen: 'EventCalendar',
          action: screenAction('EventCalendar'),
        };
      }
      const totalGuests = upcoming.reduce((s, x) => s + Number(x.o.numberOfMembers || 0), 0);
      const lines = upcoming
        .slice(0, 7)
        .map((x, i) => `${i + 1}. ${formatShortDate(x.d!)} — ${x.o.customer?.name || x.o.eventName || 'Event'}${x.o.numberOfMembers ? ` (${x.o.numberOfMembers} guests)` : ''}`)
        .join('\n');
      return {
        text: `Next 7 days: ${upcoming.length} ${upcoming.length === 1 ? 'event' : 'events'}${totalGuests > 0 ? ` · ${totalGuests} guests` : ''}.\n\n${lines}`,
        suggestedScreen: 'EventCalendar',
        action: screenAction('EventCalendar'),
      };
    }

    // 5. Tomorrow's prep / schedule
    if (q.includes('tomorrow') || q.includes('prep') || q.includes('cook') || q.includes('schedule')) {
      const tmr = new Date();
      tmr.setDate(tmr.getDate() + 1);
      const tmrStr = tmr.toDateString();
      const tmrOrders = activeOrders.filter((o: any) => parseLocalDate(o.eventDate)?.toDateString() === tmrStr);
      if (tmrOrders.length === 0) {
        return {
          text: `No active events are scheduled for tomorrow (${formatShortDate(tmr)}).`,
          suggestedScreen: 'KitchenPrep',
          action: screenAction('KitchenPrep'),
        };
      }
      const plates = tmrOrders.reduce((s: number, o: any) => s + Number(o.numberOfMembers || 0), 0);
      const lines = tmrOrders
        .slice(0, 6)
        .map((o: any, i: number) => `${i + 1}. ${o.customer?.name || o.eventName || 'Event'}${o.numberOfMembers ? ` (${o.numberOfMembers} guests)` : ''}`)
        .join('\n');
      return {
        text: `Tomorrow (${formatShortDate(tmr)}): ${tmrOrders.length} ${tmrOrders.length === 1 ? 'event' : 'events'}${plates > 0 ? ` · ${plates} guests` : ''}.\n\n${lines}`,
        suggestedScreen: 'KitchenPrep',
        action: screenAction('KitchenPrep'),
      };
    }

    // 6. Low stock & raw materials
    if (q.includes('low stock') || q.includes('raw stock') || q.includes('material') || q.includes('inventory')) {
      if (!canInventory) return { text: 'Raw material inventory is restricted to super admin accounts.' };
      const list = Array.isArray(materials) ? materials : [];
      const low = list.filter((m: any) => {
        const cur = Number(m.currentStock ?? m.quantity ?? 0);
        const min = Number(m.minStock ?? m.minQuantity ?? m.minimumQuantity ?? 0);
        return min > 0 && cur <= min;
      });
      if (low.length === 0) {
        return {
          text: `All ${list.length} tracked materials are stocked above minimum levels.`,
          suggestedScreen: 'Materials',
          action: screenAction('Materials'),
        };
      }
      const lines = low
        .slice(0, 7)
        .map((m: any, i: number) => `${i + 1}. ${m.name} — ${m.currentStock ?? m.quantity ?? 0} ${m.unit || ''} (min ${m.minStock ?? m.minQuantity ?? m.minimumQuantity})`)
        .join('\n');
      return {
        text: `${low.length} raw ${low.length === 1 ? 'material is' : 'materials are'} low:\n\n${lines}`,
        suggestedScreen: 'Materials',
        action: screenAction('Materials'),
      };
    }

    // 7. Workforce summary
    if (q.includes('workforce') || q.includes('staff') || q.includes('driver') || q.includes('chef') || q.includes('labour')) {
      if (!canWorkforce) return { text: 'Workforce details are restricted for your role.' };
      const list = Array.isArray(workforce) ? workforce : [];
      const activeStaff = list.filter((w: any) => w.isActive);
      const byRole: Record<string, number> = {};
      activeStaff.forEach((w: any) => {
        const r = String(w.role || 'other').toLowerCase();
        byRole[r] = (byRole[r] || 0) + 1;
      });
      const roleLines = Object.entries(byRole)
        .map(([r, c]) => `• ${r.charAt(0).toUpperCase() + r.slice(1)}: ${c}`)
        .join('\n');
      const totalDues = canWorkforcePay
        ? list.reduce((s: number, w: any) => s + Math.max(0, Number(w.totalAmount || 0) - Number(w.totalPaidAmount || 0)), 0)
        : 0;
      return {
        text: `Workforce: ${activeStaff.length} active of ${list.length} members\n${roleLines || '• No active staff yet'}${canWorkforcePay ? `\n\nEstimated dues before direct payouts: ${formatINR(totalDues)}` : ''}`,
        suggestedScreen: 'Workforce',
        action: screenAction('Workforce'),
      };
    }

    // 8. Expenses & Monthly Profit
    if (q.includes('expense') || q.includes('spend') || q.includes('profit') || q.includes('margin')) {
      if (!canExpenses) return { text: 'Expense & profit details are restricted to super admin accounts.' };
      const now = new Date();
      const monthOrders = activeOrders.filter((o: any) => {
        const d = parseLocalDate(o.eventDate || o.createdAt);
        return !!d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      });
      const monthExpenses = (Array.isArray(expenses) ? expenses : []).filter((e: any) => {
        if (String(e?.order?.status || '').toLowerCase() === 'cancelled') return false;
        const d = parseLocalDate(e.paymentDate || e.createdAt);
        return !!d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      });
      const billed = monthOrders.reduce((s: number, o: any) => s + Number(o.totalAmount || 0), 0);
      const spent = monthExpenses.reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
      const profit = billed - spent;
      const margin = billed > 0 ? Math.round((profit / billed) * 100) : 0;
      const byCat: Record<string, number> = {};
      monthExpenses.forEach((e: any) => {
        const k = String(e.category || 'other').replace(/[_-]+/g, ' ');
        byCat[k] = (byCat[k] || 0) + Number(e.amount || 0);
      });
      const topCat = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
      return {
        text: `${now.toLocaleDateString('en-IN', { month: 'long' })} P&L:\n• Billed: ${formatINR(billed)}\n• Expenses: ${formatINR(spent)}${topCat ? ` (top: ${topCat[0]} ${formatINRCompact(topCat[1])})` : ''}\n• Net profit: ${formatINR(profit)}${billed > 0 ? ` (${margin}% margin)` : ''}`,
        suggestedScreen: 'OrderFinancials',
        action: screenAction('OrderFinancials'),
      };
    }

    // 9. Today's summary
    if (q.includes('today') || q.includes('summary') || q.includes('status')) {
      const todayStr = new Date().toDateString();
      const todayOrders = activeOrders.filter((o: any) => parseLocalDate(o.eventDate || o.createdAt)?.toDateString() === todayStr);
      const activeCount = activeOrders.filter((o: any) => ['PENDING', 'IN_PROGRESS', 'IN PROGRESS', 'PREPARING'].includes(String(o.status || '').toUpperCase())).length;
      if (!canMoney) {
        return {
          text: `Today: ${todayOrders.length} scheduled events · ${activeCount} active orders in pipeline · ${menuItems.length} menu dishes.`,
          suggestedScreen: 'Orders',
          action: screenAction('Orders'),
        };
      }
      const billed = todayOrders.reduce((s: number, o: any) => s + Number(o.totalAmount || 0), 0);
      const collected = todayOrders.reduce((s: number, o: any) => s + Number(o.advancePaid || 0), 0);
      return {
        text: `Today's snapshot:\n• Events today: ${todayOrders.length}\n• Billed: ${formatINR(billed)}\n• Collected: ${formatINR(collected)}\n• Active pipeline: ${activeCount} orders\n• Open quotes: ${quoteOrders.length}\n• Clients: ${customers.length} · Dishes: ${menuItems.length}`,
        suggestedScreen: 'Analytics',
        action: screenAction('Analytics'),
      };
    }

    // 10. Monthly revenue
    if (q.includes('month') || q.includes('revenue') || q.includes('mtd')) {
      if (!canMoney) return { text: 'Financial figures are restricted to admin / super admin roles.' };
      const now = new Date();
      const monthOrders = activeOrders.filter((o: any) => {
        const d = parseLocalDate(o.eventDate || o.createdAt);
        return !!d && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      });
      const total = monthOrders.reduce((s: number, o: any) => s + Number(o.totalAmount || 0), 0);
      const paid = monthOrders.reduce((s: number, o: any) => s + Number(o.advancePaid || 0), 0);
      return {
        text: `Month-to-date (${now.toLocaleDateString('en-IN', { month: 'long' })}):\n• Orders: ${monthOrders.length}\n• Total billed: ${formatINR(total)}\n• Collected: ${formatINR(paid)}\n• Pending: ${formatINR(Math.max(0, total - paid))}`,
        suggestedScreen: 'Analytics',
        action: screenAction('Analytics'),
      };
    }

    // 11. Menu / Dish lookup & Hidden dishes
    if (q.includes('hidden dish') || q.includes('inactive dish') || q.includes('menu') || q.startsWith('do we have ')) {
      const list = Array.isArray(menuItems) ? menuItems : [];
      if (q.includes('hidden') || q.includes('inactive')) {
        const hidden = list.filter((m: any) => !m.isActive);
        if (hidden.length === 0) return { text: `All ${list.length} dishes are currently live on the menu!` };
        const lines = hidden.slice(0, 8).map((m: any, i: number) => `${i + 1}. ${m.name}`).join('\n');
        return {
          text: `${hidden.length} hidden ${hidden.length === 1 ? 'dish' : 'dishes'}:\n${lines}`,
          suggestedScreen: 'Stock',
          action: screenAction('Stock'),
        };
      }
      const term = q.replace(/^(do we have|search menu|find dish|menu)\s*/i, '').trim();
      if (term) {
        const matches = list.filter(
          (m: any) =>
            String(m.name || '').toLowerCase().includes(term) ||
            String(m.nameTelugu || '').toLowerCase().includes(term)
        );
        if (matches.length === 0) return { text: `No dish matching "${term}" found on your menu.` };
        const lines = matches
          .slice(0, 6)
          .map((m: any, i: number) => `${i + 1}. ${m.name}${canMoney && m.price ? ` — ${formatINR(Number(m.price))}` : ''}${!m.isActive ? ' (hidden)' : ''}`)
          .join('\n');
        return {
          text: `Found ${matches.length} menu ${matches.length === 1 ? 'match' : 'matches'}:\n${lines}`,
          suggestedScreen: 'Stock',
          action: screenAction('Stock'),
        };
      }
      const live = list.filter((m: any) => m.isActive).length;
      return {
        text: `Menu summary: ${list.length} total dishes (${live} live, ${list.length - live} hidden). Ask "do we have biryani" to search.`,
        suggestedScreen: 'Stock',
        action: screenAction('Stock'),
      };
    }

    // 12. Customer lookup
    if (q.startsWith('find ') || q.startsWith('customer ') || q.startsWith('call ')) {
      if (!canCustomers) return { text: 'Customer directory is restricted for your role.' };
      const term = q.replace(/^(find|customer|call)\s+/i, '').trim();
      if (term) {
        const match = (Array.isArray(customers) ? customers : []).find(
          (c: any) =>
            String(c.name || '').toLowerCase().includes(term) ||
            String(c.phone || '').includes(term)
        );
        if (match) {
          const custOrders = activeOrders.filter((o: any) => o.customerId === match.id || o.customer?.id === match.id);
          const totalSpent = custOrders.reduce((s: number, o: any) => s + Number(o.totalAmount || 0), 0);
          return {
            text: `${match.name}\n• Phone: ${match.phone || 'Not saved'}\n• Orders: ${custOrders.length}${canMoney ? `\n• Total spent: ${formatINR(totalSpent)}` : ''}${match.address ? `\n• Address: ${match.address}` : ''}`,
            action: cleanPhone(match.phone)
              ? {
                  label: q.startsWith('call ') ? 'Call customer' : 'Chat on WhatsApp',
                  phone: q.startsWith('call '),
                  whatsapp: !q.startsWith('call '),
                  onPress: () =>
                    q.startsWith('call ')
                      ? Linking.openURL(`tel:${cleanPhone(match.phone)}`).catch(() => showToast('Could not open dialer', 'error'))
                      : openWhatsApp(match.phone, `Namaskaram ${match.name}, greeting from Srivatsasa & Koundinya Caterers!`),
                }
              : screenAction('Customers'),
          };
        }
      }
    }

    // 13. Top clients
    if (q.includes('client') || q.includes('customer') || q.includes('top')) {
      const map = new Map<string, { name: string; count: number; total: number }>();
      activeOrders.forEach((o: any) => {
        const name = o.customer?.name || 'Walk-in';
        const cur = map.get(name) || { name, count: 0, total: 0 };
        cur.count += 1;
        cur.total += Number(o.totalAmount || 0);
        map.set(name, cur);
      });
      const top = Array.from(map.values())
        .sort((a, b) => (canMoney ? b.total - a.total : b.count - a.count))
        .slice(0, 5);
      const lines = top
        .map((c, i) => `${i + 1}. ${c.name} — ${c.count} ${c.count === 1 ? 'order' : 'orders'}${canMoney ? ` (${formatINRCompact(c.total)})` : ''}`)
        .join('\n');
      return {
        text: top.length ? `Top clients:\n${lines}` : 'No client history found yet.',
        suggestedScreen: 'Customers',
        action: screenAction('Customers'),
      };
    }

    // 14. Quote / estimate for N guests
    if (q.includes('quote') || q.includes('estimate') || q.includes('guest') || q.includes('plate')) {
      if (!canMoney) {
        return { text: 'Pricing estimates are restricted to admin / super admin accounts.' };
      }
      const match = q.match(/\d+/);
      const guests = match ? Math.max(20, parseInt(match[0], 10)) : 250;
      const breakfastEst = guests * 140;
      const lunchEst = guests * 320;
      const dinnerEst = guests * 420;
      return {
        text: `Quick indicative quote for ${guests} guests:\n• Classic Tiffin (₹140/pl): ${formatINR(breakfastEst)}\n• Muhurtham Lunch (₹320/pl): ${formatINR(lunchEst)}\n• Reception Dinner (₹420/pl): ${formatINR(dinnerEst)}\n\nUse Cost & Materials for exact raw quantities and profit margins.`,
        suggestedScreen: 'IngredientCalc',
        action: screenAction('IngredientCalc'),
      };
    }

    // 15. Festival greeting / Poster
    if (q.includes('poster') || q.includes('greeting') || q.includes('festival') || q.includes('wish')) {
      return {
        text: `You can design and export an HD branded festival poster with your exact SKC lotus crest, proprietor name, and phone numbers in seconds!`,
        suggestedScreen: 'PosterStudio',
        action: screenAction('PosterStudio'),
      };
    }

    // 16. Alerts
    if (q.includes('alert') || q.includes('stock')) {
      const urgent = (alertsData?.summary?.critical || 0) + (alertsData?.summary?.high || 0);
      return {
        text: canAlerts
          ? `You currently have ${urgent} urgent alerts (${alertsData?.summary?.critical || 0} critical, ${alertsData?.summary?.high || 0} high).`
          : 'Alerts are restricted for your role.',
        suggestedScreen: 'Alerts',
        action: screenAction('Alerts'),
      };
    }

    // Default helpful response
    return {
      text: `I can help with:\n• Today's summary, monthly revenue & profit\n• Overdue bills & WhatsApp payment reminders\n• Booking confirmations & open quote follow-ups\n• This week's events & tomorrow's kitchen prep\n• Low raw stock & workforce summary\n• Menu lookup ("do we have biryani") & customer lookup ("find Ravi")\n• Quick quotes ("quote for 300 guests") & Poster Studio`,
      suggestedScreen: 'PosterStudio',
      action: screenAction('PosterStudio'),
    };
  };

  const buildLiveSummary = () => {
    const activeOrders = orders.filter((o: any) => !isExcluded(o));
    const quoteOrders = orders.filter((o: any) => isQuotation(o));
    const today = startOfDay(new Date());
    const weekEnd = new Date(today);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const weekCount = activeOrders.filter((o: any) => {
      const d = parseLocalDate(o.eventDate);
      return d && startOfDay(d) >= today && startOfDay(d) <= weekEnd;
    }).length;
    const lines = [
      `Active orders: ${activeOrders.length}`,
      `Open quotations: ${quoteOrders.length}`,
      `Events next 7 days: ${weekCount}`,
      `Menu items: ${menuItems.length}`,
    ];
    if (canCustomers) lines.push(`Customers: ${customers.length}`);
    if (canInventory) {
      const lowCount = (Array.isArray(materials) ? materials : []).filter((m: any) => {
        const cur = Number(m.currentStock ?? m.quantity ?? 0);
        const min = Number(m.minStock ?? m.minQuantity ?? m.minimumQuantity ?? 0);
        return min > 0 && cur <= min;
      }).length;
      lines.push(`Low raw materials: ${lowCount}`);
    }
    if (canMoney) {
      const billed = activeOrders.reduce((s: number, o: any) => s + Number(o.totalAmount || 0), 0);
      const paid = activeOrders.reduce((s: number, o: any) => s + Number(o.advancePaid || 0), 0);
      lines.push(`Total billed: ${formatINR(billed)}`, `Collected: ${formatINR(paid)}`, `Pending: ${formatINR(Math.max(0, billed - paid))}`);
    }
    if (canExpenses) {
      const spent = (Array.isArray(expenses) ? expenses : [])
        .filter((e: any) => String(e?.order?.status || '').toLowerCase() !== 'cancelled')
        .reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
      lines.push(`Total expenses: ${formatINR(spent)}`);
    }
    return lines.join(' | ');
  };

  const pickImage = async (source: 'camera' | 'gallery') => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Camera permission needed', 'Allow camera access in Settings to scan receipts, orders, and menus.');
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Gallery permission needed', 'Allow photo library access in Settings to pick an image.');
          return;
        }
      }
      const opts: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.55,
        base64: true,
      };
      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(opts)
          : await ImagePicker.launchImageLibraryAsync(opts);
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) {
        showToast('Could not read image data. Try another photo.', 'error');
        return;
      }
      setAttachedImage({
        uri: asset.uri,
        base64: asset.base64,
        mimeType: asset.mimeType || 'image/jpeg',
      });
    } catch {
      showToast('Could not open image picker', 'error');
    }
  };

  const saveExpenseDraft = async (msgId: string, draft: ScannedExpenseDraft) => {
    if (savedDrafts[msgId] || savingDraftId) return;
    if (!canLogHallExpense && !canExpenses) {
      showToast('You do not have permission to log expenses', 'error');
      return;
    }
    const amount = Number(draft.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast('Invalid amount in scanned receipt', 'error');
      return;
    }
    setSavingDraftId(msgId);
    try {
      const parsedDate = draft.date ? parseLocalDate(draft.date) : null;
      await createExpense({
        category: (draft.category || 'groceries').toLowerCase(),
        recipient: draft.vendor || undefined,
        amount,
        paidAmount: amount,
        paymentStatus: 'paid',
        paymentDate: (parsedDate || new Date()).toISOString(),
        description:
          draft.description ||
          (Array.isArray(draft.items) && draft.items.length
            ? `AI scanned: ${draft.items.map((i) => i.name).join(', ')}`
            : 'Added via SKC Assistant image scan'),
      }).unwrap();
      setSavedDrafts((p) => ({ ...p, [msgId]: true }));
      showToast(`Saved ${formatINR(amount)} expense!`, 'success');
    } catch (err: any) {
      showToast(err?.data?.error || 'Could not save expense', 'error');
    } finally {
      setSavingDraftId(null);
    }
  };

  const [savedMenuIndices, setSavedMenuIndices] = useState<Record<string, number[]>>({});

  const saveMenuDraft = async (msgId: string, dishes: ScannedMenuDish[]) => {
    if (savedDrafts[msgId] || savingDraftId || !canMenu) return;
    const alreadyAdded = new Set(savedMenuIndices[msgId] || []);
    setSavingDraftId(msgId);
    let addedNow = 0;
    const newlyAdded: number[] = [];
    try {
      for (let i = 0; i < dishes.length; i++) {
        if (alreadyAdded.has(i)) continue;
        const dish = dishes[i];
        const name = String(dish?.name || '').trim();
        if (!name) {
          newlyAdded.push(i);
          continue;
        }
        await createMenuItem({
          name,
          nameTelugu: dish.nameTelugu?.trim() || '',
          type: Array.isArray(dish.type) && dish.type.length > 0 ? dish.type : ['LUNCH'],
          price: dish.price != null && Number.isFinite(Number(dish.price)) ? Number(dish.price) : undefined,
          unit: dish.unit || 'PLATE',
          description: dish.description || '',
          isActive: true,
        }).unwrap();
        newlyAdded.push(i);
        addedNow += 1;
      }
      setSavedMenuIndices((p) => ({ ...p, [msgId]: [...(p[msgId] || []), ...newlyAdded] }));
      setSavedDrafts((p) => ({ ...p, [msgId]: true }));
      showToast(`Added ${addedNow} ${addedNow === 1 ? 'dish' : 'dishes'} to menu!`, 'success');
    } catch (err: any) {
      if (newlyAdded.length > 0) {
        setSavedMenuIndices((p) => ({ ...p, [msgId]: [...(p[msgId] || []), ...newlyAdded] }));
      }
      showToast(err?.data?.error || `Added ${addedNow} dishes; retry will continue from the next one`, 'error');
    } finally {
      setSavingDraftId(null);
    }
  };

  const send = async (textOverride?: string) => {
    const q = (textOverride ?? input).trim();
    const img = !textOverride ? attachedImage : null;
    if ((!q && !img) || busy) return;
    if (!textOverride) {
      setInput('');
      setAttachedImage(null);
    }

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: q || (img ? `Scan this image (${SCAN_MODES.find((m) => m.key === scanMode)?.label || 'Auto'})` : ''),
      imageUri: img?.uri,
    };
    setMessages((prev) => [...prev, userMsg]);
    setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), 60);

    // Image scan flow → POST /api/agent/scan
    if (img) {
      try {
        const res = await scanImage({
          imageBase64: img.base64,
          mimeType: img.mimeType,
          mode: scanMode,
          prompt: q || undefined,
          context: {
            role: user?.role,
            username: user?.username,
            summary: buildLiveSummary(),
          },
        }).unwrap();

        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now() + 1}`,
            role: 'agent',
            text: res.reply || 'Here is what I extracted from the image:',
            live: true,
            expenseDraft: res.expense,
            orderDraft: res.order,
            menuDraft: res.menuItems,
            suggestedScreen: res.suggestedScreen,
            action: screenAction(res.suggestedScreen),
          },
        ]);
      } catch (err: any) {
        const status = err?.status;
        const msg =
          status === 404
            ? 'Image scanning backend (/api/agent/scan) is not deployed yet on skccaterers.in. Deploy it with your Gemini Vision key to turn photos into expenses, orders, and menu items.'
            : status === 413
            ? 'That image is too large to upload. Try taking a closer photo or picking a smaller image.'
            : err?.data?.error || 'Could not analyze the image right now. Check your connection and try again.';
        setMessages((prev) => [...prev, { id: `a_${Date.now() + 1}`, role: 'agent', text: msg }]);
      }
      setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), 80);
      return;
    }

    try {
      const res = await askAgent({
        message: q,
        history: messages.slice(-6).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', text: m.text })),
        context: {
          role: user?.role,
          username: user?.username,
          summary: buildLiveSummary(),
        },
      }).unwrap();

      if (res?.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now() + 1}`,
            role: 'agent',
            text: res.reply,
            live: true,
            suggestedScreen: res.suggestedScreen,
            action: screenAction(res.suggestedScreen),
          },
        ]);
        setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), 80);
        return;
      }
    } catch {
      // Fall back cleanly to the instant local engine when offline or unavailable
    }

    const replyData = answerQuery(q);
    const agentMsg: ChatMessage = { id: `a_${Date.now() + 1}`, role: 'agent', ...replyData };
    setMessages((prev) => [...prev, agentMsg]);
    setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), 80);
  };

  const clearChat = () => {
    const fresh = [buildWelcome(user?.username)];
    setMessages(fresh);
    AsyncStorage.removeItem(historyKey).catch(() => {});
    showToast('Conversation cleared', 'info');
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="SKC assistant"
        subtitle={scanning ? 'Scanning image…' : asking ? 'Thinking…' : 'AI chat, photo scan, reminders & insights'}
        onBack={() => navigation.goBack()}
        right={
          <Pressable onPress={clearChat} style={styles.clearBtn} hitSlop={8} accessibilityLabel="Clear chat">
            <Trash2 size={16} color={Colors.textSecondary} strokeWidth={1.9} />
          </Pressable>
        }
      />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.chatList}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((m) => {
            const resolvedAction = m.action || (m.suggestedScreen ? screenAction(m.suggestedScreen) : undefined);
            return (
              <View key={m.id} style={[styles.bubbleWrap, m.role === 'user' ? styles.userWrap : styles.agentWrap]}>
                {m.role === 'agent' && (
                  <View style={styles.agentHeaderRow}>
                    <View style={styles.agentBadge}>
                      <Sparkles size={11} color={Colors.secondary} strokeWidth={2.2} />
                      <Text style={styles.agentBadgeText}>{m.live ? 'GEMINI AI' : 'SKC AGENT'}</Text>
                    </View>
                    {m.id !== 'welcome' && (
                      <Pressable onPress={() => shareReply(m.text)} hitSlop={8} accessibilityLabel="Share reply" style={styles.shareReplyBtn}>
                        <Share2 size={12} color={Colors.textTertiary} strokeWidth={2} />
                      </Pressable>
                    )}
                  </View>
                )}
                <View style={[styles.bubble, m.role === 'user' ? styles.userBubble : styles.agentBubble]}>
                  {!!m.imageUri && (
                    <Image source={{ uri: m.imageUri }} style={styles.msgImage} resizeMode="cover" />
                  )}
                  <Text style={[styles.msgText, m.role === 'user' && { color: Colors.white }]}>{m.text}</Text>

                  {/* Scanned Receipt → Hall Expense Confirmation Card */}
                  {m.expenseDraft && (
                    <View style={styles.draftCard}>
                      <View style={styles.draftHead}>
                        <Receipt size={14} color={Colors.primary} strokeWidth={2.2} />
                        <Text style={styles.draftTitle}>Receipt Draft</Text>
                        {canMoney && <Text style={styles.draftAmount}>{formatINR(Number(m.expenseDraft.amount || 0))}</Text>}
                      </View>
                      {!!m.expenseDraft.vendor && <Text style={styles.draftMeta}>Vendor: {m.expenseDraft.vendor}</Text>}
                      {!!m.expenseDraft.category && <Text style={styles.draftMeta}>Category: {m.expenseDraft.category}</Text>}
                      {!!m.expenseDraft.date && <Text style={styles.draftMeta}>Date: {m.expenseDraft.date}</Text>}
                      {Array.isArray(m.expenseDraft.items) && m.expenseDraft.items.length > 0 && (
                        <Text style={styles.draftMeta} numberOfLines={3}>
                          Items: {m.expenseDraft.items.map((i) => i.name).join(', ')}
                        </Text>
                      )}
                      {(canLogHallExpense || canExpenses) && (
                        <Pressable
                          onPress={() => saveExpenseDraft(m.id, m.expenseDraft!)}
                          disabled={!!savedDrafts[m.id] || savingDraftId === m.id}
                          style={[styles.draftBtn, savedDrafts[m.id] && styles.draftBtnDone]}
                        >
                          {savingDraftId === m.id ? (
                            <ActivityIndicator size="small" color={Colors.white} />
                          ) : savedDrafts[m.id] ? (
                            <>
                              <CheckCircle2 size={14} color={Colors.white} strokeWidth={2.2} />
                              <Text style={styles.draftBtnText}>Expense saved</Text>
                            </>
                          ) : (
                            <Text style={styles.draftBtnText}>Save expense</Text>
                          )}
                        </Pressable>
                      )}
                    </View>
                  )}

                  {/* Scanned Order Note Card */}
                  {m.orderDraft && (
                    <View style={styles.draftCard}>
                      <View style={styles.draftHead}>
                        <ClipboardList size={14} color={Colors.primary} strokeWidth={2.2} />
                        <Text style={styles.draftTitle}>Order Draft</Text>
                      </View>
                      {!!m.orderDraft.customerName && <Text style={styles.draftMeta}>Client: {m.orderDraft.customerName}</Text>}
                      {!!m.orderDraft.eventName && <Text style={styles.draftMeta}>Event: {m.orderDraft.eventName}</Text>}
                      {!!m.orderDraft.eventDate && <Text style={styles.draftMeta}>Date: {m.orderDraft.eventDate}</Text>}
                      {!!m.orderDraft.venue && <Text style={styles.draftMeta}>Venue: {m.orderDraft.venue}</Text>}
                      {!!m.orderDraft.guests && <Text style={styles.draftMeta}>Guests: {m.orderDraft.guests}</Text>}
                      {Array.isArray(m.orderDraft.dishes) && m.orderDraft.dishes.length > 0 && (
                        <Text style={styles.draftMeta}>Dishes: {m.orderDraft.dishes.join(', ')}</Text>
                      )}
                      {canCreateOrder && (
                        <Pressable
                          onPress={() => navigation.navigate('NewOrder')}
                          style={styles.draftBtn}
                        >
                          <Text style={styles.draftBtnText}>Open New Order</Text>
                          <ArrowRight size={13} color={Colors.white} strokeWidth={2.2} />
                        </Pressable>
                      )}
                    </View>
                  )}

                  {/* Scanned Menu Card → Add Dishes Card */}
                  {Array.isArray(m.menuDraft) && m.menuDraft.length > 0 && (
                    <View style={styles.draftCard}>
                      <View style={styles.draftHead}>
                        <UtensilsCrossed size={14} color={Colors.primary} strokeWidth={2.2} />
                        <Text style={styles.draftTitle}>{m.menuDraft.length} Menu {m.menuDraft.length === 1 ? 'Dish' : 'Dishes'}</Text>
                      </View>
                      {m.menuDraft.slice(0, 8).map((d, idx) => (
                        <Text key={idx} style={styles.draftMeta} numberOfLines={1}>
                          • {d.name}{canMoney && d.price != null ? ` — ${formatINR(Number(d.price))}` : ''}
                        </Text>
                      ))}
                      {m.menuDraft.length > 8 && (
                        <Text style={styles.draftMeta}>+{m.menuDraft.length - 8} more dishes</Text>
                      )}
                      {canMenu && (
                        <Pressable
                          onPress={() => saveMenuDraft(m.id, m.menuDraft!)}
                          disabled={!!savedDrafts[m.id] || savingDraftId === m.id}
                          style={[styles.draftBtn, savedDrafts[m.id] && styles.draftBtnDone]}
                        >
                          {savingDraftId === m.id ? (
                            <ActivityIndicator size="small" color={Colors.white} />
                          ) : savedDrafts[m.id] ? (
                            <>
                              <CheckCircle2 size={14} color={Colors.white} strokeWidth={2.2} />
                              <Text style={styles.draftBtnText}>Added to menu</Text>
                            </>
                          ) : (
                            <Text style={styles.draftBtnText}>Add {m.menuDraft.length} to menu</Text>
                          )}
                        </Pressable>
                      )}
                    </View>
                  )}

                  {resolvedAction && (
                    <Pressable
                      onPress={resolvedAction.onPress}
                      style={[
                        styles.actionBtn,
                        resolvedAction.whatsapp && { backgroundColor: Colors.success, borderColor: Colors.success },
                        resolvedAction.phone && { backgroundColor: Colors.primary, borderColor: Colors.primary },
                      ]}
                    >
                      {resolvedAction.whatsapp && <MessageCircle size={13} color={Colors.white} strokeWidth={2.2} />}
                      {resolvedAction.phone && <Phone size={13} color={Colors.white} strokeWidth={2.2} />}
                      <Text style={[styles.actionText, (resolvedAction.whatsapp || resolvedAction.phone) && { color: Colors.white }]}>
                        {resolvedAction.label}
                      </Text>
                      <ArrowRight size={13} color={resolvedAction.whatsapp || resolvedAction.phone ? Colors.white : Colors.primary} strokeWidth={2.2} />
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}

          {busy && (
            <View style={[styles.bubbleWrap, styles.agentWrap]}>
              <View style={styles.agentBadge}>
                <Sparkles size={11} color={Colors.secondary} strokeWidth={2.2} />
                <Text style={styles.agentBadgeText}>GEMINI AI</Text>
              </View>
              <View style={[styles.bubble, styles.agentBubble, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={[styles.msgText, { color: Colors.textSecondary }]}>
                  {scanning ? 'Reading image…' : 'Thinking…'}
                </Text>
              </View>
            </View>
          )}
        </ScrollView>

        <View style={[styles.composerWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {attachedImage && (
            <View style={styles.attachPreviewWrap}>
              <View style={styles.attachThumbBox}>
                <Image source={{ uri: attachedImage.uri }} style={styles.attachThumb} />
                <Pressable
                  onPress={() => setAttachedImage(null)}
                  style={styles.attachRemove}
                  accessibilityLabel="Remove image"
                >
                  <X size={12} color={Colors.white} strokeWidth={2.5} />
                </Pressable>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.modeRow}>
                {SCAN_MODES.map((m) => {
                  const active = scanMode === m.key;
                  return (
                    <Pressable
                      key={m.key}
                      onPress={() => setScanMode(m.key)}
                      style={[styles.modeChip, active && styles.modeChipActive]}
                    >
                      <Text style={[styles.modeText, active && styles.modeTextActive]}>{m.label}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {!attachedImage && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.promptRow}>
              {prompts.map((p) => (
                <Pressable key={p} onPress={() => send(p)} disabled={busy} style={({ pressed }) => [styles.promptChip, pressed && { backgroundColor: Colors.primaryLight }, busy && { opacity: 0.5 }]}>
                  <Text style={styles.promptText}>{p}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}

          <View style={styles.inputRow}>
            <Pressable
              onPress={() => pickImage('camera')}
              disabled={busy}
              style={[styles.mediaBtn, busy && { opacity: 0.45 }]}
              accessibilityLabel="Take photo to scan"
            >
              <Camera size={18} color={Colors.primary} strokeWidth={2} />
            </Pressable>
            <Pressable
              onPress={() => pickImage('gallery')}
              disabled={busy}
              style={[styles.mediaBtn, busy && { opacity: 0.45 }]}
              accessibilityLabel="Pick photo from gallery"
            >
              <ImageIcon size={18} color={Colors.primary} strokeWidth={2} />
            </Pressable>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder={attachedImage ? 'Add a note (optional) & tap send…' : 'Ask or attach a photo…'}
              placeholderTextColor={Colors.textTertiary}
              returnKeyType="send"
              onSubmitEditing={() => send()}
            />
            <Pressable
              onPress={() => send()}
              style={[styles.sendBtn, ((!input.trim() && !attachedImage) || busy) && { opacity: 0.45 }]}
              disabled={(!input.trim() && !attachedImage) || busy}
              accessibilityLabel="Send"
            >
              {busy ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <Send size={16} color={Colors.white} strokeWidth={2.2} />
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  clearBtn: { width: 36, height: 36, borderRadius: Radii.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },

  chatList: { padding: Spacing.screen, paddingBottom: 16, gap: 12 },
  bubbleWrap: { maxWidth: '88%' },
  agentWrap: { alignSelf: 'flex-start' },
  userWrap: { alignSelf: 'flex-end' },

  agentHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, paddingHorizontal: 2 },
  agentBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  agentBadgeText: { fontFamily: Fonts.bold, fontSize: 9.5, letterSpacing: 0.8, color: Colors.secondary },
  shareReplyBtn: { padding: 2 },

  bubble: { borderRadius: 14, paddingHorizontal: 13, paddingVertical: 11, borderWidth: 1 },
  agentBubble: { backgroundColor: Colors.surface, borderColor: Colors.border },
  userBubble: { backgroundColor: Colors.primary, borderColor: Colors.primaryDark },
  msgText: { fontFamily: Fonts.regular, fontSize: 13.5, lineHeight: 19.5, color: Colors.text, ...TabularNums },

  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radii.sm,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.primarySoft,
  },
  actionText: { fontFamily: Fonts.semiBold, fontSize: 12, color: Colors.primary },

  composerWrap: {
    backgroundColor: '#FFFDF9',
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 8,
  },
  promptRow: { gap: 6, paddingHorizontal: Spacing.screen, paddingBottom: 8 },
  promptChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  promptText: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.text },

  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: Spacing.screen },
  input: {
    fontFamily: Fonts.regular,
    flex: 1,
    minHeight: 42,
    maxHeight: 96,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13.5,
    color: Colors.text,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: Radii.md,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaBtn: {
    width: 38,
    height: 42,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  msgImage: {
    width: 210,
    height: 150,
    borderRadius: Radii.sm,
    marginBottom: 8,
  },
  attachPreviewWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: Spacing.screen,
    paddingBottom: 8,
  },
  attachThumbBox: {
    position: 'relative',
    width: 52,
    height: 52,
    borderRadius: Radii.sm,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  attachThumb: { width: '100%', height: '100%' },
  attachRemove: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(0,0,0,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeRow: { gap: 6, alignItems: 'center' },
  modeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSubtle,
  },
  modeChipActive: { backgroundColor: Colors.primaryLight, borderColor: Colors.primary },
  modeText: { fontFamily: Fonts.medium, fontSize: 11.5, color: Colors.textSecondary },
  modeTextActive: { color: Colors.primary, fontFamily: Fonts.semiBold },
  draftCard: {
    marginTop: 10,
    padding: 10,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.borderGold,
    backgroundColor: '#FCF7EE',
    gap: 4,
  },
  draftHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  draftTitle: { fontFamily: Fonts.bold, fontSize: 12, color: Colors.primary, flex: 1 },
  draftAmount: { fontFamily: Fonts.bold, fontSize: 13.5, color: Colors.text, ...TabularNums },
  draftMeta: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textSecondary, lineHeight: 16.5 },
  draftBtn: {
    marginTop: 6,
    height: 36,
    borderRadius: Radii.sm,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  draftBtnDone: { backgroundColor: Colors.success },
  draftBtnText: { fontFamily: Fonts.semiBold, fontSize: 12.5, color: Colors.white },
});

export default AssistantScreen;
