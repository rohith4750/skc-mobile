import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  TextInput,
  ActivityIndicator,
  Modal,
  ScrollView,
  PanResponder,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
  ViewStyle,
  StyleProp,
  TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Search, X, Check, LayoutGrid, List as ListIcon, RefreshCw, AlertTriangle } from 'lucide-react-native';
import { Colors, Fonts, Radii, Shadows, Spacing, Typography, TabularNums } from '../../theme/colors';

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
  let d: Date;
  if (value instanceof Date) {
    d = value;
  } else {
    const s = String(value).trim();
    const literal = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?$)/);
    d = literal ? new Date(Number(literal[1]), Number(literal[2]) - 1, Number(literal[3])) : new Date(s);
  }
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
  'width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight', 'aspectRatio',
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
  scaleTo = 0.985,
  hitSlop,
  accessibilityLabel,
}: PressableScaleProps) => {
  const scale = useRef(new Animated.Value(1)).current;
  const animate = (to: number) =>
    Animated.timing(scale, { toValue: to, duration: 110, useNativeDriver: true }).start();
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
/* TwoColGrid — row-paired 2-column grid (no % wrap bugs)              */
/* ------------------------------------------------------------------ */

export const TwoColGrid = ({
  children,
  gap = 10,
  style,
}: {
  children: React.ReactNode;
  gap?: number;
  style?: StyleProp<ViewStyle>;
}) => {
  const items = React.Children.toArray(children).filter(Boolean);
  const rows: React.ReactNode[][] = [];
  for (let i = 0; i < items.length; i += 2) {
    rows.push(items.slice(i, i + 2));
  }

  return (
    <View style={[{ gap }, style]}>
      {rows.map((row, rowIdx) => (
        <View key={rowIdx} style={{ flexDirection: 'row', gap }}>
          <View style={{ flex: 1 }}>{row[0]}</View>
          {row[1] ? <View style={{ flex: 1 }}>{row[1]}</View> : <View style={{ flex: 1 }} />}
        </View>
      ))}
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* FadeInSection — subtle staggered native-driver entrance             */
/* ------------------------------------------------------------------ */

export const FadeInSection = ({
  children,
  delay = 0,
  offset = 10,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  offset?: number;
  style?: StyleProp<ViewStyle>;
}) => {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(offset)).current;

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 280, delay, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, delay, speed: 18, bounciness: 2, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [opacity, translateY, delay]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
};

/* ------------------------------------------------------------------ */
/* AppSheet — unified bottom sheet (fade backdrop + spring slide)      */
/* ------------------------------------------------------------------ */

export const AppSheet = ({
  visible,
  onClose,
  title,
  subtitle,
  headerAction,
  showClose = false,
  footer,
  children,
  maxBodyHeight = 480,
  avoidKeyboard = true,
  scrollable = true,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerAction?: React.ReactNode;
  showClose?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxBodyHeight?: number;
  avoidKeyboard?: boolean;
  scrollable?: boolean;
}) => {
  const insets = useSafeAreaInsets();
  const { height: windowH } = useWindowDimensions();
  const sheetMaxBody = Math.min(maxBodyHeight, Math.max(200, Math.round(windowH * 0.62)));
  const offscreenY = Math.max(560, windowH);
  const [mounted, setMounted] = useState(visible);
  const mountedRef = useRef(visible);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(offscreenY)).current;

  useEffect(() => {
    if (visible) {
      mountedRef.current = true;
      setMounted(true);
      backdropOpacity.stopAnimation();
      translateY.stopAnimation();
      backdropOpacity.setValue(0);
      translateY.setValue(offscreenY);
      Animated.parallel([
        Animated.timing(backdropOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 220, useNativeDriver: true }),
      ]).start();
    } else if (mountedRef.current) {
      backdropOpacity.stopAnimation();
      translateY.stopAnimation();
      Animated.parallel([
        Animated.timing(backdropOpacity, { toValue: 0, duration: 160, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: offscreenY, duration: 180, useNativeDriver: true }),
      ]).start(() => {
        // Always unmount on close completion/interruption so the transparent Modal can never freeze touches.
        if (!visible) {
          mountedRef.current = false;
          setMounted(false);
        }
      });
    }
  }, [visible, offscreenY, backdropOpacity, translateY]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) translateY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 90 || g.vy > 0.85) {
          onCloseRef.current();
        } else {
          Animated.spring(translateY, { toValue: 0, speed: 18, bounciness: 3, useNativeDriver: true }).start();
        }
      },
    })
  ).current;

  if (!mounted) return null;

  const content = (
    <View style={styles.sheetOverlay}>
      <Animated.View style={[styles.sheetBackdrop, { opacity: backdropOpacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheetPanel,
          { paddingBottom: Math.max(insets.bottom, 16), transform: [{ translateY }] },
        ]}
      >
        <View {...pan.panHandlers} style={styles.sheetDragArea}>
          <View style={styles.sheetHandle} />
          {(title || subtitle || headerAction || showClose) && (
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                {!!title && <Text style={styles.sheetTitle} numberOfLines={2}>{title}</Text>}
                {!!subtitle && <Text style={styles.sheetSubtitle} numberOfLines={2}>{subtitle}</Text>}
              </View>
              {headerAction}
              {showClose && (
                <Pressable onPress={onClose} hitSlop={8} style={styles.sheetCloseBtn} accessibilityLabel="Close">
                  <X size={18} color={Colors.text} />
                </Pressable>
              )}
            </View>
          )}
        </View>
        {scrollable ? (
          <ScrollView
            style={{ maxHeight: sheetMaxBody }}
            contentContainerStyle={{ paddingBottom: 8 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={{ maxHeight: sheetMaxBody }}>{children}</View>
        )}
        {footer && <View style={{ paddingTop: 10 }}>{footer}</View>}
      </Animated.View>
    </View>
  );

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {avoidKeyboard ? (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          {content}
        </KeyboardAvoidingView>
      ) : (
        content
      )}
    </Modal>
  );
};

/* ------------------------------------------------------------------ */
/* ConfirmSheet — corporate in-app confirm dialog                      */
/* ------------------------------------------------------------------ */

export const ConfirmSheet = ({
  visible,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
}: {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
}) => (
  <AppSheet
    visible={visible}
    onClose={() => {
      if (!loading) onClose();
    }}
    title={title}
    avoidKeyboard={false}
    scrollable={false}
    footer={
      <View style={styles.confirmFooter}>
        <Button title={cancelLabel} onPress={onClose} variant="secondary" disabled={loading} style={{ flex: 1 }} />
        <Button
          title={confirmLabel}
          onPress={onConfirm}
          variant={destructive ? 'danger' : 'primary'}
          loading={loading}
          style={{ flex: 1 }}
        />
      </View>
    }
  >
    <View style={styles.confirmBody}>
      {destructive && (
        <View style={styles.confirmWarnIcon}>
          <AlertTriangle size={18} color={Colors.error} strokeWidth={2} />
        </View>
      )}
      <Text style={styles.confirmMessage}>{message}</Text>
    </View>
  </AppSheet>
);

/* ------------------------------------------------------------------ */
/* DensityToggle — switch between Cards and Compact Ledger rows        */
/* ------------------------------------------------------------------ */

export const DensityToggle = ({
  value,
  onChange,
}: {
  value: 'cards' | 'compact';
  onChange: (next: 'cards' | 'compact') => void;
}) => (
  <View style={styles.densityWrap} accessibilityRole="tablist">
    <Pressable
      onPress={() => onChange('cards')}
      style={[styles.densityBtn, value === 'cards' && styles.densityBtnActive]}
      accessibilityLabel="Card view"
      accessibilityState={{ selected: value === 'cards' }}
    >
      <LayoutGrid size={15} color={value === 'cards' ? Colors.primary : Colors.textTertiary} strokeWidth={2} />
    </Pressable>
    <Pressable
      onPress={() => onChange('compact')}
      style={[styles.densityBtn, value === 'compact' && styles.densityBtnActive]}
      accessibilityLabel="Compact ledger view"
      accessibilityState={{ selected: value === 'compact' }}
    >
      <ListIcon size={15} color={value === 'compact' ? Colors.primary : Colors.textTertiary} strokeWidth={2} />
    </Pressable>
  </View>
);

/* ------------------------------------------------------------------ */
/* SyncStatusBanner — subtle corporate offline / stale data bar        */
/* ------------------------------------------------------------------ */

export const SyncStatusBanner = ({
  message,
  onRetry,
  tone = 'warning',
}: {
  message: string;
  onRetry?: () => void;
  tone?: 'warning' | 'error';
}) => {
  const accent = tone === 'error' ? '#FDE047' : '#F3DFB0';
  return (
    <View style={[styles.syncBanner, { backgroundColor: '#5E0414', borderColor: 'rgba(223,178,77,0.45)' }]}>
      <AlertTriangle size={13} color={accent} strokeWidth={2.2} />
      <Text style={[styles.syncBannerText, { color: '#FFFDF9' }]} numberOfLines={1}>
        {message}
      </Text>
      {onRetry && (
        <Pressable onPress={onRetry} hitSlop={8} style={styles.syncRetry}>
          <RefreshCw size={12} color={accent} strokeWidth={2.2} />
          <Text style={[styles.syncRetryText, { color: accent }]}>Retry</Text>
        </Pressable>
      )}
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* StatusStepper — corporate horizontal order lifecycle timeline       */
/* ------------------------------------------------------------------ */

const LIFECYCLE_STEPS = [
  { key: 'quotation', label: 'Quote' },
  { key: 'pending', label: 'Confirmed' },
  { key: 'in_progress', label: 'Preparing' },
  { key: 'completed', label: 'Completed' },
];

export const StatusStepper = ({ status }: { status?: string }) => {
  const s = String(status || '').toLowerCase().trim().replace(/\s+/g, '_');
  if (s === 'cancelled') {
    return (
      <View style={styles.cancelledBar}>
        <View style={[styles.cancelledDot, { backgroundColor: Colors.error }]} />
        <Text style={styles.cancelledText}>Order cancelled</Text>
      </View>
    );
  }
  const activeIdx = Math.max(
    0,
    s === 'preparing' || s === 'out_for_delivery'
      ? 2
      : s === 'delivered'
      ? 3
      : LIFECYCLE_STEPS.findIndex((st) => st.key === s)
  );

  return (
    <View style={styles.stepperWrap}>
      {LIFECYCLE_STEPS.map((st, idx) => {
        const done = idx < activeIdx;
        const active = idx === activeIdx;
        return (
          <View key={st.key} style={styles.stepperCol}>
            <View style={styles.stepperLineRow}>
              <View style={[styles.stepperTrack, idx === 0 && { opacity: 0 }, (done || active) && styles.stepperTrackDone]} />
              <View style={[styles.stepperNode, done && styles.stepperNodeDone, active && styles.stepperNodeActive]}>
                {done ? <Check size={10} color={Colors.white} strokeWidth={3} /> : active ? <View style={styles.stepperInnerDot} /> : null}
              </View>
              <View style={[styles.stepperTrack, idx === LIFECYCLE_STEPS.length - 1 && { opacity: 0 }, done && styles.stepperTrackDone]} />
            </View>
            <Text style={[styles.stepperLabel, (done || active) && styles.stepperLabelActive]} numberOfLines={1}>
              {st.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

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
    <View style={[styles.badge, { backgroundColor: meta.bg, borderColor: `${meta.color}2E`, borderWidth: 1 }, size === 'sm' && { paddingHorizontal: 6, paddingVertical: 2 }]}>
      <View style={[styles.badgeDot, { backgroundColor: meta.color }]} />
      <Text style={[styles.badgeText, { color: meta.color }, size === 'sm' && { fontSize: 10 }]}>{meta.label}</Text>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Avatar                                                              */
/* ------------------------------------------------------------------ */

export const Avatar = ({ name, size = 40 }: { name?: string; size?: number }) => {
  const label = (name || '?').trim();
  const initials = label
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('') || '?';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        backgroundColor: '#EEF0F4',
        borderWidth: 1,
        borderColor: '#E1E5EC',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontFamily: Fonts.semiBold, color: '#333A48', fontSize: Math.round(size * 0.35), letterSpacing: 0.2 }}>
        {initials}
      </Text>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* SearchBar                                                           */
/* ------------------------------------------------------------------ */

export const SearchBar = ({ value, onChangeText, placeholder = 'Search', style, ...rest }: TextInputProps & { style?: StyleProp<ViewStyle> }) => (
  <View style={[styles.search, style]}>
    <Search size={16} color={Colors.textTertiary} strokeWidth={2} />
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
        <X size={11} color={Colors.white} strokeWidth={3} />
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
    paddingBottom: 10,
  },
  headerBordered: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 40,
  },
  headerTitle: {
    fontFamily: Fonts.bold,
    fontSize: 20,
    letterSpacing: -0.4,
    color: Colors.text,
  },
  headerSubtitle: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  iconBtn: {
    width: 38,
    height: 38,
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
  iconBadgeText: { fontFamily: Fonts.bold, color: Colors.white, fontSize: 10 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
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
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: Colors.primary,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    minHeight: 32,
    borderRadius: Radii.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.text,
    borderColor: Colors.text,
  },
  chipText: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: Colors.textSecondary,
  },
  chipTextActive: {
    fontFamily: Fonts.semiBold,
    color: Colors.white,
  },
  chipCount: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 4,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipCountText: { fontFamily: Fonts.bold, fontSize: 10, color: Colors.textSecondary, ...TabularNums },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radii.xs,
    alignSelf: 'flex-start',
  },
  badgeDot: { width: 5, height: 5, borderRadius: 2.5 },
  badgeText: { fontFamily: Fonts.semiBold, fontSize: 10.5 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchInput: {
    fontFamily: Fonts.regular,
    flex: 1,
    fontSize: 13.5,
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
    minHeight: 52,
    paddingVertical: 10,
    borderRadius: Radii.lg,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  buttonText: {
    fontFamily: Fonts.semiBold,
    fontSize: 14.5,
    letterSpacing: 0.1,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 32,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: Colors.accentLight,
    borderWidth: 1,
    borderColor: Colors.borderGold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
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
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Colors.overlay,
  },
  sheetPanel: {
    backgroundColor: '#FFFDF9',
    borderTopLeftRadius: Radii.xxl,
    borderTopRightRadius: Radii.xxl,
    borderTopWidth: 2,
    borderColor: Colors.borderGold,
    paddingHorizontal: Spacing.xl,
    paddingTop: 10,
    ...Shadows.large,
  },
  sheetDragArea: {
    paddingBottom: 6,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderGold,
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 4,
  },
  sheetTitle: {
    ...Typography.h2,
    fontSize: 20,
    color: Colors.text,
  },
  sheetSubtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  sheetCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: Radii.md,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBody: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 6,
  },
  confirmWarnIcon: {
    width: 36,
    height: 36,
    borderRadius: Radii.md,
    backgroundColor: Colors.errorLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmMessage: {
    fontFamily: Fonts.regular,
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.textSecondary,
  },
  confirmFooter: {
    flexDirection: 'row',
    gap: 10,
  },
  densityWrap: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: Radii.md,
    padding: 2,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  densityBtn: {
    width: 32,
    height: 30,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  densityBtnActive: {
    backgroundColor: Colors.surface,
    ...Shadows.small,
  },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  syncBannerText: {
    fontFamily: Fonts.semiBold,
    flex: 1,
    fontSize: 12,
  },
  syncRetry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  syncRetryText: {
    fontFamily: Fonts.bold,
    fontSize: 12,
  },
  stepperWrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 4,
  },
  stepperCol: {
    flex: 1,
    alignItems: 'center',
  },
  stepperLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    height: 20,
  },
  stepperTrack: {
    flex: 1,
    height: 2,
    backgroundColor: Colors.border,
  },
  stepperTrackDone: {
    backgroundColor: Colors.primary,
  },
  stepperNode: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperNodeDone: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  stepperNodeActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight,
  },
  stepperInnerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  stepperLabel: {
    fontFamily: Fonts.medium,
    fontSize: 10.5,
    color: Colors.textTertiary,
    marginTop: 5,
    ...TabularNums,
  },
  stepperLabelActive: {
    fontFamily: Fonts.bold,
    color: Colors.text,
  },
  cancelledBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.errorLight,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#F3CFD3',
  },
  cancelledDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  cancelledText: {
    fontFamily: Fonts.semiBold,
    fontSize: 12.5,
    color: Colors.error,
  },
});
