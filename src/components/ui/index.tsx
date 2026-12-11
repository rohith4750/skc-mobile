import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  TextInput,
  ActivityIndicator,
  ViewStyle,
  StyleProp,
  TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Search, X } from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing, Typography } from '../../theme/colors';

/* ------------------------------------------------------------------ */
/* Formatting helpers                                                  */
/* ------------------------------------------------------------------ */

export const formatINR = (value: number | string | undefined | null) =>
  `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

/** Compact Indian format: ₹1.2K, ₹3.4L, ₹1.1Cr */
export const formatINRCompact = (value: number | string | undefined | null) => {
  const n = Number(value || 0);
  const abs = Math.abs(n);
  if (abs >= 1e7) return `₹${(n / 1e7).toFixed(abs >= 1e8 ? 0 : 1)}Cr`;
  if (abs >= 1e5) return `₹${(n / 1e5).toFixed(abs >= 1e6 ? 0 : 1)}L`;
  if (abs >= 1e3) return `₹${(n / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}K`;
  return `₹${n.toFixed(0)}`;
};

export const formatShortDate = (value?: string | Date | null) => {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

/* ------------------------------------------------------------------ */
/* Status meta — one source of truth for order/bill status colours     */
/* ------------------------------------------------------------------ */

export const getStatusMeta = (status?: string) => {
  const s = (status || '').toUpperCase().replace(/_/g, ' ');
  switch (s) {
    case 'COMPLETED':
    case 'DELIVERED':
    case 'PAID':
      return { label: s === 'PAID' ? 'Paid' : s === 'DELIVERED' ? 'Delivered' : 'Completed', color: Colors.success, bg: Colors.successLight };
    case 'PENDING':
    case 'UNPAID':
      return { label: s === 'UNPAID' ? 'Unpaid' : 'Pending', color: Colors.warning, bg: Colors.warningLight };
    case 'PARTIAL':
      return { label: 'Partial', color: Colors.info, bg: Colors.infoLight };
    case 'QUOTATION':
      return { label: 'Quotation', color: Colors.purple, bg: Colors.purpleLight };
    case 'CONFIRMED':
      return { label: 'Confirmed', color: Colors.info, bg: Colors.infoLight };
    case 'IN PROGRESS':
    case 'PREPARING':
      return { label: s === 'PREPARING' ? 'Preparing' : 'In progress', color: Colors.primary, bg: Colors.primaryLight };
    case 'OUT FOR DELIVERY':
      return { label: 'Out for delivery', color: Colors.secondary, bg: Colors.accentLight };
    case 'CANCELLED':
      return { label: 'Cancelled', color: Colors.error, bg: Colors.errorLight };
    default:
      return { label: s ? s.charAt(0) + s.slice(1).toLowerCase() : 'Unset', color: Colors.textSecondary, bg: Colors.surfaceSubtle };
  }
};

/* ------------------------------------------------------------------ */
/* PressableScale — subtle press feedback used everywhere              */
/* ------------------------------------------------------------------ */

type PressableScaleProps = {
  children: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  scaleTo?: number;
  hitSlop?: number;
  accessibilityLabel?: string;
};

/**
 * Styles that decide where the element sits inside its PARENT (size along the parent's axes,
 * flex participation, margins, absolute position). They must live on the outer Pressable:
 * on the inner view, a `width: '48%'` is a percentage of a wrapper that has no width, which
 * collapses grid tiles into narrow pills with truncated text.
 */
const OUTER_LAYOUT_KEYS = new Set([
  'width', 'minWidth', 'maxWidth',
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight',
  'marginHorizontal', 'marginVertical', 'marginStart', 'marginEnd',
  'position', 'top', 'bottom', 'left', 'right', 'zIndex',
]);

const splitLayoutStyle = (style: StyleProp<ViewStyle>) => {
  const flat = (StyleSheet.flatten(style) || {}) as Record<string, any>;
  const outer: Record<string, any> = {};
  const inner: Record<string, any> = {};
  Object.keys(flat).forEach((key) => {
    (OUTER_LAYOUT_KEYS.has(key) ? outer : inner)[key] = flat[key];
  });
  return { outer: outer as ViewStyle, inner: inner as ViewStyle };
};

export const PressableScale = ({
  children,
  onPress,
  onLongPress,
  style,
  disabled,
  scaleTo = 0.97,
  hitSlop,
  accessibilityLabel,
}: PressableScaleProps) => {
  const scale = useRef(new Animated.Value(1)).current;
  const animate = (to: number) =>
    Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 40, bounciness: 4 }).start();
  const { outer, inner } = splitLayoutStyle(style);

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      onPressIn={() => animate(scaleTo)}
      onPressOut={() => animate(1)}
      hitSlop={hitSlop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={outer}
    >
      {/* flexGrow lets the visible card fill the wrapper when the parent stretches it (equal-height rows) */}
      <Animated.View style={[inner, { flexGrow: 1, transform: [{ scale }] }, disabled && { opacity: 0.5 }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
};

/* ------------------------------------------------------------------ */
/* ScreenHeader                                                        */
/* ------------------------------------------------------------------ */

type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  children?: React.ReactNode; // extra content under the title row (search, chips)
  bordered?: boolean;
};

export const ScreenHeader = ({ title, subtitle, onBack, right, children, bordered = true }: ScreenHeaderProps) => {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 8 }, bordered && styles.headerBordered]}>
      <View style={styles.headerRow}>
        {onBack && (
          <PressableScale onPress={onBack} style={styles.iconBtn} accessibilityLabel="Go back" hitSlop={8}>
            <ArrowLeft size={20} color={Colors.text} strokeWidth={2.2} />
          </PressableScale>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
          {!!subtitle && <Text style={styles.headerSubtitle} numberOfLines={1}>{subtitle}</Text>}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
};

export const IconButton = ({
  icon: Icon,
  onPress,
  color = Colors.text,
  badge,
  active,
  accessibilityLabel,
}: {
  icon: any;
  onPress?: () => void;
  color?: string;
  badge?: number;
  active?: boolean;
  accessibilityLabel?: string;
}) => (
  <PressableScale
    onPress={onPress}
    style={[styles.iconBtn, active && { backgroundColor: Colors.primary, borderColor: Colors.primary }]}
    accessibilityLabel={accessibilityLabel}
    hitSlop={6}
  >
    <Icon size={19} color={active ? Colors.white : color} strokeWidth={2.1} />
    {!!badge && badge > 0 && (
      <View style={styles.iconBadge}>
        <Text style={styles.iconBadgeText}>{badge}</Text>
      </View>
    )}
  </PressableScale>
);

/* ------------------------------------------------------------------ */
/* Card / Section                                                      */
/* ------------------------------------------------------------------ */

export const Card = ({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) =>
  onPress ? (
    <PressableScale onPress={onPress} style={[styles.card, style]} scaleTo={0.985}>
      {children}
    </PressableScale>
  ) : (
    <View style={[styles.card, style]}>{children}</View>
  );

export const SectionHeader = ({ title, actionLabel, onAction, style }: { title: string; actionLabel?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) => (
  <View style={[styles.sectionHeader, style]}>
    <Text style={styles.sectionTitle}>{title}</Text>
    {!!actionLabel && (
      <Pressable onPress={onAction} hitSlop={10}>
        <Text style={styles.sectionAction}>{actionLabel}</Text>
      </Pressable>
    )}
  </View>
);

/* ------------------------------------------------------------------ */
/* Chips & badges                                                      */
/* ------------------------------------------------------------------ */

export const Chip = ({
  label,
  active,
  onPress,
  count,
  icon: Icon,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  count?: number;
  icon?: any;
}) => (
  <PressableScale onPress={onPress} style={[styles.chip, active && styles.chipActive]} scaleTo={0.95}>
    {Icon && <Icon size={14} color={active ? Colors.primary : Colors.textSecondary} strokeWidth={2.2} />}
    <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    {count !== undefined && (
      <View style={[styles.chipCount, active && { backgroundColor: Colors.primary }]}>
        <Text style={[styles.chipCountText, active && { color: Colors.white }]}>{count}</Text>
      </View>
    )}
  </PressableScale>
);

export const StatusBadge = ({ status, size = 'md' }: { status?: string; size?: 'sm' | 'md' }) => {
  const meta = getStatusMeta(status);
  return (
    <View style={[styles.badge, { backgroundColor: meta.bg }, size === 'sm' && { paddingHorizontal: 7, paddingVertical: 2 }]}>
      <View style={[styles.badgeDot, { backgroundColor: meta.color }]} />
      <Text style={[styles.badgeText, { color: meta.color }, size === 'sm' && { fontSize: 10 }]}>{meta.label}</Text>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Avatar                                                              */
/* ------------------------------------------------------------------ */

const AVATAR_TONES = [
  { bg: '#FCEBEE', fg: '#8B0A1F' },
  { bg: '#E7EFFD', fg: '#2F6FED' },
  { bg: '#E3F6EE', fg: '#1BA672' },
  { bg: '#FDF1E1', fg: '#C46F0B' },
  { bg: '#F0EAFC', fg: '#7B4FD6' },
  { bg: '#E6F6F8', fg: '#0E8A9A' },
];

export const Avatar = ({ name, size = 40 }: { name?: string; size?: number }) => {
  const label = (name || '?').trim();
  const initials = label
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('') || '?';
  const tone = AVATAR_TONES[label.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tone.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: tone.fg, fontWeight: '800', fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* SearchBar                                                           */
/* ------------------------------------------------------------------ */

export const SearchBar = ({ value, onChangeText, placeholder = 'Search', style, ...rest }: TextInputProps & { style?: StyleProp<ViewStyle> }) => (
  <View style={[styles.search, style]}>
    <Search size={18} color={Colors.primary} strokeWidth={2.2} />
    <TextInput
      style={styles.searchInput}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={Colors.textTertiary}
      returnKeyType="search"
      {...rest}
    />
    {!!value && (
      <Pressable onPress={() => onChangeText?.('')} hitSlop={10} style={styles.searchClear}>
        <X size={12} color={Colors.white} strokeWidth={3} />
      </Pressable>
    )}
  </View>
);

/* ------------------------------------------------------------------ */
/* Button                                                              */
/* ------------------------------------------------------------------ */

export const Button = ({
  title,
  onPress,
  variant = 'primary',
  icon: Icon,
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: any;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) => {
  const v = BUTTON_VARIANTS[variant];
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      style={[styles.button, { backgroundColor: v.bg, borderColor: v.border }, variant === 'primary' && Shadows.brandGlow, style]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} size="small" />
      ) : (
        <>
          {Icon && <Icon size={18} color={v.fg} strokeWidth={2.3} />}
          <Text style={[styles.buttonText, { color: v.fg }]}>{title}</Text>
        </>
      )}
    </PressableScale>
  );
};

const BUTTON_VARIANTS = {
  primary: { bg: Colors.primary, fg: Colors.white, border: Colors.primary },
  secondary: { bg: Colors.white, fg: Colors.primary, border: Colors.primarySoft },
  ghost: { bg: Colors.primaryLight, fg: Colors.primary, border: Colors.primaryLight },
  danger: { bg: Colors.errorLight, fg: Colors.error, border: Colors.errorLight },
};

/* ------------------------------------------------------------------ */
/* Empty state & skeleton                                              */
/* ------------------------------------------------------------------ */

export const EmptyState = ({
  icon: Icon,
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon: any;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) => (
  <View style={styles.empty}>
    <View style={styles.emptyIcon}>
      <Icon size={30} color={Colors.primary} strokeWidth={1.8} />
    </View>
    <Text style={styles.emptyTitle}>{title}</Text>
    {!!message && <Text style={styles.emptyMessage}>{message}</Text>}
    {!!actionLabel && <Button title={actionLabel} onPress={onAction} variant="ghost" style={{ marginTop: 16, paddingHorizontal: 24 }} />}
  </View>
);

export const Skeleton = ({ width = '100%', height = 16, radius = Radii.sm, style }: { width?: any; height?: number; radius?: number; style?: StyleProp<ViewStyle> }) => {
  const opacity = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: Colors.skeleton, opacity }, style]} />;
};

export const SkeletonCard = () => (
  <View style={[styles.card, { gap: 12, marginBottom: 12 }]}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Skeleton width={44} height={44} radius={22} />
      <View style={{ flex: 1, gap: 8 }}>
        <Skeleton width="60%" height={14} />
        <Skeleton width="40%" height={12} />
      </View>
    </View>
    <Skeleton height={12} />
    <Skeleton width="70%" height={12} />
  </View>
);

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

const styles = StyleSheet.create({
  header: {
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.screen,
    paddingBottom: 12,
  },
  headerBordered: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
  },
  headerTitle: {
    ...Typography.h1,
    color: Colors.text,
  },
  headerSubtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: Radii.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.white,
  },
  iconBadgeText: { color: Colors.white, fontSize: 10, fontWeight: '800' },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    ...Shadows.small,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    ...Typography.h3,
    fontSize: 17,
    color: Colors.text,
  },
  sectionAction: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  chipTextActive: {
    color: Colors.primary,
    fontWeight: '700',
  },
  chipCount: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipCountText: { fontSize: 11, fontWeight: '800', color: Colors.textSecondary },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    alignSelf: 'flex-start',
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: Radii.lg,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.small,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.text,
    paddingVertical: 0,
  },
  searchClear: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.textTertiary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    height: 52,
    borderRadius: Radii.lg,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 32,
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    ...Typography.h3,
    color: Colors.text,
    textAlign: 'center',
  },
  emptyMessage: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
});
