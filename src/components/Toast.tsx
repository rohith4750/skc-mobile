import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, Animated, Pressable, PanResponder, AccessibilityInfo } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../theme/colors';

type ToastType = 'success' | 'error' | 'info';

interface ToastContextType {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextType>({} as ToastContextType);

const TONES: Record<ToastType, { title: string; icon: any; color: string; bg: string }> = {
  success: { title: 'Done', icon: CheckCircle2, color: Colors.success, bg: Colors.successLight },
  error: { title: 'Something went wrong', icon: AlertCircle, color: Colors.error, bg: Colors.errorLight },
  info: { title: 'Note', icon: Info, color: Colors.info, bg: Colors.infoLight },
};

/** Longer messages stay a little longer (2.6s – 5s). */
const durationFor = (message: string) => Math.min(5000, Math.max(2600, 1800 + message.length * 45));

export const ToastProvider = ({ children }: { children: React.ReactNode }) => {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{ id: number; message: string; type: ToastType } | null>(null);
  const translateY = useRef(new Animated.Value(-140)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const hideToast = useCallback(() => {
    clearTimer();
    Animated.parallel([
      Animated.timing(translateY, { toValue: -140, duration: 220, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(({ finished }) => finished && setToast(null));
  }, [translateY, opacity]);

  const showToast = useCallback(
    (message: string, type: ToastType = 'success') => {
      // A new toast replaces the current one and gets its own full timer
      clearTimer();
      setToast({ id: Date.now(), message, type });
      translateY.setValue(-140);
      opacity.setValue(0);
      Animated.parallel([
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true, speed: 16, bounciness: 6 }),
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      ]).start();
      AccessibilityInfo.announceForAccessibility?.(message);
      timer.current = setTimeout(hideToast, durationFor(message));
    },
    [translateY, opacity, hideToast]
  );

  useEffect(() => clearTimer, []);

  // Swipe up to dismiss
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6,
      onPanResponderMove: (_, g) => {
        if (g.dy < 0) translateY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy < -30) hideToast();
        else Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
      },
    })
  ).current;

  const tone = toast ? TONES[toast.type] : TONES.success;
  const Icon = tone.icon;

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <View pointerEvents="box-none" style={[styles.wrapper, { top: insets.top + 8 }]}>
          <Animated.View
            {...pan.panHandlers}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[styles.card, Shadows.large, { opacity, transform: [{ translateY }] }]}
          >
            <View style={[styles.accent, { backgroundColor: tone.color }]} />
            <View style={[styles.iconWrap, { backgroundColor: tone.bg }]}>
              <Icon size={20} color={tone.color} strokeWidth={2.4} />
            </View>
            <View style={styles.textArea}>
              <Text style={styles.title} numberOfLines={1}>{tone.title}</Text>
              <Text style={styles.message} numberOfLines={3}>{toast.message}</Text>
            </View>
            <Pressable onPress={hideToast} hitSlop={12} style={styles.close} accessibilityRole="button" accessibilityLabel="Dismiss">
              <X size={16} color={Colors.textTertiary} strokeWidth={2.4} />
            </Pressable>
          </Animated.View>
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
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 10,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    overflow: 'hidden',
  },
  accent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  iconWrap: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  textArea: { flex: 1 },
  title: { fontSize: 13.5, fontWeight: '800', color: Colors.text, letterSpacing: -0.1 },
  message: { fontSize: 13, fontWeight: '500', color: Colors.textSecondary, marginTop: 2, lineHeight: 18 },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
