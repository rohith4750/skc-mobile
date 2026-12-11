import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Platform, Pressable, TextInput } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Calendar, ChevronDown, ChevronUp, Globe, Layers, Search, StickyNote, Trash2, User, X } from 'lucide-react-native';
import { Colors, Radii, Typography } from '../../theme/colors';
import { Button, Chip, formatINR } from '../ui';
import { Field, OptionRow, PickerButton, Segmented, Sheet } from './FormControls';
import {
  EXPENSE_CATEGORIES,
  PaymentStatus,
  categoryKey,
  getCategoryMeta,
  getOrderLabel,
  getOrderSubtitle,
  orderMatchesQuery,
  sortOrdersByProximity,
} from './expenseMeta';

export type ExpenseFormValues = {
  orderId: string;
  category: string;
  recipient: string;
  amount: string;
  paidAmount: string;
  paymentStatus: PaymentStatus;
  paymentDate: Date;
  description: string;
};

export const emptyExpenseForm = (orderId = ''): ExpenseFormValues => ({
  orderId,
  category: 'supervisor',
  recipient: '',
  amount: '',
  paidAmount: '',
  paymentStatus: 'paid',
  paymentDate: new Date(),
  description: '',
});

const STATUS_OPTIONS: { value: PaymentStatus; label: string; color: string }[] = [
  { value: 'paid', label: 'Paid', color: Colors.success },
  { value: 'partial', label: 'Partial', color: Colors.info },
  { value: 'pending', label: 'Pending', color: Colors.warning },
];

const MAX_EVENT_RESULTS = 8;

type Props = {
  visible: boolean;
  isEditing: boolean;
  initial: ExpenseFormValues;
  orders: any[];
  saving: boolean;
  deleting?: boolean;
  onClose: () => void;
  onSubmit: (values: ExpenseFormValues) => void;
  onDelete?: () => void;
};

const ExpenseFormSheet = ({ visible, isEditing, initial, orders, saving, deleting, onClose, onSubmit, onDelete }: Props) => {
  const [values, setValues] = useState<ExpenseFormValues>(initial);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [eventPickerOpen, setEventPickerOpen] = useState(false);
  const [eventQuery, setEventQuery] = useState('');

  // Reset the form every time the sheet opens (or is re-opened with different data).
  useEffect(() => {
    if (visible) {
      setValues(initial);
      setShowDatePicker(false);
      setEventPickerOpen(false);
      setEventQuery('');
    }
  }, [visible, initial]);

  const set = <K extends keyof ExpenseFormValues>(key: K, value: ExpenseFormValues[K]) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  // Keep any custom category (created on the web app) selectable so editing doesn't lose it.
  const categoryOptions = useMemo(() => {
    const key = categoryKey(values.category);
    const known = EXPENSE_CATEGORIES.some((c) => c.id === key);
    return known ? EXPENSE_CATEGORIES : [...EXPENSE_CATEGORIES, getCategoryMeta(values.category)];
  }, [values.category]);

  const sortedOrders = useMemo(() => sortOrdersByProximity(orders), [orders]);
  const eventMatches = useMemo(
    () => sortedOrders.filter((o) => orderMatchesQuery(o, eventQuery)),
    [sortedOrders, eventQuery]
  );
  const selectedOrder = useMemo(() => orders.find((o) => o.id === values.orderId), [orders, values.orderId]);
  const selectedOrderLabel = values.orderId ? (selectedOrder ? getOrderLabel(selectedOrder) : 'Linked event') : '';

  const amountNum = parseFloat(values.amount) || 0;
  const paidNum = parseFloat(values.paidAmount) || 0;
  const balance = Math.max(0, amountNum - paidNum);

  const dateLabel = values.paymentDate.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const pickEvent = (orderId: string) => {
    set('orderId', orderId);
    setEventPickerOpen(false);
    setEventQuery('');
  };

  const footer = (
    <View style={styles.footerRow}>
      {isEditing && onDelete && (
        <Button
          title="Delete"
          variant="danger"
          icon={Trash2}
          onPress={onDelete}
          loading={deleting}
          disabled={saving}
          style={{ flex: 1 }}
        />
      )}
      <Button
        title={isEditing ? 'Update expense' : 'Save expense'}
        onPress={() => onSubmit(values)}
        loading={saving}
        disabled={deleting}
        style={{ flex: isEditing && onDelete ? 1.6 : 1 }}
      />
    </View>
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={isEditing ? 'Edit expense' : 'Record expense'}
      subtitle={isEditing ? 'Update the details of this payment' : 'Log a payment for staff, vendors or supplies'}
      footer={footer}
    >
      {/* Amount */}
      <Field
        label="Total amount *"
        prefix="₹"
        value={values.amount}
        onChangeText={(t) => set('amount', t)}
        keyboardType="decimal-pad"
        placeholder="0"
        inputStyle={styles.amountInput}
        accessibilityLabel="Total amount"
      />

      {/* Category */}
      <Text style={styles.label}>Category *</Text>
      <View style={styles.chipWrap}>
        {categoryOptions.map((c) => (
          <Chip
            key={c.id}
            label={c.label}
            icon={c.icon}
            active={categoryKey(values.category) === c.id}
            onPress={() => set('category', categoryKey(values.category) === c.id ? values.category : c.id)}
          />
        ))}
      </View>

      {/* Payment status */}
      <Text style={styles.label}>Payment status</Text>
      <Segmented options={STATUS_OPTIONS} value={values.paymentStatus} onChange={(v) => set('paymentStatus', v)} />
      {values.paymentStatus === 'partial' && (
        <Field
          label="Paid so far"
          prefix="₹"
          value={values.paidAmount}
          onChangeText={(t) => set('paidAmount', t)}
          keyboardType="decimal-pad"
          placeholder="0"
          hint={amountNum > 0 ? `Balance due: ${formatINR(balance)}` : 'Enter the total amount first'}
          accessibilityLabel="Paid amount"
        />
      )}

      {/* Date */}
      <PickerButton
        label="Expense date"
        icon={Calendar}
        value={dateLabel}
        onPress={() => setShowDatePicker(true)}
        accessibilityLabel={`Expense date, ${dateLabel}. Change date`}
      />
      {showDatePicker && (
        <DateTimePicker
          value={values.paymentDate}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(event: any, date?: Date) => {
            setShowDatePicker(false);
            if (date && event?.type !== 'dismissed') set('paymentDate', date);
          }}
        />
      )}

      {/* Recipient */}
      <Field
        label="Recipient / vendor"
        icon={User}
        value={values.recipient}
        onChangeText={(t) => set('recipient', t)}
        placeholder="e.g. Ramesh / City Gas Depot"
        autoCapitalize="words"
      />

      {/* Event */}
      <PickerButton
        label="Event (optional)"
        icon={Layers}
        value={selectedOrderLabel}
        placeholder="General — not linked to an event"
        onPress={() => setEventPickerOpen((v) => !v)}
        accessibilityLabel="Choose event"
        trailing={
          values.orderId ? (
            <Pressable
              onPress={() => pickEvent('')}
              hitSlop={10}
              style={styles.clearBtn}
              accessibilityRole="button"
              accessibilityLabel="Remove event"
            >
              <X size={12} color={Colors.white} strokeWidth={3} />
            </Pressable>
          ) : eventPickerOpen ? (
            <ChevronUp size={18} color={Colors.textSecondary} />
          ) : (
            <ChevronDown size={18} color={Colors.textSecondary} />
          )
        }
      />
      {eventPickerOpen && (
        <View style={styles.eventPanel}>
          <View style={styles.eventSearch}>
            <Search size={16} color={Colors.textTertiary} />
            <TextInput
              style={styles.eventSearchInput}
              value={eventQuery}
              onChangeText={setEventQuery}
              placeholder="Search event, client or venue"
              placeholderTextColor={Colors.textTertiary}
              returnKeyType="search"
            />
          </View>
          <OptionRow
            icon={Globe}
            title="General (no event)"
            subtitle="Not linked to any order"
            selected={!values.orderId}
            onPress={() => pickEvent('')}
          />
          {eventMatches.slice(0, MAX_EVENT_RESULTS).map((o) => (
            <OptionRow
              key={o.id}
              icon={Layers}
              title={getOrderLabel(o)}
              subtitle={getOrderSubtitle(o)}
              selected={values.orderId === o.id}
              onPress={() => pickEvent(o.id)}
            />
          ))}
          {eventMatches.length === 0 && <Text style={styles.eventHint}>No events match “{eventQuery.trim()}”.</Text>}
          {eventMatches.length > MAX_EVENT_RESULTS && (
            <Text style={styles.eventHint}>
              Showing {MAX_EVENT_RESULTS} of {eventMatches.length} events nearest today — search to find others.
            </Text>
          )}
        </View>
      )}

      {/* Notes */}
      <Field
        label="Description / notes"
        icon={StickyNote}
        value={values.description}
        onChangeText={(t) => set('description', t)}
        placeholder="Additional notes about this payment"
        multiline
      />
    </Sheet>
  );
};

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '700', color: Colors.text, marginBottom: 8 },
  amountInput: { fontSize: 20, fontWeight: '800' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  footerRow: { flexDirection: 'row', gap: 10 },
  clearBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.textTertiary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eventPanel: {
    marginTop: -6,
    marginBottom: 14,
    padding: 8,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  eventSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    marginBottom: 6,
    borderRadius: Radii.md,
    backgroundColor: Colors.surfaceSubtle,
  },
  eventSearchInput: { flex: 1, fontSize: 14, color: Colors.text, paddingVertical: 10 },
  eventHint: { ...Typography.caption, color: Colors.textSecondary, paddingHorizontal: 12, paddingVertical: 8 },
});

export default ExpenseFormSheet;
