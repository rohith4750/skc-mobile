import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Pressable,
  Linking,
  LayoutAnimation,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  History,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Receipt,
  Share2,
  Store,
  Users,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react-native';
import { Colors, Fonts, Gradients, Radii, Spacing, TabularNums } from '../theme/colors';
import { useGetBillByIdQuery } from '../services/adminApi';
import { useGetOrderByIdQuery } from '../services/orderApi';
import { useToast } from '../components/Toast';
import { shareOrderPdf } from '../utils/pdfSharing';
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  IconButton,
  ScreenHeader,
  SkeletonCard,
  formatINR,
  formatShortDate,
} from '../components/ui';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const num = (v: any) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const shortId = (id?: string) => String(id || '').slice(-6).toUpperCase();

const formatLongDate = (value?: string | Date | null) => {
  if (!value) return null;
  const d = new Date(value);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};

const formatDateTime = (value?: string | Date | null) => {
  if (!value) return null;
  const d = new Date(value);
  if (isNaN(d.getTime())) return null;
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
};

const titleCase = (s: string) => s.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const MENU_TYPE_LABELS: Record<string, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  'hi-tea': 'Hi-Tea',
  snacks: 'Snacks',
  tiffin: 'Tiffin',
  dinner: 'Dinner',
  saree: 'Saree / Extra',
  session: 'Session',
};

const sessionLabel = (menuType?: string) => {
  const key = String(menuType || '').toLowerCase();
  return MENU_TYPE_LABELS[key] || (key ? titleCase(key) : 'Menu');
};

const normalizeBillStatus = (raw?: string) => {
  const s = String(raw || '').toUpperCase().trim();
  if (s === 'PAID') return 'PAID';
  if (s === 'PARTIAL') return 'PARTIAL';
  return 'UNPAID';
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

const BillDetailScreen = ({ route, navigation }: any) => {
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();

  const initialBill = route.params?.bill;
  const billId: string | undefined = initialBill?.id ?? route.params?.billId;

  const {
    data: fetchedBillRes,
    isLoading: isBillLoading,
    isError: isBillError,
    refetch: refetchBill,
  } = useGetBillByIdQuery(billId as string, { skip: !billId });

  const bill: any = fetchedBillRes?.data ?? fetchedBillRes ?? initialBill;
  const orderId: string | undefined = bill?.orderId ?? bill?.order?.id;

  const {
    data: fetchedOrder,
    refetch: refetchOrder,
  } = useGetOrderByIdQuery(orderId as string, { skip: !orderId });

  const order: any = fetchedOrder ?? bill?.order;

  const [refreshing, setRefreshing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(true);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        billId ? refetchBill() : Promise.resolve(),
        orderId ? refetchOrder() : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [billId, orderId, refetchBill, refetchOrder]);

  const goBack = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('BillsHome');
  }, [navigation]);

  /* ---------------- Derived financials ---------------- */

  const total = num(bill?.totalAmount ?? order?.totalAmount);
  const paid = num(bill?.paidAmount ?? order?.advancePaid);
  const due =
    bill?.remainingAmount != null
      ? Math.max(0, num(bill.remainingAmount))
      : bill?.dueAmount != null
      ? Math.max(0, num(bill.dueAmount))
      : Math.max(0, total - paid);
  const pct = total > 0 ? Math.min(1, paid / total) : 0;
  // Derive status from actual remaining balance first so a stale backend PAID flag never contradicts overdue dues.
  const status =
    total > 0 && due === 0
      ? 'PAID'
      : due > 0 && paid > 0
      ? 'PARTIAL'
      : due > 0
      ? 'UNPAID'
      : normalizeBillStatus(bill?.status);

  const customer = order?.customer;
  const customerName = customer?.name || 'Walk-in customer';
  const phone = customer?.phone ? String(customer.phone).trim() : '';
  const eventDate = order?.eventDate || bill?.createdAt;
  const venue = [order?.venue, order?.venueAddress, order?.city].filter(Boolean).join(', ') || order?.address;

  const daysDelta = useMemo(() => {
    if (!eventDate) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const d = new Date(eventDate);
    if (isNaN(d.getTime())) return null;
    d.setHours(0, 0, 0, 0);
    return Math.round((today.getTime() - d.getTime()) / 86400000);
  }, [eventDate]);

  const sessions = useMemo(() => {
    if (!order) return [];
    const items: any[] = Array.isArray(order.items) ? order.items : [];
    const used = new Set<any>();
    const list: { key: string; title: string; date?: string; guests?: string; count: number; amount: number; kind: 'session' | 'stall' }[] = [];

    const mealMap = order.mealTypeAmounts && typeof order.mealTypeAmounts === 'object' ? Object.entries(order.mealTypeAmounts as Record<string, any>) : [];
    mealMap
      .sort(([, a], [, b]) => `${a?.date || ''} ${a?.time || ''}`.localeCompare(`${b?.date || ''} ${b?.time || ''}`))
      .forEach(([id, s]) => {
        const type = String(s?.menuType || '').toLowerCase();
        const sessionItems = items.filter((i) => {
          if (used.has(i)) return false;
          const mt = String(i.mealType || '');
          return mt === id || (!!type && mt.toLowerCase() === type);
        });
        sessionItems.forEach((i) => used.add(i));
        const plates = num(s?.numberOfPlates) || num(s?.numberOfMembers);
        list.push({
          key: id,
          kind: 'session',
          title: sessionLabel(s?.menuType),
          date: [formatShortDate(s?.date), s?.time].filter(Boolean).join(' · ') || undefined,
          guests:
            s?.pricingMethod === 'plate-based' && plates > 0 && num(s?.platePrice) > 0
              ? `${plates} plates × ${formatINR(s.platePrice)}`
              : num(s?.numberOfMembers) > 0
              ? `${num(s.numberOfMembers)} guests`
              : undefined,
          count: sessionItems.length,
          amount: num(s?.amount),
        });
      });

    const stalls: any[] = Array.isArray(order.stalls) ? order.stalls : [];
    stalls.forEach((st, idx) => {
      const stallItems = items.filter((i) => !used.has(i) && st?.id && i.mealType === st.id);
      stallItems.forEach((i) => used.add(i));
      list.push({
        key: st?.id || `stall-${idx}`,
        kind: 'stall',
        title: st?.category ? `${titleCase(String(st.category))} stall` : 'Stall',
        date: [formatShortDate(st?.date), st?.time].filter(Boolean).join(' · ') || undefined,
        count: stallItems.length,
        amount: num(st?.cost) || num(st?.manualAmount),
      });
    });

    return list;
  }, [order]);

  const breakdownRows = useMemo(() => {
    const foodTotal = sessions.filter((s) => s.kind === 'session').reduce((sum, s) => sum + s.amount, 0);
    const stallTotal = sessions.filter((s) => s.kind === 'stall').reduce((sum, s) => sum + s.amount, 0);
    const rows: { label: string; value: number; negative?: boolean }[] = [
      { label: 'Food & catering sessions', value: foodTotal },
      { label: 'Live stalls', value: stallTotal },
      { label: 'Transport charges', value: num(order?.transportCost) },
      { label: 'Service charges', value: num(order?.serviceCost) },
      { label: 'Water bottles', value: num(order?.waterBottlesCost) },
      { label: 'Discount', value: num(order?.discount), negative: true },
    ];
    return rows.filter((r) => r.value > 0);
  }, [sessions, order]);

  const payments = useMemo(() => {
    const history = bill?.paymentHistory ?? order?.bill?.paymentHistory;
    if (!Array.isArray(history)) return [];
    return history
      .filter((p: any) => num(p?.amount) > 0)
      .sort((a: any, b: any) => {
        const ta = new Date(a?.date || 0).getTime();
        const tb = new Date(b?.date || 0).getTime();
        const na = isNaN(ta) ? 0 : ta;
        const nb = isNaN(tb) ? 0 : tb;
        return nb - na;
      });
  }, [bill?.paymentHistory, order?.bill?.paymentHistory]);

  const totalItemCount = Array.isArray(order?.items) ? order.items.length : 0;

  /* ---------------- Actions ---------------- */

  const callCustomer = useCallback(() => {
    const digits = phone.replace(/[^\d+]/g, '');
    if (!digits) return;
    Linking.openURL(`tel:${digits}`).catch(() => showToast('Could not open the dialer', 'error'));
  }, [phone, showToast]);

  const sendWhatsAppReminder = useCallback(() => {
    const digits = phone.replace(/\D/g, '');
    if (!digits) {
      showToast('No phone number for this customer', 'error');
      return;
    }
    const stripped = digits.length === 11 && digits.startsWith('0') ? digits.slice(1) : digits;
    const intl = stripped.length === 10 ? `91${stripped}` : stripped;
    const message = [
      `Namaste ${customerName} garu,`,
      '',
      `Greetings from *Srivatsasa & Koundinya Caterers* (Pure Vegetarian · Estd. 1989).`,
      '',
      `Here is the payment summary for Bill *#${shortId(bill?.id)}*${order?.eventName ? ` (${order.eventName})` : ''}:`,
      eventDate ? `• Event Date: ${formatLongDate(eventDate)}` : null,
      `• Bill Total: ${formatINR(total)}`,
      `• Paid: ${formatINR(paid)}`,
      due > 0 ? `• *Balance Due: ${formatINR(due)}*` : `• Status: Fully Paid ✓`,
      '',
      due > 0 ? `Kindly clear the pending balance at your convenience. Thank you!` : `Thank you for your patronage!`,
      `📞 9866525102, 9390015302`,
    ]
      .filter((l) => l !== null)
      .join('\n');

    Linking.openURL(`https://wa.me/${intl}?text=${encodeURIComponent(message)}`).catch(() =>
      showToast('Could not open WhatsApp', 'error')
    );
  }, [phone, customerName, bill?.id, order?.eventName, eventDate, total, paid, due, showToast]);

  const sharePdf = useCallback(async () => {
    if (!order) {
      showToast('Order details are still loading. Try again.', 'error');
      return;
    }
    if (sharing) return;
    setSharing(true);
    try {
      await shareOrderPdf(order, 'bill', false, bill);
    } finally {
      setSharing(false);
    }
  }, [order, bill, sharing, showToast]);

  const openOrderDetail = useCallback(() => {
    if (order) {
      navigation.navigate('OrderDetail', { order, orderId: order.id });
    } else if (orderId) {
      navigation.navigate('OrderDetail', { orderId });
    } else {
      showToast('Linked order not available', 'error');
    }
  }, [order, orderId, navigation, showToast]);

  const toggleSessions = useCallback(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSessionsOpen((v) => !v);
  }, []);

  /* ---------------- Loading / error ---------------- */

  if (!bill) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Bill" onBack={goBack} />
        {isBillLoading ? (
          <View style={styles.content}>
            {[0, 1, 2].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </View>
        ) : (
          <EmptyState
            icon={AlertTriangle}
            title={isBillError ? "Couldn't load this bill" : 'Bill not found'}
            message={isBillError ? 'Check your connection and try again.' : 'It may have been removed.'}
            actionLabel={billId ? 'Retry' : 'Go back'}
            onAction={billId ? () => refetchBill() : goBack}
          />
        )}
      </View>
    );
  }

  const statusTone =
    status === 'PAID'
      ? { label: 'PAID', bg: 'rgba(126, 232, 189, 0.16)', border: 'rgba(126, 232, 189, 0.48)', color: '#9EF0CD' }
      : status === 'PARTIAL'
      ? { label: 'PARTIAL', bg: 'rgba(246, 211, 124, 0.18)', border: 'rgba(246, 211, 124, 0.52)', color: '#F7DC91' }
      : { label: 'UNPAID', bg: 'rgba(255, 196, 196, 0.18)', border: 'rgba(255, 196, 196, 0.52)', color: '#FFD0D0' };

  const progressColor = status === 'PAID' ? '#7EE8BD' : '#DFB24D';

  const agingBanner =
    due > 0 && daysDelta !== null
      ? daysDelta > 0
        ? {
            text: `Overdue by ${daysDelta} ${daysDelta === 1 ? 'day' : 'days'}`,
            sub: 'Follow up for settlement',
            tone: daysDelta >= 30 ? 'danger' : 'warn',
          }
        : daysDelta === 0
        ? {
            text: 'Event is today · Balance due',
            sub: 'Collect balance after service',
            tone: 'warn',
          }
        : {
            text: `Event in ${Math.abs(daysDelta)} ${Math.abs(daysDelta) === 1 ? 'day' : 'days'}`,
            sub: paid > 0 ? 'Advance received · Balance pending' : 'Awaiting advance payment',
            tone: 'gold',
          }
      : null;

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={`Bill #${shortId(bill.id)}`}
        subtitle={
          order?.id
            ? `Order #${shortId(order.id)} · ${formatShortDate(bill.createdAt || eventDate)}`
            : `Issued ${formatShortDate(bill.createdAt || eventDate)}`
        }
        onBack={goBack}
        right={
          <View style={styles.headerActions}>
            {sharing ? (
              <View style={styles.headerSpinner}>
                <ActivityIndicator size="small" color={Colors.primary} />
              </View>
            ) : (
              <IconButton icon={Share2} onPress={sharePdf} accessibilityLabel="Share bill PDF" />
            )}
            {!!phone && (
              <IconButton icon={MessageCircle} color={Colors.primary} onPress={sendWhatsAppReminder} accessibilityLabel="Send WhatsApp summary" />
            )}
          </View>
        }
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />
        }
      >
        {/* ---------- Royal Crimson-Maroon Hero Bill Card ---------- */}
        <View style={styles.heroCard}>
          <LinearGradient colors={['#DFB24D', '#F5E0B0', '#C48D24']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.heroTopTrim} />
          <LinearGradient colors={Gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroInner}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroBadgeGroup}>
                <View style={[styles.heroStatusPill, { backgroundColor: statusTone.bg, borderColor: statusTone.border }]}>
                  <View style={[styles.heroStatusDot, { backgroundColor: statusTone.color }]} />
                  <Text style={[styles.heroStatusText, { color: statusTone.color }]}>{statusTone.label}</Text>
                </View>
                <View style={styles.heroTypePill}>
                  <Receipt size={11} color="#F3DFB0" strokeWidth={2.2} />
                  <Text style={styles.heroTypeText}>CATERING BILL</Text>
                </View>
              </View>
              <Text style={styles.heroPctText}>{`${Math.round(pct * 100)}% collected`}</Text>
            </View>

            <Text style={styles.heroCustomer} numberOfLines={2}>
              {customerName}
            </Text>
            <Text style={styles.heroSub} numberOfLines={2}>
              {[order?.eventName, formatLongDate(eventDate), num(order?.numberOfMembers) > 0 ? `${num(order.numberOfMembers)} guests` : null]
                .filter(Boolean)
                .join('  ·  ') || 'Srivatsasa & Koundinya Caterers'}
            </Text>

            <Text style={styles.heroAmountLabel}>INVOICE TOTAL</Text>
            <Text style={styles.heroAmount} numberOfLines={1} adjustsFontSizeToFit>
              {formatINR(total)}
            </Text>

            <View style={styles.heroTrack}>
              <View style={[styles.heroTrackFill, { width: `${pct * 100}%`, backgroundColor: progressColor }]} />
            </View>

            <View style={styles.heroSplit}>
              <View style={styles.heroSplitCell}>
                <Text style={styles.heroSplitLabel}>PAID</Text>
                <Text style={[styles.heroSplitValue, { color: '#9EF0CD' }]} numberOfLines={1} adjustsFontSizeToFit>
                  {formatINR(paid)}
                </Text>
              </View>
              <View style={styles.heroSplitDivider} />
              <View style={styles.heroSplitCell}>
                <Text style={styles.heroSplitLabel}>BALANCE DUE</Text>
                <Text
                  style={[styles.heroSplitValue, { color: due > 0 ? '#F6D37C' : '#9EF0CD' }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {due > 0 ? formatINR(due) : 'Settled'}
                </Text>
              </View>
              <View style={styles.heroSplitDivider} />
              <View style={styles.heroSplitCell}>
                <Text style={styles.heroSplitLabel}>PAYMENTS</Text>
                <Text style={styles.heroSplitValue}>{payments.length}</Text>
              </View>
            </View>
          </LinearGradient>
        </View>

        {/* ---------- Due / Aging Notice ---------- */}
        {agingBanner && (
          <View
            style={[
              styles.agingCard,
              agingBanner.tone === 'danger' && { backgroundColor: '#FDF0F1', borderColor: '#E5B4B9' },
              agingBanner.tone === 'warn' && { backgroundColor: '#FDF5E4', borderColor: '#DFC17D' },
            ]}
          >
            <View style={styles.agingLeft}>
              <Clock size={16} color={agingBanner.tone === 'danger' ? Colors.error : Colors.primary} strokeWidth={2.2} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.agingTitle, agingBanner.tone === 'danger' && { color: Colors.error }]}>
                  {agingBanner.text}
                </Text>
                <Text style={styles.agingSub}>{agingBanner.sub}</Text>
              </View>
            </View>
            {!!phone && (
              <Pressable
                onPress={sendWhatsAppReminder}
                style={({ pressed }) => [styles.remindBtn, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityLabel="Remind on WhatsApp"
              >
                <MessageCircle size={13} color="#FFF7E4" strokeWidth={2.2} />
                <Text style={styles.remindBtnText}>Remind</Text>
              </Pressable>
            )}
          </View>
        )}

        {/* ---------- Customer ---------- */}
        <SectionHeading title="Customer" />
        <View style={styles.parchmentCard}>
          <View style={styles.customerRow}>
            <Avatar name={customerName} size={46} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.customerName} numberOfLines={1}>
                {customerName}
              </Text>
              {phone ? (
                <Pressable onPress={callCustomer} hitSlop={6}>
                  <Text style={styles.phoneLink}>{phone}</Text>
                </Pressable>
              ) : (
                <Text style={styles.customerMeta}>No phone number saved</Text>
              )}
            </View>
            {!!phone && (
              <View style={styles.customerActions}>
                <IconButton icon={Phone} color={Colors.success} onPress={callCustomer} accessibilityLabel="Call customer" />
                <IconButton
                  icon={MessageCircle}
                  color={Colors.primary}
                  onPress={sendWhatsAppReminder}
                  accessibilityLabel="WhatsApp customer"
                />
              </View>
            )}
          </View>
          {(!!customer?.email || !!venue) && (
            <View style={styles.customerExtra}>
              {!!customer?.email && (
                <View style={styles.factRow}>
                  <Mail size={14} color={Colors.secondary} strokeWidth={2} />
                  <Text style={styles.factText}>{customer.email}</Text>
                </View>
              )}
              {!!venue && (
                <View style={styles.factRow}>
                  <MapPin size={14} color={Colors.secondary} strokeWidth={2} />
                  <Text style={styles.factText}>{venue}</Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* ---------- Bill Breakdown ---------- */}
        <SectionHeading title="Bill breakdown" />
        <View style={styles.parchmentCard}>
          {breakdownRows.length > 0 ? (
            <>
              {breakdownRows.map((row) => (
                <View key={row.label} style={styles.lineRow}>
                  <View style={styles.lineDiamond} />
                  <Text style={styles.lineLabel}>{row.label}</Text>
                  <Text style={[styles.lineValue, row.negative && { color: Colors.success }]}>
                    {row.negative ? '− ' : ''}
                    {formatINR(row.value)}
                  </Text>
                </View>
              ))}
            </>
          ) : (
            <View style={styles.lineRow}>
              <View style={styles.lineDiamond} />
              <Text style={styles.lineLabel}>Catering invoice total</Text>
              <Text style={styles.lineValue}>{formatINR(total)}</Text>
            </View>
          )}

          <View style={styles.totalDivider} />
          <View style={styles.lineRow}>
            <Text style={styles.totalLabel}>Grand total</Text>
            <Text style={styles.totalValue}>{formatINR(total)}</Text>
          </View>
          <View style={styles.lineRow}>
            <Text style={styles.paidRowLabel}>Paid to date</Text>
            <Text style={[styles.paidRowValue, { color: Colors.success }]}>− {formatINR(paid)}</Text>
          </View>

          <View style={[styles.balanceStrip, due === 0 && styles.balanceStripPaid]}>
            <View style={styles.balanceLeft}>
              {due === 0 ? (
                <CheckCircle2 size={16} color={Colors.success} strokeWidth={2.3} />
              ) : (
                <Wallet size={16} color={Colors.primary} strokeWidth={2.2} />
              )}
              <Text style={[styles.balanceLabel, due === 0 && { color: Colors.success }]}>
                {due === 0 ? 'Fully settled' : 'Balance due'}
              </Text>
            </View>
            <Text style={[styles.balanceValue, due === 0 && { color: Colors.success }]}>
              {due === 0 ? '₹0' : formatINR(due)}
            </Text>
          </View>
        </View>

        {/* ---------- Payment History ---------- */}
        <SectionHeading title="Payment history" count={payments.length} />
        <View style={styles.parchmentCard}>
          {payments.length === 0 ? (
            <View style={styles.emptyBlock}>
              <History size={18} color={Colors.textTertiary} strokeWidth={2} />
              <Text style={styles.emptyBlockText}>No payments recorded against this bill yet.</Text>
            </View>
          ) : (
            payments.map((p: any, idx: number) => {
              const isLast = idx === payments.length - 1;
              return (
                <View key={p.id || idx} style={styles.payItem}>
                  <View style={styles.timelineCol}>
                    <View style={styles.timelineDot} />
                    {!isLast && <View style={styles.timelineLine} />}
                  </View>
                  <View style={[styles.payBody, !isLast && styles.payBodyBorder]}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.payDate}>{formatDateTime(p.date) || 'Payment recorded'}</Text>
                      <View style={styles.payMetaRow}>
                        {!!p.method && (
                          <View style={styles.payTag}>
                            <Text style={styles.payTagText}>{titleCase(String(p.method))}</Text>
                          </View>
                        )}
                        {!!p.source && (
                          <View style={[styles.payTag, { backgroundColor: Colors.accentLight, borderColor: Colors.borderGold }]}>
                            <Text style={[styles.payTagText, { color: Colors.primaryDark }]}>
                              {titleCase(String(p.source))}
                            </Text>
                          </View>
                        )}
                      </View>
                      {!!p.notes && <Text style={styles.payNote}>{p.notes}</Text>}
                    </View>
                    <Text style={styles.payAmount}>+{formatINR(p.amount)}</Text>
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* ---------- Linked Order & Sessions Overview ---------- */}
        {(sessions.length > 0 || !!orderId) && (
          <>
            <SectionHeading title="Linked order & sessions" count={totalItemCount > 0 ? totalItemCount : undefined} suffix={totalItemCount === 1 ? 'dish' : 'dishes'} />
            <View style={styles.sessionsShell}>
              <Pressable
                onPress={toggleSessions}
                style={({ pressed }) => [pressed && { opacity: 0.94 }]}
                accessibilityRole="button"
              >
                <LinearGradient
                  colors={Gradients.brand}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.sessionsHeader}
                >
                  <View style={styles.sessionsIconWell}>
                    <UtensilsCrossed size={16} color="#F6D992" strokeWidth={2.1} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.sessionsTitle} numberOfLines={1}>
                      {order?.eventName || (order?.id ? `Order #${shortId(order.id)}` : 'Order details')}
                    </Text>
                    <Text style={styles.sessionsSub} numberOfLines={1}>
                      {[
                        sessions.length > 0 ? `${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'}` : null,
                        totalItemCount > 0 ? `${totalItemCount} dishes` : null,
                        formatShortDate(eventDate),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <View style={styles.sessionsChevron}>
                    {sessionsOpen ? (
                      <ChevronUp size={15} color="#F6D992" strokeWidth={2.3} />
                    ) : (
                      <ChevronDown size={15} color="#F6D992" strokeWidth={2.3} />
                    )}
                  </View>
                </LinearGradient>
                <LinearGradient
                  colors={['#C48D24', '#F3DFB0', '#C48D24']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.goldRule}
                />
              </Pressable>

              {sessionsOpen && (
                <View style={styles.sessionsBody}>
                  {sessions.map((s, idx) => (
                    <View key={s.key} style={[styles.sessionRow, idx > 0 && styles.sessionRowDivider]}>
                      <View style={[styles.sessionMiniIcon, s.kind === 'stall' && { backgroundColor: Colors.accentLight, borderColor: Colors.borderGold }]}>
                        {s.kind === 'stall' ? (
                          <Store size={14} color={Colors.secondary} strokeWidth={2.2} />
                        ) : (
                          <UtensilsCrossed size={14} color={Colors.primary} strokeWidth={2.2} />
                        )}
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.sessionRowTitle}>{s.title}</Text>
                          {s.count > 0 && (
                            <View style={styles.miniCountChip}>
                              <Text style={styles.miniCountText}>{`${s.count} dishes`}</Text>
                            </View>
                          )}
                        </View>
                        {(!!s.date || !!s.guests) && (
                          <View style={styles.sessionRowMeta}>
                            {!!s.date && (
                              <View style={styles.metaInline}>
                                <CalendarDays size={11} color={Colors.textTertiary} strokeWidth={2} />
                                <Text style={styles.sessionRowMetaText}>{s.date}</Text>
                              </View>
                            )}
                            {!!s.guests && (
                              <View style={styles.metaInline}>
                                <Users size={11} color={Colors.textTertiary} strokeWidth={2} />
                                <Text style={styles.sessionRowMetaText}>{s.guests}</Text>
                              </View>
                            )}
                          </View>
                        )}
                      </View>
                      {s.amount > 0 && <Text style={styles.sessionRowAmount}>{formatINR(s.amount)}</Text>}
                    </View>
                  ))}

                  <Pressable
                    onPress={openOrderDetail}
                    style={({ pressed }) => [styles.viewOrderBtn, pressed && { opacity: 0.8 }]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.viewOrderBtnText}>View full order & menu</Text>
                    <ArrowUpRight size={15} color={Colors.primary} strokeWidth={2.4} />
                  </Pressable>
                </View>
              )}
            </View>
          </>
        )}

        <View style={styles.ornamentFooter}>
          <View style={styles.ornamentLine} />
          <Text style={styles.ornamentCaption}>SRIVATSASA & KOUNDINYA · ESTD. 1989</Text>
          <View style={styles.ornamentLine} />
        </View>
      </ScrollView>

      {/* ---------- Sticky Action Bar ---------- */}
      <View style={[styles.actionBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Button
          title="Share PDF"
          icon={Download}
          variant="secondary"
          onPress={sharePdf}
          loading={sharing}
          style={{ flex: 1 }}
        />
        <Button
          title={due > 0 && phone ? 'WhatsApp reminder' : 'View full order'}
          icon={due > 0 && phone ? MessageCircle : ArrowUpRight}
          onPress={due > 0 && phone ? sendWhatsAppReminder : openOrderDetail}
          style={{ flex: 1.45 }}
        />
      </View>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Sub-components                                                     */
/* ------------------------------------------------------------------ */

const SectionHeading = ({ title, count, suffix }: { title: string; count?: number; suffix?: string }) => (
  <View style={styles.sectionHead}>
    <View style={styles.sectionDiamond} />
    <Text style={styles.sectionTitle}>{title}</Text>
    {count !== undefined && count > 0 && (
      <View style={styles.sectionCountPill}>
        <Text style={styles.sectionCountText}>{suffix ? `${count} ${suffix}` : count}</Text>
      </View>
    )}
    <View style={styles.sectionHairline} />
  </View>
);

/* ------------------------------------------------------------------ */
/* Styles                                                             */
/* ------------------------------------------------------------------ */

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.screen, paddingBottom: 32 },

  headerActions: { flexDirection: 'row', gap: 8 },
  headerSpinner: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },

  // Hero Royal Maroon Bill Card
  heroCard: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: '#DFC17D',
    overflow: 'hidden',
    backgroundColor: Colors.primaryDark,
  },
  heroTopTrim: { height: 2.5, width: '100%' },
  heroInner: { paddingHorizontal: 18, paddingTop: 15, paddingBottom: 17 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroBadgeGroup: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  heroStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  heroStatusDot: { width: 5, height: 5, borderRadius: 2.5 },
  heroStatusText: { fontFamily: Fonts.bold, fontSize: 10, letterSpacing: 0.7 },
  heroTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 249, 236, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(243, 223, 176, 0.3)',
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  heroTypeText: { fontFamily: Fonts.semiBold, fontSize: 9.5, letterSpacing: 0.65, color: '#F5E4BE' },
  heroPctText: { fontFamily: Fonts.semiBold, fontSize: 11, color: '#F1D9A2', ...TabularNums },

  heroCustomer: { fontFamily: Fonts.bold, fontSize: 21, letterSpacing: -0.35, color: '#FFF9EC', marginTop: 14 },
  heroSub: { fontFamily: Fonts.medium, fontSize: 12.5, color: '#EDD9BC', marginTop: 3 },

  heroAmountLabel: {
    fontFamily: Fonts.bold,
    fontSize: 10,
    letterSpacing: 1.0,
    color: '#DFC17D',
    marginTop: 16,
  },
  heroAmount: {
    fontFamily: Fonts.bold,
    fontSize: 34,
    letterSpacing: -0.8,
    color: '#F6D992',
    marginTop: 2,
    ...TabularNums,
  },
  heroTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 249, 236, 0.16)',
    marginTop: 12,
    overflow: 'hidden',
  },
  heroTrackFill: { height: '100%', borderRadius: 3 },

  heroSplit: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 15,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: 'rgba(243, 223, 176, 0.2)',
  },
  heroSplitCell: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  heroSplitLabel: { fontFamily: Fonts.bold, fontSize: 9.5, letterSpacing: 0.75, color: '#DFC89A' },
  heroSplitValue: { fontFamily: Fonts.bold, fontSize: 16, color: '#FFF9EC', marginTop: 3, ...TabularNums },
  heroSplitDivider: { width: 1, height: 28, backgroundColor: 'rgba(243, 223, 176, 0.2)' },

  // Aging Alert Strip
  agingCard: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#FBF3DE',
    borderWidth: 1,
    borderColor: '#DFC17D',
    borderRadius: Radii.lg,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  agingLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  agingTitle: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.primaryDark },
  agingSub: { fontFamily: Fonts.medium, fontSize: 11.5, color: Colors.textSecondary, marginTop: 1 },
  remindBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primaryDark,
    borderWidth: 1,
    borderColor: Colors.secondary,
    borderRadius: Radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  remindBtnText: { fontFamily: Fonts.bold, fontSize: 11.5, color: '#FFF7E4' },

  // Heritage section heading
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22, marginBottom: 10, paddingHorizontal: 2 },
  sectionDiamond: { width: 6, height: 6, backgroundColor: Colors.secondary, transform: [{ rotate: '45deg' }] },
  sectionTitle: {
    fontFamily: Fonts.bold,
    fontSize: 11,
    letterSpacing: 1.0,
    color: Colors.primary,
    textTransform: 'uppercase',
  },
  sectionCountPill: {
    backgroundColor: Colors.accentLight,
    borderWidth: 1,
    borderColor: Colors.borderGold,
    borderRadius: Radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 1.5,
  },
  sectionCountText: { fontFamily: Fonts.bold, fontSize: 10, color: Colors.primaryDark, ...TabularNums },
  sectionHairline: { flex: 1, height: 1, backgroundColor: '#E5D5B6' },

  // Parchment Card
  parchmentCard: {
    backgroundColor: '#FFFCF5',
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: '#DFC17D',
    padding: 15,
  },

  // Customer
  customerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  customerName: { fontFamily: Fonts.bold, fontSize: 15.5, color: Colors.text },
  customerMeta: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.textTertiary, marginTop: 2 },
  phoneLink: { fontFamily: Fonts.semiBold, fontSize: 13.5, color: Colors.primary, marginTop: 2, ...TabularNums },
  customerActions: { flexDirection: 'row', gap: 6 },
  customerExtra: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#EFE4CE', gap: 8 },
  factRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  factText: { flex: 1, fontFamily: Fonts.medium, fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },

  // Breakdown
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 7 },
  lineDiamond: { width: 4.5, height: 4.5, backgroundColor: Colors.secondary, transform: [{ rotate: '45deg' }] },
  lineLabel: { flex: 1, fontFamily: Fonts.medium, fontSize: 13.5, color: Colors.textSecondary },
  lineValue: { fontFamily: Fonts.bold, fontSize: 13.5, color: Colors.text, ...TabularNums },
  totalDivider: { height: 1, backgroundColor: '#E2D0AB', marginVertical: 7 },
  totalLabel: { flex: 1, fontFamily: Fonts.bold, fontSize: 15, color: Colors.text },
  totalValue: { fontFamily: Fonts.bold, fontSize: 16, color: Colors.primary, ...TabularNums },
  paidRowLabel: { flex: 1, fontFamily: Fonts.medium, fontSize: 13.5, color: Colors.textSecondary },
  paidRowValue: { fontFamily: Fonts.bold, fontSize: 13.5, ...TabularNums },

  balanceStrip: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FAF2E1',
    borderWidth: 1,
    borderColor: '#DFC17D',
    borderRadius: Radii.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  balanceStripPaid: { backgroundColor: Colors.successLight, borderColor: '#B3DFC9' },
  balanceLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  balanceLabel: { fontFamily: Fonts.bold, fontSize: 13.5, color: Colors.primaryDark },
  balanceValue: { fontFamily: Fonts.bold, fontSize: 17, color: Colors.primary, ...TabularNums },

  // Payments Timeline
  emptyBlock: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8 },
  emptyBlockText: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.textTertiary },
  payItem: { flexDirection: 'row', gap: 11 },
  timelineCol: { alignItems: 'center', width: 12, paddingTop: 6 },
  timelineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.secondary, borderWidth: 1.5, borderColor: '#FFF8E6' },
  timelineLine: { flex: 1, width: 1.5, backgroundColor: '#E5D3AF', marginTop: 4 },
  payBody: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingBottom: 12 },
  payBodyBorder: { borderBottomWidth: 1, borderBottomColor: '#EFE4CE', marginBottom: 12 },
  payDate: { fontFamily: Fonts.semiBold, fontSize: 13.5, color: Colors.text },
  payMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 5 },
  payTag: {
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.xs,
    paddingHorizontal: 6.5,
    paddingVertical: 2,
  },
  payTagText: { fontFamily: Fonts.semiBold, fontSize: 10.5, color: Colors.textSecondary },
  payNote: { fontFamily: Fonts.regular, fontSize: 11.5, color: Colors.textTertiary, marginTop: 4 },
  payAmount: { fontFamily: Fonts.bold, fontSize: 14.5, color: Colors.success, ...TabularNums },

  // Linked Order & Sessions
  sessionsShell: {
    backgroundColor: '#FFFCF5',
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: '#DFC17D',
    overflow: 'hidden',
  },
  sessionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  sessionsIconWell: {
    width: 36,
    height: 36,
    borderRadius: Radii.md,
    backgroundColor: 'rgba(223, 178, 77, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(243, 223, 176, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionsTitle: { fontFamily: Fonts.bold, fontSize: 15.5, color: '#FFF9EC' },
  sessionsSub: { fontFamily: Fonts.medium, fontSize: 11.5, color: '#EDD9BC', marginTop: 2 },
  sessionsChevron: {
    width: 26,
    height: 26,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255, 249, 236, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(243, 223, 176, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goldRule: { height: 2, width: '100%' },
  sessionsBody: { padding: 14 },
  sessionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  sessionRowDivider: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#EFE4CE' },
  sessionMiniIcon: {
    width: 30,
    height: 30,
    borderRadius: Radii.sm,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  sessionRowTitle: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text },
  miniCountChip: {
    backgroundColor: '#FAF3E5',
    borderWidth: 1,
    borderColor: '#E4D2AF',
    borderRadius: Radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 1.5,
  },
  miniCountText: { fontFamily: Fonts.semiBold, fontSize: 10, color: Colors.primaryDark, ...TabularNums },
  sessionRowMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  metaInline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sessionRowMetaText: { fontFamily: Fonts.medium, fontSize: 11.5, color: Colors.textSecondary },
  sessionRowAmount: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.primary, ...TabularNums },

  viewOrderBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FAF2E1',
    borderWidth: 1,
    borderColor: '#DFC17D',
    borderRadius: Radii.md,
    paddingVertical: 11,
  },
  viewOrderBtnText: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.primary },

  // Footer Ornament
  ornamentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 22,
    marginBottom: 4,
  },
  ornamentLine: { flex: 1, height: 1, backgroundColor: '#DFC17D' },
  ornamentCaption: { fontFamily: Fonts.bold, fontSize: 9.5, letterSpacing: 1.0, color: Colors.textTertiary },

  // Sticky bar
  actionBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: Spacing.screen,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: '#FFFDF9',
    borderTopWidth: 1,
    borderTopColor: '#E6DAC4',
  },
});

export default BillDetailScreen;
