import React from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Modal,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Switch,
  TextInputProps,
  StyleProp,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing, Typography } from '../../theme/colors';

/* ------------------------------------------------------------------ */
/* Role metadata                                                       */
/* ------------------------------------------------------------------ */

export type Tone = { color: string; bg: string };

const TONES: Record<string, Tone> = {
  maroon: { color: Colors.primary, bg: Colors.primaryLight },
  blue: { color: Colors.info, bg: Colors.infoLight },
  green: { color: Colors.success, bg: Colors.successLight },
  orange: { color: Colors.warning, bg: Colors.warningLight },
  purple: { color: Colors.purple, bg: Colors.purpleLight },
  gold: { color: Colors.secondary, bg: Colors.accentLight },
  grey: { color: Colors.textSecondary, bg: Colors.surfaceSubtle },
  red: { color: Colors.error, bg: Colors.errorLight },
};

export const WORKFORCE_ROLE_META: Record<string, { label: string; plural: string; tone: Tone }> = {
  supervisor: { label: 'Supervisor', plural: 'Supervisors', tone: TONES.purple },
  chef: { label: 'Chef', plural: 'Chefs', tone: TONES.maroon },
  labours: { label: 'Labour', plural: 'Labour', tone: TONES.orange },
  boys: { label: 'Boys', plural: 'Boys', tone: TONES.blue },
  transport: { label: 'Transport', plural: 'Transport', tone: TONES.green },
  gas: { label: 'Gas', plural: 'Gas', tone: TONES.red },
  pan: { label: 'Pan', plural: 'Pan', tone: TONES.gold },
  store: { label: 'Store', plural: 'Store', tone: TONES.blue },
  other: { label: 'Other', plural: 'Other', tone: TONES.grey },
};

export const getWorkforceRoleMeta = (role?: string) =>
  WORKFORCE_ROLE_META[(role || '').toLowerCase()] || {
    label: role ? role.charAt(0).toUpperCase() + role.slice(1) : 'Other',
    plural: role || 'Other',
    tone: TONES.grey,
  };

export const APP_USER_ROLE_META: Record<string, { label: string; description: string; tone: Tone }> = {
  super_admin: { label: 'Super Admin', description: 'Full access, including bills, expenses and deleting users', tone: TONES.purple },
  admin: { label: 'Admin', description: 'Orders, customers, menu and stock', tone: TONES.blue },
  transport_admin: { label: 'Transport Admin', description: 'Deliveries, tracking and driver accounts', tone: TONES.orange },
  transport: { label: 'Transport (Driver)', description: 'Driver account for deliveries', tone: TONES.green },
  supervisor: { label: 'Supervisor', description: 'Sees order and customer details only, no prices or payments', tone: TONES.grey },
};

export const getAppUserRoleMeta = (role?: string) =>
  APP_USER_ROLE_META[(role || '').toLowerCase()] || {
    label: role || 'Unknown',
    description: '',
    tone: TONES.grey,
  };

export const tones = TONES;

/* ------------------------------------------------------------------ */
/* Pill — small coloured label (role, PIN, active)                      */
/* ------------------------------------------------------------------ */

export const Pill = ({
  label,
  tone,
  icon: Icon,
  dot,
}: {
  label: string;
  tone: Tone;
  icon?: any;
  dot?: boolean;
}) => (
  <View style={[styles.pill, { backgroundColor: tone.bg }]}>
    {Icon ? <Icon size={11} color={tone.color} strokeWidth={2.5} /> : dot ? <View style={[styles.pillDot, { backgroundColor: tone.color }]} /> : null}
    <Text style={[styles.pillText, { color: tone.color }]} numberOfLines={1}>
      {label}
    </Text>
  </View>
);

/* ------------------------------------------------------------------ */
/* BottomSheet                                                         */
/* ------------------------------------------------------------------ */

export const BottomSheet = ({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxHeightRatio = 0.88,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxHeightRatio?: number;
}) => {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { maxHeight: height * maxHeightRatio, paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.sheetHandle} />
          {!!title && (
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle} numberOfLines={1}>{title}</Text>
                {!!subtitle && <Text style={styles.sheetSubtitle} numberOfLines={2}>{subtitle}</Text>}
              </View>
              <Pressable onPress={onClose} style={styles.sheetClose} hitSlop={8} accessibilityLabel="Close">
                <X size={18} color={Colors.text} strokeWidth={2.3} />
              </Pressable>
            </View>
          )}
          <ScrollView
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingBottom: 8 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {footer ? <View style={{ paddingTop: 12 }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

/* ------------------------------------------------------------------ */
/* Form primitives                                                     */
/* ------------------------------------------------------------------ */

export const FieldLabel = ({ label, hint, required }: { label: string; hint?: string; required?: boolean }) => (
  <View style={styles.labelRow}>
    <Text style={styles.label}>
      {label}
      {required ? <Text style={{ color: Colors.error }}> *</Text> : null}
    </Text>
    {!!hint && <Text style={styles.labelHint}>{hint}</Text>}
  </View>
);

export const FormField = ({
  label,
  hint,
  required,
  error,
  icon: Icon,
  right,
  containerStyle,
  ...inputProps
}: TextInputProps & {
  label?: string;
  hint?: string;
  required?: boolean;
  error?: string | null;
  icon?: any;
  right?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}) => (
  <View style={[{ marginBottom: 16 }, containerStyle]}>
    {!!label && <FieldLabel label={label} hint={hint} required={required} />}
    <View style={[styles.inputWrap, !!error && { borderColor: Colors.error }, inputProps.editable === false && { backgroundColor: Colors.surfaceSubtle }]}>
      {Icon && <Icon size={18} color={Colors.textTertiary} strokeWidth={2} />}
      <TextInput
        placeholderTextColor={Colors.textTertiary}
        {...inputProps}
        style={[styles.input, inputProps.style]}
      />
      {right}
    </View>
    {!!error && <Text style={styles.errorText}>{error}</Text>}
  </View>
);

export const ToggleRow = ({
  label,
  description,
  value,
  onValueChange,
  disabled,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}) => (
  <View style={styles.toggleRow}>
    <View style={{ flex: 1 }}>
      <Text style={styles.toggleLabel}>{label}</Text>
      {!!description && <Text style={styles.toggleDesc}>{description}</Text>}
    </View>
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      trackColor={{ false: Colors.border, true: Colors.primarySoft }}
      thumbColor={value ? Colors.primary : Colors.surface}
      ios_backgroundColor={Colors.border}
    />
  </View>
);

/** Inline error banner for backend messages. */
export const ErrorBanner = ({ message, icon: Icon }: { message?: string | null; icon?: any }) =>
  message ? (
    <View style={styles.errorBanner}>
      {Icon && <Icon size={16} color={Colors.error} strokeWidth={2.3} />}
      <Text style={styles.errorBannerText}>{message}</Text>
    </View>
  ) : null;

/** Small stat used inside summary cards. */
export const Stat = ({ label, value, color = Colors.text, align = 'left' }: { label: string; value: string; color?: string; align?: 'left' | 'right' | 'center' }) => (
  <View style={{ flex: 1, alignItems: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center' }}>
    <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
    <Text style={[styles.statValue, { color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
      {value}
    </Text>
  </View>
);

/** Day-group label: Today / Yesterday / 12 Nov 2026. */
export const dayLabel = (value?: string | Date | null) => {
  if (!value) return 'Earlier';
  const d = new Date(value);
  if (isNaN(d.getTime())) return 'Earlier';
  const today = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(today) - startOf(d)) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays > 1 && diffDays < 7) return d.toLocaleDateString('en-IN', { weekday: 'long' });
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const formatLongDate = (value?: string | Date | null) => {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const formatTime = (value?: string | Date | null) => {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
};

/** Bottom padding that clears the tab bar on list screens. */
export const LIST_BOTTOM_PADDING = 40;

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

export const teamStyles = StyleSheet.create({
  canvas: { flex: 1, backgroundColor: Colors.background },
  list: { padding: Spacing.screen, paddingBottom: LIST_BOTTOM_PADDING, flexGrow: 1 },
  chipRow: { gap: 8, paddingHorizontal: Spacing.screen, paddingTop: 12 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  headerAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primary,
    ...Shadows.brandGlow,
  },
  headerAddText: { color: Colors.white, fontWeight: '800', fontSize: 14 },
  rowCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    marginBottom: 12,
    ...Shadows.small,
  },
  smallActionBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  groupLabel: { ...Typography.overline, color: Colors.textTertiary, marginTop: 8, marginBottom: 10 },
});

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: '700' },

  backdrop: { flex: 1, backgroundColor: Colors.overlay },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radii.xxl,
    borderTopRightRadius: Radii.xxl,
    paddingHorizontal: Spacing.xl,
    paddingTop: 10,
    ...Shadows.large,
  },
  sheetHandle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: Colors.border, marginBottom: 12 },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  sheetTitle: { ...Typography.h2, fontSize: 20, color: Colors.text },
  sheetSubtitle: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  sheetClose: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -6,
  },

  labelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8, gap: 8 },
  label: { fontSize: 13.5, fontWeight: '700', color: Colors.text },
  labelHint: { flexShrink: 1, fontSize: 12, color: Colors.textTertiary, textAlign: 'right' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  input: { flex: 1, fontSize: 15, color: Colors.text, paddingVertical: 12 },
  errorText: { fontSize: 12, fontWeight: '600', color: Colors.error, marginTop: 6 },

  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    marginBottom: 16,
  },
  toggleLabel: { fontSize: 14.5, fontWeight: '700', color: Colors.text },
  toggleDesc: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.errorLight,
    marginBottom: 16,
  },
  errorBannerText: { flex: 1, fontSize: 13, fontWeight: '600', color: Colors.error, lineHeight: 18 },

  statLabel: { fontSize: 11.5, fontWeight: '600', color: Colors.textSecondary },
  statValue: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3, marginTop: 3 },
});
