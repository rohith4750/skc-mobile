import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Pressable,
  PanResponder,
  AccessibilityInfo,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, AlertCircle, AlertTriangle, Sparkles, X } from 'lucide-react-native';
import { Fonts } from '../theme/colors';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export type ToastOptions = {
  title?: string;
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
};

type ToastItem = {
  id: string;
  message: string;
  type: ToastType;
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  duration: number;
};

interface ToastContextType {
  showToast: (message: string, type?: ToastType, options?: ToastOptions) => void;
  success: (message: string, options?: ToastOptions) => void;
  error: (message: string, options?: ToastOptions) => void;
  warning: (message: string, options?: ToastOptions) => void;
  info: (message: string, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextType>({} as ToastContextType);

const TONES: Record<
  ToastType,
  { title: string; icon: any; accent: string; bg: string; border: string; iconBg: string }
> = {
  success: {
    title: 'Success',
    icon: CheckCircle2,
    accent: '#F3DFB0',
    bg: '#580312',
    border: 'rgba(223, 178, 77, 0.52)',
    iconBg: 'rgba(223, 178, 77, 0.16)',
  },
  error: {
    title: 'Action required',
    icon: AlertCircle,
    accent: '#FECACA',
    bg: '#7A0518',
    border: 'rgba(254, 202, 202, 0.48)',
    iconBg: 'rgba(255, 255, 255, 0.14)',
  },
  warning: {
    title: 'Warning',
    icon: AlertTriangle,
    accent: '#F6D37C',
    bg: '#5B2806',
    border: 'rgba(246, 211, 124, 0.48)',
    iconBg: 'rgba(246, 211, 124, 0.16)',
  },
  info: {
    title: 'Update',
    icon: Sparkles,
    accent: '#DFB24D',
    bg: '#430510',
    border: 'rgba(223, 178, 77, 0.48)',
    iconBg: 'rgba(223, 178, 77, 0.16)',
  },
};

const MAX_STACK = 3;
const defaultDuration = (message: string) => Math.min(5200, Math.max(2600, 1800 + message.length * 42));

const ToastCard = ({
  item,
  index,
  onDismiss,
}: {
  item: ToastItem;
  index: number;
  onDismiss: (id: string) => void;
}) => {
  const tone = TONES[item.type] || TONES.success;
  const Icon = tone.icon;

  const [cardWidth, setCardWidth] = useState(0);
  const translateY = useRef(new Animated.Value(-28)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.95)).current;
  const progress = useRef(new Animated.Value(1)).current;
  const dismissed = useRef(false);

  const dismiss = useCallback(() => {
    if (dismissed.current) return;
    dismissed.current = true;
    Animated.parallel([
      Animated.timing(translateY, { toValue: -26, duration: 170, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 0.94, duration: 160, useNativeDriver: true }),
    ]).start(() => {
      // Always remove the toast even if the animation was interrupted so it can never stick.
      onDismiss(item.id);
    });
  }, [item.id, onDismiss, opacity, scale, translateY]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(translateY, { toValue: 0, duration: 220, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 190, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();

    Animated.timing(progress, {
      toValue: 0,
      duration: item.duration,
      useNativeDriver: true,
    }).start();

    const timer = setTimeout(dismiss, item.duration);
    return () => clearTimeout(timer);
  }, [dismiss, item.duration, opacity, progress, scale, translateY]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => {
        if (g.dy < 0) translateY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy < -24 || g.vy < -0.6) dismiss();
        else Animated.timing(translateY, { toValue: 0, duration: 140, useNativeDriver: true }).start();
      },
    })
  ).current;

  return (
    <Animated.View
      {...pan.panHandlers}
      onLayout={(e) => setCardWidth(e.nativeEvent.layout.width)}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.card,
        {
          backgroundColor: tone.bg,
          borderColor: tone.border,
          marginTop: index === 0 ? 0 : 8,
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      <View style={[styles.topSheen, { backgroundColor: tone.accent }]} />

      <View style={[styles.iconWrap, { backgroundColor: tone.iconBg, borderColor: tone.border }]}>
        <Icon size={17} color={tone.accent} strokeWidth={2.1} />
      </View>

      <View style={styles.textArea}>
        <Text style={[styles.title, { color: tone.accent }]} numberOfLines={1}>
          {item.title.toUpperCase()}
        </Text>
        <Text style={styles.message} numberOfLines={3}>
          {item.message}
        </Text>
      </View>

      {item.actionLabel && item.onAction ? (
        <Pressable
          onPress={() => {
            item.onAction?.();
            dismiss();
          }}
          style={({ pressed }) => [
            styles.actionBtn,
            { borderColor: tone.border },
            pressed && { backgroundColor: 'rgba(255,255,255,0.14)' },
          ]}
          hitSlop={6}
        >
          <Text style={[styles.actionText, { color: tone.accent }]}>{item.actionLabel}</Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={dismiss}
          hitSlop={10}
          style={({ pressed }) => [styles.close, pressed && { backgroundColor: 'rgba(255,255,255,0.12)' }]}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
        >
          <X size={14} color="rgba(255,253,249,0.65)" strokeWidth={2.2} />
        </Pressable>
      )}

      <View style={styles.progressTrack}>
        <Animated.View
          style={[
            styles.progressFill,
            {
              backgroundColor: tone.accent,
              transform: [
                {
                  translateX: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-(cardWidth || 360), 0],
                  }),
                },
              ],
            },
          ]}
        />
      </View>
    </Animated.View>
  );
};

export const ToastProvider = ({ children }: { children: React.ReactNode }) => {
  const insets = useSafeAreaInsets();
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message: string, type: ToastType = 'success', options?: ToastOptions) => {
    const tone = TONES[type] || TONES.success;
    const item: ToastItem = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      message,
      type,
      title: options?.title || tone.title,
      actionLabel: options?.actionLabel,
      onAction: options?.onAction,
      duration: options?.duration || defaultDuration(message),
    };
    setToasts((prev) => [item, ...prev].slice(0, MAX_STACK));
    AccessibilityInfo.announceForAccessibility?.(`${item.title}: ${message}`);
  }, []);

  const success = useCallback((m: string, o?: ToastOptions) => showToast(m, 'success', o), [showToast]);
  const error = useCallback((m: string, o?: ToastOptions) => showToast(m, 'error', o), [showToast]);
  const warning = useCallback((m: string, o?: ToastOptions) => showToast(m, 'warning', o), [showToast]);
  const info = useCallback((m: string, o?: ToastOptions) => showToast(m, 'info', o), [showToast]);

  return (
    <ToastContext.Provider value={{ showToast, success, error, warning, info }}>
      {children}
      {toasts.length > 0 && (
        <View pointerEvents="box-none" style={[styles.wrapper, { top: insets.top + 10 }]}>
          {toasts.map((t, idx) => (
            <ToastCard key={t.id} item={t} index={idx} onDismiss={removeToast} />
          ))}
        </View>
      )}
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 9999,
    elevation: 9999,
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: 14,
    paddingTop: 12,
    paddingBottom: 14,
    paddingLeft: 12,
    paddingRight: 10,
    borderWidth: 1,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#2A1418',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.2,
        shadowRadius: 18,
      },
      default: {},
    }),
  },
  topSheen: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 1,
    opacity: 0.55,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textArea: { flex: 1, minWidth: 0 },
  title: {
    fontFamily: Fonts.bold,
    fontSize: 9.5,
    letterSpacing: 1.0,
  },
  message: {
    fontFamily: Fonts.medium,
    fontSize: 13.5,
    color: '#FFFDF9',
    marginTop: 2,
    lineHeight: 18,
  },
  actionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  actionText: {
    fontFamily: Fonts.bold,
    fontSize: 12,
  },
  close: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  progressFill: {
    width: '100%',
    height: '100%',
    opacity: 0.85,
  },
});
