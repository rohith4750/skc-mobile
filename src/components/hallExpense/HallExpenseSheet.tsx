import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { CalendarDays, ChevronDown, Ruler, Store, Check, PenLine } from 'lucide-react-native';
import { Colors, Radii, Spacing, Typography } from '../../theme/colors';
import { Button, PressableScale, SearchBar, formatINR } from '../ui';
import { Field, OptionRow, Segmented, Sheet } from '../expenses/FormControls';
import { useToast } from '../Toast';
import { useCreateExpenseMutation } from '../../services/adminApi';
import { useGetOrdersQuery } from '../../services/orderApi';
import {
  EventOption,
  HALL_CATEGORY,
  HALL_ITEMS,
  buildEventGroups,
  searchEvents,
  toEventOption,
} from './hallExpenseUtils';

export type HallExpenseSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** Pre-selects this event (order id). */
  initialOrderId?: string;
  /** Called after every successful save. */
  onSaved?: () => void;
};

type PayMode = 'paid' | 'later';

const PAY_OPTIONS: { value: PayMode; label: string; color?: string }[] = [
  { value: 'paid', label: 'Paid', color: Colors.success },
  { value: 'later', label: 'Pay later', color: Colors.warning },
];

/** Keeps digits and a single decimal point. */
const cleanAmount = (text: string) => {
  const s = text.replace(/[^0-9.]/g, '');
  const [whole, ...rest] = s.split('.');
  return rest.length ? `${whole}.${rest.join('').slice(0, 2)}` : whole;
};

/**
 * Fast "log a hall purchase" sheet: pick the event, tap an item, type the amount, save.
 * After a save the form clears but the event stays selected so the next item is a few taps.
 */
export const HallExpenseSheet = ({ visible, onClose, initialOrderId, onSaved }: HallExpenseSheetProps) => {
  const { showToast } = useToast();
  const { data: orders = [], isLoading: ordersLoading } = useGetOrdersQuery();
  const [createExpense, { isLoading: saving }] = useCreateExpenseMutation();

  const [orderId, setOrderId] = useState('');
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState('');
  const [itemId, setItemId] = useState('');
  const [otherText, setOtherText] = useState('');
  const [quantity, setQuantity] = useState('');
  const [amount, setAmount] = useState('');
  const [vendor, setVendor] = useState('');
  const [payMode, setPayMode] = useState<PayMode>('paid');
  const [logged, setLogged] = useState({ count: 0, total: 0 });
  const autoPicked = useRef(false);

  const groups = useMemo(() => buildEventGroups(orders as any[]), [orders]);
  const results = useMemo(() => searchEvents(orders as any[], search), [orders, search]);
  const selectedOrder = useMemo(() => (orders as any[]).find((o) => o?.id === orderId), [orders, orderId]);
  const selected: EventOption | null = selectedOrder ? toEventOption(selectedOrder) : null;

  const resetItem = () => {
    setItemId('');
    setOtherText('');
    setQuantity('');
    setAmount('');
    setVendor('');
    setPayMode('paid');
  };

  // Fresh form on every open.
  useEffect(() => {
    if (!visible) {
      autoPicked.current = false;
      return;
    }
    resetItem();
    setOrderId(initialOrderId || '');
    setPicking(false);
    setSearch('');
    setLogged({ count: 0, total: 0 });
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Default event: initialOrderId, else today's event if exactly one, else ask. Waits for orders.
  useEffect(() => {
    if (!visible || autoPicked.current) return;
    if (initialOrderId) {
      autoPicked.current = true;
      setOrderId(initialOrderId);
      setPicking(false);
      return;
    }
    if (ordersLoading) return;
    autoPicked.current = true;
    const only = groups.today.length === 1 ? groups.today[0].id : '';
    setOrderId(only);
    setPicking(!only);
  }, [visible, initialOrderId, ordersLoading, groups]);

  const item = HALL_ITEMS.find((i) => i.id === itemId);
  const description = item ? (item.id === 'other' ? otherText.trim() : item.label) : '';
  const amountNum = Number(amount);

  const pickEvent = (id: string) => {
    setOrderId(id);
    setPicking(false);
    setSearch('');
  };

  const handleSave = async () => {
    if (!orderId) {
      setPicking(true);
      showToast('Pick the event first', 'error');
      return;
    }
    if (!description) {
      showToast(item?.id === 'other' ? 'Type what you bought' : 'Tap what you bought', 'error');
      return;
    }
    if (!isFinite(amountNum) || amountNum <= 0) {
      showToast('Enter the amount', 'error');
      return;
    }
    const paid = payMode === 'paid';
    const payload = {
      orderId,
      category: HALL_CATEGORY,
      description,
      notes: quantity.trim() || undefined,
      recipient: vendor.trim() || undefined,
      amount: amountNum,
      paidAmount: paid ? amountNum : 0,
      paymentStatus: paid ? 'paid' : 'pending',
      paymentDate: new Date().toISOString(),
    };
    try {
      await createExpense(payload).unwrap();
      showToast(`${description} ${formatINR(amountNum)} logged`, 'success');
      setLogged((l) => ({ count: l.count + 1, total: l.total + amountNum }));
      resetItem();
      onSaved?.();
    } catch (err: any) {
      showToast(err?.data?.error || err?.data?.message || 'Could not save. Try again.', 'error');
    }
  };

  const subtitle = logged.count
    ? `${logged.count} ${logged.count === 1 ? 'item' : 'items'} logged · ${formatINR(logged.total)}`
    : 'Milk, ice, water cans… bought at the hall';

  /* ---------------- Event picker ---------------- */

  const renderOption = (o: EventOption) => (
    <OptionRow
      key={o.id}
      icon={CalendarDays}
      title={o.title}
      subtitle={o.subtitle}
      selected={o.id === orderId}
      onPress={() => pickEvent(o.id)}
    />
  );

  const picker = (
    <View>
      <SearchBar
        value={search}
        onChangeText={setSearch}
        placeholder="Search event, customer or #number"
        style={{ marginBottom: 12 }}
      />
      {ordersLoading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginVertical: 24 }} />
      ) : search.trim() ? (
        results.length ? (
          results.map(renderOption)
        ) : (
          <Text style={styles.muted}>No events match “{search.trim()}”.</Text>
        )
      ) : (
        <>
          <Text style={styles.groupLabel}>Today</Text>
          {groups.today.length ? groups.today.map(renderOption) : <Text style={styles.muted}>No events today.</Text>}
          {!!groups.upcoming.length && (
            <>
              <Text style={[styles.groupLabel, { marginTop: 12 }]}>Next 3 days</Text>
              {groups.upcoming.map(renderOption)}
            </>
          )}
          <Text style={[styles.muted, { marginTop: 8 }]}>Can't see it? Search above.</Text>
        </>
      )}
    </View>
  );

  /* ---------------- Form ---------------- */

  const form = (
    <View>
      <Pressable
        onPress={() => setPicking(true)}
        accessibilityRole="button"
        accessibilityLabel="Change event"
        style={({ pressed }) => [styles.eventCard, pressed && { opacity: 0.75 }]}
      >
        <View style={styles.eventIcon}>
          <CalendarDays size={18} color={Colors.primary} strokeWidth={2.2} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.eventTitle} numberOfLines={1}>
            {selected ? selected.title : ordersLoading ? 'Loading event…' : 'Linked event'}
          </Text>
          {!!selected && (
            <Text style={styles.eventSub} numberOfLines={1}>
              {selected.subtitle}
            </Text>
          )}
        </View>
        <View style={styles.changePill}>
          <Text style={styles.changeText}>Change</Text>
          <ChevronDown size={14} color={Colors.primary} strokeWidth={2.4} />
        </View>
      </Pressable>

      <Text style={styles.label}>What did you buy?</Text>
      <View style={styles.grid}>
        {HALL_ITEMS.map((i) => {
          const active = i.id === itemId;
          const Icon = i.icon;
          return (
            <PressableScale
              key={i.id}
              onPress={() => setItemId(active ? '' : i.id)}
              style={[styles.tile, active && styles.tileActive]}
              scaleTo={0.94}
              accessibilityLabel={i.label}
            >
              <View style={[styles.tileIcon, { backgroundColor: active ? Colors.white : i.bg }]}>
                <Icon size={22} color={active ? Colors.primary : i.color} strokeWidth={2.1} />
              </View>
              <Text style={[styles.tileText, active && styles.tileTextActive]} numberOfLines={2}>
                {i.label}
              </Text>
              {active && (
                <View style={styles.tileCheck}>
                  <Check size={11} color={Colors.white} strokeWidth={3.2} />
                </View>
              )}
            </PressableScale>
          );
        })}
      </View>

      {itemId === 'other' && (
        <Field
          label="Item"
          icon={PenLine}
          value={otherText}
          onChangeText={setOtherText}
          placeholder="e.g. Plates, lemons, coal"
          autoFocus
          returnKeyType="next"
        />
      )}

      <Field
        label="Amount"
        prefix="₹"
        value={amount}
        onChangeText={(t) => setAmount(cleanAmount(t))}
        placeholder="0"
        keyboardType="decimal-pad"
        inputStyle={styles.amountInput}
        accessibilityLabel="Amount in rupees"
      />

      <View style={styles.row}>
        <Field
          label="Quantity"
          icon={Ruler}
          value={quantity}
          onChangeText={setQuantity}
          placeholder="e.g. 20 L"
          style={{ flex: 1 }}
        />
        <Field
          label="Bought from"
          icon={Store}
          value={vendor}
          onChangeText={setVendor}
          placeholder="Shop (optional)"
          style={{ flex: 1.3 }}
        />
      </View>

      <Segmented options={PAY_OPTIONS} value={payMode} onChange={setPayMode} />
    </View>
  );

  const footer = picking ? (
    orderId ? (
      <Button title="Back to item" variant="secondary" onPress={() => setPicking(false)} />
    ) : undefined
  ) : (
    <View style={styles.footerRow}>
      <Button title="Done" variant="secondary" onPress={onClose} style={styles.doneBtn} />
      <Button
        title={amountNum > 0 ? `Save ${formatINR(amountNum)}` : 'Save'}
        onPress={handleSave}
        loading={saving}
        icon={Check}
        style={{ flex: 1 }}
      />
    </View>
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={picking ? 'Which event?' : 'Hall expense'}
      subtitle={picking ? 'Pick the event this was bought for' : subtitle}
      footer={footer}
    >
      {picking ? picker : form}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  groupLabel: { ...Typography.overline, color: Colors.textSecondary, marginBottom: 6, marginLeft: 4 },
  muted: { ...Typography.body, color: Colors.textTertiary, paddingHorizontal: 4, paddingVertical: 8 },
  label: { fontSize: 13, fontWeight: '700', color: Colors.text, marginBottom: 8 },

  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    padding: 10,
    borderRadius: Radii.lg,
    backgroundColor: Colors.primaryLight,
    marginBottom: 16,
  },
  eventIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eventTitle: { ...Typography.bodyBold, fontSize: 15, color: Colors.text },
  eventSub: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  changePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: Radii.pill,
    backgroundColor: Colors.white,
  },
  changeText: { fontSize: 12.5, fontWeight: '700', color: Colors.primary },

  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8, marginBottom: 16 },
  tile: {
    width: '31.5%',
    minHeight: 84,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    gap: 6,
  },
  tileActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  tileIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontSize: 12.5, fontWeight: '700', color: Colors.text, textAlign: 'center', lineHeight: 15 },
  tileTextActive: { color: Colors.primary },
  tileCheck: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  amountInput: { fontSize: 28, fontWeight: '800', paddingVertical: 8 },
  row: { flexDirection: 'row', gap: 10 },
  footerRow: { flexDirection: 'row', gap: 10 },
  doneBtn: { paddingHorizontal: Spacing.xl },
});

export default HallExpenseSheet;
