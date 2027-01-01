import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  Animated,
  Image,
  ActivityIndicator,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Delete, AlertCircle, Lock } from 'lucide-react-native';
import { Colors, Fonts, TabularNums } from '../theme/colors';
import { useAuth } from '../services/AuthContext';
import { useToast } from '../components/Toast';

const PIN_LENGTH = 6;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'] as const;
const KEY_GAP = 14;

/**
 * Royal heritage PIN login matched directly to the Srivatsasa & Koundinya Caterers
 * official poster palette (warm ivory cream, crimson-maroon & burnished antique gold).
 */
const PinLoginScreen = () => {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { showToast } = useToast();
  const { signInWithPin } = useAuth();

  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pinRef = useRef('');
  const submittingRef = useRef(false);
  const shake = useRef(new Animated.Value(0)).current;
  const fadeIn = useRef(new Animated.Value(0)).current;
  const riseIn = useRef(new Animated.Value(18)).current;
  const dockRise = useRef(new Animated.Value(40)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeIn, { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.timing(riseIn, { toValue: 0, duration: 420, useNativeDriver: true }),
      Animated.timing(dockRise, { toValue: 0, duration: 460, useNativeDriver: true }),
    ]).start();
  }, [fadeIn, riseIn, dockRise]);

  // Responsive sizes for both compact phones and wide tablets/foldables
  const isShort = height < 700;
  const crestSize = Math.round(Math.max(82, Math.min(118, height * 0.14)));
  const maxKeyWidth = Math.min(width - 72, 340);
  const byWidth = (maxKeyWidth - KEY_GAP * 2) / 3;
  const byHeight = (height * 0.36 - KEY_GAP * 3) / 4;
  const keySize = Math.round(Math.max(54, Math.min(72, byWidth, byHeight)));

  const shakeDots = () => {
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 12, duration: 50, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -12, duration: 50, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -5, duration: 45, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 45, useNativeDriver: true }),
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
        showToast('Signed in to Srivatsasa & Koundinya Caterers', 'success', {
          title: 'Welcome back',
          duration: 3000,
        });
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
    <LinearGradient
      colors={['#FCF7EE', '#F8EFE0', '#F1E4CD']}
      start={{ x: 0.2, y: 0 }}
      end={{ x: 0.8, y: 1 }}
      style={styles.container}
    >
      <StatusBar style="dark" />

      {/* Subtle architectural corner gold frame matching the official poster */}
      <View
        pointerEvents="none"
        style={[styles.goldFrame, { top: insets.top + 8, left: 10, right: 10, bottom: 26 }]}
      />
      <View pointerEvents="none" style={styles.topCornerAccent} />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between' }}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
      {/* Upper Ivory Crest Section */}
      <Animated.View
        style={[
          styles.hero,
          {
            paddingTop: insets.top + (isShort ? 20 : 34),
            opacity: fadeIn,
            transform: [{ translateY: riseIn }],
          },
        ]}
      >
        <View style={[styles.crestHalo, { width: crestSize + 18, height: crestSize + 18, borderRadius: (crestSize + 18) / 2 }]}>
          <Image
            source={require('../assets/skc-logo.png')}
            style={{ width: crestSize, height: crestSize }}
            resizeMode="contain"
          />
        </View>

        <Text style={styles.brandName}>SRIVATSASA &amp; KOUNDINYA</Text>
        <View style={styles.ornamentRow}>
          <View style={styles.ornamentLine} />
          <View style={styles.ornamentDiamond} />
          <Text style={styles.brandTag}>CATERERS · SINCE 1989</Text>
          <View style={styles.ornamentDiamond} />
          <View style={styles.ornamentLine} />
        </View>

        {/* Gold-rimmed PIN dots */}
        <Animated.View style={[styles.dots, { marginTop: isShort ? 18 : 26, transform: [{ translateX: shake }] }]}>
          {Array.from({ length: PIN_LENGTH }).map((_, i) => {
            const filled = i < pin.length;
            return (
              <View key={i} style={[styles.dotOuter, filled && styles.dotOuterFilled]}>
                {filled && <View style={styles.dotGoldCore} />}
              </View>
            );
          })}
        </Animated.View>

        {/* Status / error slot */}
        <View style={styles.statusSlot}>
          {loading ? (
            <View style={styles.loadingPill}>
              <ActivityIndicator size="small" color={Colors.primary} />
              <Text style={styles.loadingText}>Verifying PIN…</Text>
            </View>
          ) : error ? (
            <View style={styles.errorPill}>
              <AlertCircle size={14} color={Colors.error} strokeWidth={2.2} />
              <Text style={styles.errorText} numberOfLines={2}>{error}</Text>
            </View>
          ) : (
            <View style={styles.promptPill}>
              <Lock size={12} color="#8E6718" strokeWidth={2.2} />
              <Text style={styles.promptText}>Enter your 6-digit staff PIN</Text>
            </View>
          )}
        </View>
      </Animated.View>

      {/* Bottom Royal Crimson-Maroon Keypad Dock */}
      <Animated.View style={[styles.dockWrap, { transform: [{ translateY: dockRise }] }]}>
        <View style={styles.dockGoldRim} />
        <LinearGradient
          colors={['#87071C', '#680415', '#44020D']}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
        >
          <View style={styles.dockSheen} />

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
                    <Delete size={Math.round(keySize * 0.36)} color="#F3DFB0" strokeWidth={1.9} />
                  ) : (
                    <Text style={[styles.keyText, { fontSize: Math.round(keySize * 0.38) }]} maxFontSizeMultiplier={1.2}>
                      {key}
                    </Text>
                  )}
                </Pressable>
              )
            )}
          </View>

          <View style={styles.footerBlock}>
            <View style={styles.footerRule} />
            <Text style={styles.footerHelp}>Forgot your PIN? Contact an administrator.</Text>
            <Text style={styles.footerBrand}>PURE VEGETARIAN CATERING · ALL OVER TWIN CITIES</Text>
          </View>
        </LinearGradient>
      </Animated.View>
      </ScrollView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'space-between' },

  goldFrame: {
    position: 'absolute',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(196,141,36,0.34)',
  },
  topCornerAccent: {
    position: 'absolute',
    top: -70,
    left: -70,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(122,5,24,0.06)',
  },

  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 14,
  },
  crestHalo: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(223,178,77,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(196,141,36,0.35)',
  },
  brandName: {
    fontFamily: Fonts.bold,
    marginTop: 14,
    fontSize: 18.5,
    letterSpacing: 1.0,
    color: '#6E0416',
    textAlign: 'center',
  },
  ornamentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 6,
  },
  ornamentLine: {
    width: 24,
    height: 1,
    backgroundColor: '#C48D24',
    opacity: 0.7,
  },
  ornamentDiamond: {
    width: 5,
    height: 5,
    backgroundColor: '#C48D24',
    transform: [{ rotate: '45deg' }],
  },
  brandTag: {
    fontFamily: Fonts.semiBold,
    fontSize: 10.5,
    letterSpacing: 1.6,
    color: '#8E6718',
  },

  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
  },
  dotOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.75,
    borderColor: '#C48D24',
    backgroundColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotOuterFilled: {
    backgroundColor: '#7A0518',
    borderColor: '#7A0518',
  },
  dotGoldCore: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#F3DFB0',
  },

  statusSlot: {
    minHeight: 38,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
  },
  promptPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: 'rgba(196,141,36,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(196,141,36,0.28)',
  },
  promptText: {
    fontFamily: Fonts.medium,
    fontSize: 12.5,
    color: '#6E5015',
  },
  loadingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6DAC4',
  },
  loadingText: {
    fontFamily: Fonts.semiBold,
    fontSize: 12.5,
    color: '#7A0518',
  },
  errorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FCECEE',
    borderWidth: 1,
    borderColor: '#EAC0C6',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 99,
    maxWidth: '94%',
  },
  errorText: {
    fontFamily: Fonts.semiBold,
    flexShrink: 1,
    color: Colors.error,
    fontSize: 12.5,
  },

  /* Bottom Royal Crimson-Maroon Keypad Dock */
  dockWrap: {
    width: '100%',
  },
  dockGoldRim: {
    height: 3,
    backgroundColor: '#DFB24D',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    marginHorizontal: 18,
  },
  dock: {
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 26,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderTopWidth: 1,
    borderColor: '#A31F35',
    overflow: 'hidden',
  },
  dockSheen: {
    position: 'absolute',
    top: 0,
    left: 48,
    right: 48,
    height: 1.5,
    backgroundColor: 'rgba(243,223,176,0.55)',
  },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  key: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyFill: {
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(223,178,77,0.34)',
  },
  keyPressed: {
    backgroundColor: 'rgba(223,178,77,0.28)',
    borderColor: '#F3DFB0',
    transform: [{ scale: 0.94 }],
  },
  keyGhost: {
    backgroundColor: 'transparent',
  },
  keyGhostPressed: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    transform: [{ scale: 0.94 }],
  },
  keyText: {
    fontFamily: Fonts.semiBold,
    color: '#FFFDF9',
    ...TabularNums,
  },

  footerBlock: {
    alignItems: 'center',
    marginTop: 20,
    width: '100%',
    maxWidth: 420,
  },
  footerRule: {
    width: '65%',
    height: 1,
    backgroundColor: 'rgba(223,178,77,0.3)',
    marginBottom: 10,
  },
  footerHelp: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: 'rgba(255,253,249,0.72)',
    textAlign: 'center',
  },
  footerBrand: {
    fontFamily: Fonts.semiBold,
    marginTop: 6,
    fontSize: 9.5,
    letterSpacing: 1.3,
    color: '#DFB24D',
    textAlign: 'center',
  },
});

export default PinLoginScreen;
