import React, { useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  Animated,
  Image,
  ActivityIndicator,
  StatusBar,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Delete, AlertCircle } from 'lucide-react-native';
import { Colors, Gradients, Radii, Shadows } from '../theme/colors';
import { useAuth } from '../services/AuthContext';
import { useToast } from '../components/Toast';

const PIN_LENGTH = 6;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'] as const;
const KEY_GAP = 14;

/**
 * The only sign-in screen: the 6-digit PIN alone identifies the user.
 * Submits automatically when the 6th digit is entered.
 * Full-screen layout: keys scale with the phone's height so nothing scrolls on small screens.
 */
const PinLoginScreen = () => {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { showToast } = useToast();
  const { signInWithPin } = useAuth();

  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pinRef = useRef('');
  const submittingRef = useRef(false);
  const shake = useRef(new Animated.Value(0)).current;

  // 4 rows of keys take ~46% of the screen, clamped to a comfortable touch size
  const keySize = Math.round(Math.max(56, Math.min(80, (height * 0.46 - KEY_GAP * 3) / 4)));

  const shakeDots = () => {
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 12, duration: 55, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -12, duration: 55, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 7, duration: 55, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 55, useNativeDriver: true }),
    ]).start();
  };

  const submit = async (value: string) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setLoading(true);
    setError('');
    try {
      const res = await signInWithPin(value);
      if (res?.success) {
        showToast('Welcome back!', 'success');
        // AuthContext swaps the navigator to the main app
      } else {
        setError(res?.message || 'Incorrect PIN');
        pinRef.current = '';
        setPin('');
        shakeDots();
      }
    } catch {
      setError('Connection error. Please try again.');
      pinRef.current = '';
      setPin('');
      shakeDots();
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const pressKey = (key: (typeof KEYS)[number]) => {
    if (submittingRef.current || loading || key === '') return;
    setError('');
    if (key === 'back') {
      const next = pinRef.current.slice(0, -1);
      pinRef.current = next;
      setPin(next);
      return;
    }
    if (pinRef.current.length >= PIN_LENGTH) return;
    const next = pinRef.current + key;
    pinRef.current = next;
    setPin(next);
    if (next.length === PIN_LENGTH) submit(next);
  };

  return (
    <LinearGradient colors={Gradients.brand} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.decorA} />
      <View style={styles.decorB} />

      <View style={[styles.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        {/* Brand + prompt */}
        <View style={styles.top}>
          <View style={styles.logoRing}>
            <Image source={require('../assets/icon.png')} style={styles.logo} resizeMode="cover" />
          </View>
          <Text style={styles.brandTitle}>SKC Caterers</Text>
          <Text style={styles.prompt}>Enter your 6-digit PIN</Text>

          <Animated.View style={[styles.dots, { transform: [{ translateX: shake }] }]}>
            {Array.from({ length: PIN_LENGTH }).map((_, i) => (
              <View key={i} style={[styles.dot, i < pin.length && styles.dotFilled]} />
            ))}
          </Animated.View>

          <View style={styles.statusSlot}>
            {loading ? (
              <ActivityIndicator color={Colors.white} />
            ) : error ? (
              <View style={styles.errorPill}>
                <AlertCircle size={15} color={Colors.error} />
                <Text style={styles.errorText} numberOfLines={3}>{error}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Keypad */}
        <View style={styles.bottom}>
          <View style={[styles.keypad, { width: keySize * 3 + KEY_GAP * 2, rowGap: KEY_GAP, columnGap: KEY_GAP }]}>
            {KEYS.map((key, i) =>
              key === '' ? (
                <View key={i} style={{ width: keySize, height: keySize }} />
              ) : (
                <Pressable
                  key={i}
                  onPress={() => pressKey(key)}
                  disabled={loading}
                  style={({ pressed }) => [
                    styles.key,
                    { width: keySize, height: keySize, borderRadius: keySize / 2 },
                    key === 'back' ? styles.keyGhost : styles.keyFill,
                    pressed && (key === 'back' ? styles.keyGhostPressed : styles.keyPressed),
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={key === 'back' ? 'Delete' : key}
                >
                  {key === 'back' ? (
                    <Delete size={26} color={Colors.white} />
                  ) : (
                    <Text style={[styles.keyText, { fontSize: Math.round(keySize * 0.4) }]}>{key}</Text>
                  )}
                </Pressable>
              )
            )}
          </View>

          <Text style={styles.footerNote}>Forgot your PIN? Ask an admin to reset it.</Text>
        </View>
      </View>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  decorA: { position: 'absolute', width: 300, height: 300, borderRadius: 150, backgroundColor: 'rgba(255,255,255,0.05)', top: -110, right: -100 },
  decorB: { position: 'absolute', width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(201,151,43,0.14)', bottom: 120, left: -90 },

  content: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 24 },

  top: { alignItems: 'center', paddingTop: 8 },
  logoRing: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: Colors.white,
    borderWidth: 3,
    borderColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...Shadows.large,
  },
  logo: { width: '100%', height: '100%' },
  brandTitle: { marginTop: 14, fontSize: 25, fontWeight: '800', color: Colors.white, letterSpacing: -0.5 },
  prompt: { marginTop: 6, fontSize: 14.5, color: 'rgba(255,255,255,0.78)' },

  dots: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 26 },
  dot: { width: 15, height: 15, borderRadius: 8, borderWidth: 2, borderColor: 'rgba(255,255,255,0.55)' },
  dotFilled: { backgroundColor: Colors.white, borderColor: Colors.white },

  statusSlot: { minHeight: 48, justifyContent: 'center', marginTop: 16, alignSelf: 'stretch', alignItems: 'center' },
  errorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.white,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    maxWidth: '100%',
  },
  errorText: { flexShrink: 1, color: Colors.error, fontSize: 13, fontWeight: '700' },

  bottom: { alignItems: 'center' },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  key: { alignItems: 'center', justifyContent: 'center' },
  keyFill: { backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  keyPressed: { backgroundColor: 'rgba(255,255,255,0.32)' },
  keyGhost: { backgroundColor: 'transparent' },
  keyGhostPressed: { backgroundColor: 'rgba(255,255,255,0.14)' },
  keyText: { fontWeight: '600', color: Colors.white },

  footerNote: { marginTop: 20, fontSize: 12.5, color: 'rgba(255,255,255,0.65)', textAlign: 'center' },
});

export default PinLoginScreen;
