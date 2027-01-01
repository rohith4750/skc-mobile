import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Alert, Pressable, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, Check, Eye, EyeOff, KeyRound, Lock, Mail, Shuffle, Trash2, User } from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing, Typography } from '../theme/colors';
import { Button, Card, PressableScale, ScreenHeader } from '../components/ui';
import { ErrorBanner, FormField, Pill, ToggleRow, getAppUserRoleMeta, tones } from '../components/team';
import { PIN_LENGTH, assignableRoles, isValidEmail, isValidPin, normalizeRole } from '../components/team/userRules';
import { useToast } from '../components/Toast';
import { useAuth } from '../services/AuthContext';
import { AppUser, AppUserRole, getApiErrorMessage, useCreateAppUserMutation, useUpdateAppUserMutation } from '../services/teamApi';

type Errors = Partial<Record<'username' | 'email' | 'password' | 'pin' | 'role', string>>;

const generatePin = () => {
  // Avoid trivially guessable PINs (all same digit / straight runs).
  for (;;) {
    const pin = Array.from({ length: PIN_LENGTH }, () => Math.floor(Math.random() * 10)).join('');
    if (/^(\d)\1+$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) continue;
    return pin;
  }
};

const UserFormScreen = ({ navigation, route }: any) => {
  const editing: AppUser | undefined = route?.params?.user;
  const isEdit = !!editing;
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const { user: me } = useAuth();
  const roles = assignableRoles(me?.role);
  const isSelf = !!editing && me?.id === editing.id;

  const editingRole = normalizeRole(editing?.role);
  const hasKnownEditingRole = !!editingRole && roles.includes(editingRole as AppUserRole);

  const initialRole = useMemo<AppUserRole>(() => {
    if (hasKnownEditingRole) return editingRole as AppUserRole;
    if (isEdit && editingRole) return editingRole as AppUserRole;
    return roles.includes('admin') ? 'admin' : roles[0] || 'transport';
  }, [editingRole, hasKnownEditingRole, isEdit, roles]);

  const [username, setUsername] = useState(editing?.username || '');
  const [email, setEmail] = useState(editing?.email || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<AppUserRole>(initialRole);
  const [isActive, setIsActive] = useState(editing ? !!editing.isActive : true);
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [hasPin, setHasPin] = useState(!!editing?.hasMobilePin);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const [createUser, { isLoading: creating }] = useCreateAppUserMutation();
  const [updateUser, { isLoading: updating }] = useUpdateAppUserMutation();
  const [removingPin, setRemovingPin] = useState(false);
  const saving = creating || updating;

  const validate = (): Errors => {
    const e: Errors = {};
    if (!username.trim()) e.username = 'Username is required';
    if (!email.trim()) e.email = 'Email is required';
    else if (!isValidEmail(email)) e.email = 'Enter a valid email address';
    if (!isEdit && password.trim().length < 6) e.password = 'Password must be at least 6 characters';
    if (isEdit && password.length > 0 && password.trim().length < 6) e.password = 'Password must be at least 6 characters';
    if (pin.length > 0 && !isValidPin(pin)) e.pin = `PIN must be exactly ${PIN_LENGTH} digits`;
    // Allow keeping an existing legacy/unlisted role untouched when editing.
    const keepingLegacyRole = isEdit && role === editingRole;
    if (!keepingLegacyRole && !roles.includes(role)) e.role = 'You cannot assign this role';
    return e;
  };

  const handleError = (err: any, fallback: string) => {
    const msg = getApiErrorMessage(err, fallback);
    if (err?.status === 409 && /pin/i.test(msg)) {
      setErrors((prev) => ({ ...prev, pin: msg }));
      setFormError(null);
    } else if (err?.status === 409) {
      setFormError(msg);
    } else if (/password/i.test(msg)) {
      setErrors((prev) => ({ ...prev, password: msg }));
    } else if (/email/i.test(msg) && err?.status === 400) {
      setErrors((prev) => ({ ...prev, email: msg }));
    } else {
      setFormError(msg);
    }
    showToast(msg, 'error');
  };

  const doSave = async () => {
    setFormError(null);
    try {
      if (isEdit && editing) {
        const body: any = { id: editing.id, username: username.trim(), email: email.trim(), isActive };
        if (role !== normalizeRole(editing.role)) body.role = role;
        if (password) body.password = password;
        if (pin) body.mobilePin = pin; // empty = keep current PIN
        await updateUser(body).unwrap();
        showToast(`${username.trim()} updated`, 'success');
      } else {
        await createUser({
          username: username.trim(),
          email: email.trim(),
          password,
          role,
          isActive,
          ...(pin ? { mobilePin: pin } : {}),
        }).unwrap();
        showToast(`${username.trim()} created`, 'success');
      }
      navigation.goBack();
    } catch (err) {
      handleError(err, isEdit ? 'Failed to update user' : 'Failed to create user');
    }
  };

  const submit = () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      setFormError('Please fix the highlighted fields.');
      return;
    }
    const warnings: string[] = [];
    const willHavePin = !!pin || (isEdit && hasPin);
    if (!willHavePin && isActive) warnings.push(`${username.trim()} has no PIN and won't be able to sign in to the mobile app.`);
    if (isSelf && role !== normalizeRole(editing?.role)) warnings.push('You are changing your own role. You may lose access to screens you can see now.');
    if (isSelf && !isActive) warnings.push('You are deactivating your own account.');
    if (warnings.length) {
      Alert.alert('Before you save', warnings.join('\n\n'), [
        { text: 'Go back', style: 'cancel' },
        { text: isEdit ? 'Save anyway' : 'Create anyway', onPress: doSave },
      ]);
      return;
    }
    doSave();
  };

  const confirmRemovePin = () => {
    if (!editing) return;
    Alert.alert(
      'Remove mobile PIN?',
      `${editing.username} will no longer be able to sign in to the mobile app until a new PIN is set. Web sign-in is not affected.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove PIN',
          style: 'destructive',
          onPress: async () => {
            setRemovingPin(true);
            try {
              await updateUser({ id: editing.id, mobilePin: null }).unwrap();
              setHasPin(false);
              setPin('');
              showToast('Mobile PIN removed', 'success');
            } catch (err) {
              handleError(err, 'Failed to remove PIN');
            } finally {
              setRemovingPin(false);
            }
          },
        },
      ]
    );
  };

  const pinStatus = hasPin
    ? { tone: tones.blue, icon: KeyRound, label: 'PIN set', text: 'This user can sign in to the mobile app. Enter a new PIN below to reset it, or leave it empty to keep the current one.' }
    : { tone: tones.orange, icon: Lock, label: 'No PIN', text: "This user can't sign in to the mobile app. Set a 6-digit PIN to give them access." };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={isEdit ? 'Edit user' : 'New user'}
        subtitle={isEdit ? editing?.email : 'Create an account for the web and mobile apps'}
        onBack={() => navigation.goBack()}
      />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <ErrorBanner message={formError} icon={AlertTriangle} />

          {/* -------- Mobile PIN (first: it's what decides app access) -------- */}
          <Card style={styles.card}>
            <View style={styles.cardTitleRow}>
              <Text style={styles.cardTitle}>Mobile app PIN</Text>
              {isEdit && <Pill label={pinStatus.label} tone={pinStatus.tone} icon={pinStatus.icon} />}
            </View>
            <Text style={styles.cardHint}>
              {isEdit ? pinStatus.text : 'Staff sign in to the mobile app with this 6-digit PIN only. Each PIN must be unique.'}
            </Text>

            <View style={[styles.pinWrap, !!errors.pin && { borderColor: Colors.error }]}>
              <TextInput
                value={pin}
                onChangeText={(t) => {
                  setPin(t.replace(/\D/g, '').slice(0, PIN_LENGTH));
                  if (errors.pin) setErrors((p) => ({ ...p, pin: undefined }));
                }}
                placeholder={isEdit && hasPin ? 'Keep current PIN' : '6-digit PIN'}
                placeholderTextColor={Colors.textTertiary}
                keyboardType="number-pad"
                maxLength={PIN_LENGTH}
                secureTextEntry={!showPin}
                autoComplete="off"
                textContentType="oneTimeCode"
                style={[styles.pinInput, pin.length === 0 && styles.pinPlaceholder]}
                accessibilityLabel="Mobile PIN"
              />
              <Pressable onPress={() => setShowPin((s) => !s)} style={styles.inlineIconBtn} hitSlop={6} accessibilityLabel={showPin ? 'Hide PIN' : 'Show PIN'}>
                {showPin ? <EyeOff size={20} color={Colors.textSecondary} /> : <Eye size={20} color={Colors.textSecondary} />}
              </Pressable>
            </View>
            <View style={styles.pinDots}>
              {Array.from({ length: PIN_LENGTH }).map((_, i) => (
                <View key={i} style={[styles.pinDot, i < pin.length && { backgroundColor: Colors.primary }]} />
              ))}
              <Text style={styles.pinCount}>
                {pin.length}/{PIN_LENGTH}
              </Text>
            </View>
            {!!errors.pin && <Text style={styles.fieldError}>{errors.pin}</Text>}

            <View style={styles.pinActions}>
              <Button
                title="Generate"
                icon={Shuffle}
                variant="ghost"
                onPress={() => {
                  setPin(generatePin());
                  setShowPin(true);
                  setErrors((p) => ({ ...p, pin: undefined }));
                }}
                style={styles.pinActionBtn}
              />
              {isEdit && hasPin && (
                <Button title="Remove PIN" icon={Trash2} variant="danger" onPress={confirmRemovePin} loading={removingPin} style={styles.pinActionBtn} />
              )}
            </View>
          </Card>

          {/* -------- Account -------- */}
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { marginBottom: 14 }]}>Account</Text>
            <FormField
              label="Username"
              required
              icon={User}
              value={username}
              onChangeText={(t) => {
                setUsername(t);
                if (errors.username) setErrors((p) => ({ ...p, username: undefined }));
              }}
              placeholder="e.g. ravi"
              autoCapitalize="none"
              autoCorrect={false}
              error={errors.username}
            />
            <FormField
              label="Email"
              required
              icon={Mail}
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
              }}
              placeholder="name@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              error={errors.email}
            />
            <FormField
              label="Password"
              required={!isEdit}
              hint={isEdit ? 'Leave empty to keep current' : 'Min. 6 characters'}
              icon={Lock}
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                if (errors.password) setErrors((p) => ({ ...p, password: undefined }));
              }}
              placeholder={isEdit ? '••••••' : 'Web sign-in password'}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              error={errors.password}
              containerStyle={{ marginBottom: 0 }}
              right={
                <Pressable onPress={() => setShowPassword((s) => !s)} style={styles.inlineIconBtn} hitSlop={6} accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff size={20} color={Colors.textSecondary} /> : <Eye size={20} color={Colors.textSecondary} />}
                </Pressable>
              }
            />
          </Card>

          {/* -------- Role -------- */}
          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Role</Text>
            <Text style={styles.cardHint}>
              {roles.length === 1
                ? 'You can only create and manage driver accounts.'
                : 'Chefs, supervisors and labour are managed in Workforce, not here.'}
            </Text>
            <View style={{ gap: 8, marginTop: 12 }}>
              {roles.map((r) => {
                const meta = getAppUserRoleMeta(r);
                const selected = role === r;
                return (
                  <PressableScale
                    key={r}
                    onPress={() => setRole(r)}
                    style={[styles.roleOption, selected && styles.roleOptionActive]}
                    scaleTo={0.98}
                    accessibilityLabel={`Role ${meta.label}`}
                  >
                    <View style={[styles.radio, selected && styles.radioActive]}>{selected && <Check size={13} color={Colors.white} strokeWidth={3} />}</View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.roleLabel, selected && { color: Colors.primary }]}>{meta.label}</Text>
                      {!!meta.description && <Text style={styles.roleDesc}>{meta.description}</Text>}
                    </View>
                  </PressableScale>
                );
              })}
            </View>
            {!!errors.role && <Text style={styles.fieldError}>{errors.role}</Text>}
          </Card>

          {/* -------- Status -------- */}
          <ToggleRow
            label="Active"
            description={isActive ? 'Can sign in to the web and mobile apps' : 'Sign-in is blocked for this account'}
            value={isActive}
            onValueChange={setIsActive}
          />
        </ScrollView>

        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Button title={isEdit ? 'Save changes' : 'Create user'} icon={Check} onPress={submit} loading={saving} />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.screen, paddingBottom: 32 },
  card: { marginBottom: 14 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { ...Typography.h3, color: Colors.text },
  cardHint: { ...Typography.caption, color: Colors.textSecondary, marginTop: 4, lineHeight: 17 },

  pinWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    minHeight: 58,
    paddingLeft: 16,
    paddingRight: 6,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  pinInput: { flex: 1, fontSize: 24, fontWeight: '800', letterSpacing: 10, color: Colors.text, paddingVertical: 10 },
  pinPlaceholder: { fontSize: 15, fontWeight: '600', letterSpacing: 0 },
  pinDots: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  pinDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.border },
  pinCount: { marginLeft: 'auto', fontSize: 12, fontWeight: '700', color: Colors.textTertiary },
  pinActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  pinActionBtn: { flex: 1, height: 46 },
  inlineIconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  fieldError: { fontSize: 12, fontWeight: '600', color: Colors.error, marginTop: 6 },

  roleOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  roleOptionActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  roleLabel: { fontSize: 14.5, fontWeight: '700', color: Colors.text },
  roleDesc: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },

  bottomBar: {
    paddingHorizontal: Spacing.screen,
    paddingTop: 12,
    backgroundColor: Colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
    ...Shadows.medium,
  },
});

export default UserFormScreen;
