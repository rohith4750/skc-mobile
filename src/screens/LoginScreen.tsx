import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Image,
  ScrollView,
  Pressable,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { User, Lock, Eye, EyeOff, Mail, AlertCircle, ArrowRight } from 'lucide-react-native';
import { Colors, Gradients, Radii, Shadows } from '../theme/colors';
import { useAuth } from '../services/AuthContext';
import { useToast } from '../components/Toast';
import { Button } from '../components/ui';

const Field = ({ icon: Icon, label, right, ...inputProps }: any) => {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputContainer, focused && styles.inputFocused]}>
        <Icon size={18} color={focused ? Colors.primary : Colors.textTertiary} strokeWidth={2.1} />
        <TextInput
          style={styles.input}
          placeholderTextColor={Colors.textTertiary}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...inputProps}
        />
        {right}
      </View>
    </View>
  );
};

const LoginScreen = ({ navigation }: any) => {
  const { showToast } = useToast();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { signIn } = useAuth();
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);

  const handleLogin = async () => {
    if (!username || !password) {
      showToast('Please enter both username and password', 'error');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await signIn(username, password);
      if (res && res.success) {
        showToast('Welcome back!', 'success');
      } else {
        const msg = res?.message || 'Invalid username or password';
        showToast(msg, 'error');
        setError(msg);
      }
    } catch (err: any) {
      showToast('Invalid credentials or network error', 'error');
      setError('Invalid username or password');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!forgotEmail) {
      showToast('Please enter your email address', 'error');
      return;
    }

    setForgotLoading(true);
    try {
      const response = await fetch('https://www.skccaterers.in/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail }),
      });
      
      const result = await response.json();
      setForgotLoading(false);
      
      if (response.ok) {
        setShowForgotModal(false);
        showToast('Reset code sent to Gmail', 'success');
        navigation.navigate('ResetPassword', { email: forgotEmail });
      } else {
        showToast(result.message || 'Failed to send reset link', 'error');
      }
    } catch (err) {
      setForgotLoading(false);
      showToast('Connection error. Please try again.', 'error');
    }
  };

  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
          {/* Brand hero */}
          <LinearGradient colors={Gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + 40 }]}>
            <View style={styles.decorA} />
            <View style={styles.decorB} />
            <View style={styles.logoRing}>
              <Image source={require('../assets/icon.png')} style={styles.logo} resizeMode="cover" />
            </View>
            <Text style={styles.brandTitle}>SKC Caterers</Text>
            <Text style={styles.brandSubtitle}>Orders, billing & delivery — in one place</Text>
          </LinearGradient>

          {/* Form sheet */}
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 24 }]}>
            <Text style={styles.cardTitle}>Welcome back</Text>
            <Text style={styles.cardSub}>Sign in to manage your catering business</Text>

            {!!error && (
              <View style={styles.errorBanner}>
                <AlertCircle size={16} color={Colors.error} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <Field
              icon={User}
              label="Username"
              placeholder="Enter your username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
            />

            <Field
              icon={Lock}
              label="Password"
              placeholder="Enter your password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              returnKeyType="go"
              onSubmitEditing={handleLogin}
              right={
                <Pressable onPress={() => setShowPassword(!showPassword)} hitSlop={10} accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff size={18} color={Colors.primary} /> : <Eye size={18} color={Colors.textTertiary} />}
                </Pressable>
              }
            />

            <Pressable onPress={() => setShowForgotModal(true)} hitSlop={8} style={styles.forgotLink}>
              <Text style={styles.forgotLinkText}>Forgot password?</Text>
            </Pressable>

            <Button title="Sign in" icon={ArrowRight} onPress={handleLogin} loading={loading} style={{ marginTop: 8 }} />

            <Pressable onPress={() => navigation.navigate('PinLogin')} hitSlop={8} style={styles.pinLink}>
              <Text style={styles.forgotLinkText}>Sign in with PIN instead</Text>
            </Pressable>

            <Text style={styles.footerNote}>Secured access for SKC staff only</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Forgot password sheet */}
      <Modal visible={showForgotModal} transparent animationType="slide" onRequestClose={() => setShowForgotModal(false)} statusBarTranslucent>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <Pressable style={styles.backdrop} onPress={() => !forgotLoading && setShowForgotModal(false)} />
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.modalTitle}>Reset password</Text>
            <Text style={styles.modalSub}>Enter your registered email and we'll send you a 6-digit verification code.</Text>

            <Field
              icon={Mail}
              label="Email"
              placeholder="name@example.com"
              value={forgotEmail}
              onChangeText={setForgotEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />

            <View style={styles.modalActions}>
              <Button title="Cancel" variant="secondary" onPress={() => setShowForgotModal(false)} disabled={forgotLoading} style={{ flex: 1 }} />
              <Button title="Send code" onPress={handleForgotPassword} loading={forgotLoading} style={{ flex: 1.4 }} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.primaryDark },

  hero: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingBottom: 56,
    overflow: 'hidden',
  },
  decorA: { position: 'absolute', width: 260, height: 260, borderRadius: 130, backgroundColor: 'rgba(255,255,255,0.06)', top: -80, right: -90 },
  decorB: { position: 'absolute', width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(201,151,43,0.18)', bottom: -60, left: -50 },
  logoRing: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: Colors.white,
    borderWidth: 3,
    borderColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...Shadows.large,
  },
  logo: { width: '100%', height: '100%' },
  brandTitle: { marginTop: 18, fontSize: 28, fontWeight: '800', color: Colors.white, letterSpacing: -0.6 },
  brandSubtitle: { marginTop: 6, fontSize: 14, color: 'rgba(255,255,255,0.78)', textAlign: 'center' },

  sheet: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    marginTop: -28,
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  cardTitle: { fontSize: 26, fontWeight: '800', color: Colors.text, letterSpacing: -0.6 },
  cardSub: { fontSize: 14.5, color: Colors.textSecondary, marginTop: 6, marginBottom: 24 },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.errorLight,
    padding: 12,
    borderRadius: Radii.md,
    marginBottom: 16,
  },
  errorText: { flex: 1, color: Colors.error, fontSize: 13.5, fontWeight: '600' },

  fieldGroup: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '700', color: Colors.text, marginBottom: 8 },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 54,
    paddingHorizontal: 16,
    borderRadius: Radii.lg,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1.5,
    borderColor: Colors.surfaceSubtle,
  },
  inputFocused: { backgroundColor: Colors.white, borderColor: Colors.primary },
  input: { flex: 1, fontSize: 15.5, color: Colors.text, paddingVertical: 0 },

  pinLink: { alignSelf: 'center', marginTop: 20 },

  forgotLink: { alignSelf: 'flex-end', marginTop: -4, marginBottom: 16 },
  forgotLinkText: { fontSize: 13.5, fontWeight: '700', color: Colors.primary },

  footerNote: { textAlign: 'center', fontSize: 12, color: Colors.textTertiary, marginTop: 24 },

  backdrop: { flex: 1, backgroundColor: Colors.overlay },
  modalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 10,
  },
  sheetHandle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: Colors.border, marginBottom: 18 },
  modalTitle: { fontSize: 21, fontWeight: '800', color: Colors.text, letterSpacing: -0.4 },
  modalSub: { fontSize: 14, color: Colors.textSecondary, marginTop: 6, marginBottom: 20, lineHeight: 20 },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 8 },
});

export default LoginScreen;
