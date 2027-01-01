import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TextInputProps,
  TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { User, Phone, Mail, MapPin, StickyNote, Check, AlertCircle } from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing, Typography } from '../theme/colors';
import { useCreateCustomerMutation, useUpdateCustomerMutation } from '../services/customerApi';
import { useToast } from '../components/Toast';
import { Avatar, Button, ScreenHeader } from '../components/ui';

type FormData = {
  name: string;
  phone: string;
  email: string;
  address: string;
  message: string;
};

type FormErrors = Partial<Record<keyof FormData, string>>;

// Mirrors the server-side checks in the web app (lib/validation.ts) so the user
// sees the problem inline instead of a generic "failed to save".
const PHONE_RE = /^[0-9+\-() ]{8,15}$/;
const hasPhoneDigits = (v: string) => {
  const digits = v.replace(/\D/g, '').length;
  return PHONE_RE.test(v) && digits >= 8 && digits <= 15;
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validate = (data: FormData): FormErrors => {
  const errors: FormErrors = {};
  if (!data.name.trim()) errors.name = 'Enter the customer name';
  if (!data.phone.trim()) errors.phone = 'Enter a phone number';
  else if (!hasPhoneDigits(data.phone.trim())) errors.phone = 'Enter a valid phone number (8–15 digits)';
  if (data.email.trim() && !EMAIL_RE.test(data.email.trim())) errors.email = 'Enter a valid email address';
  if (!data.address.trim()) errors.address = 'Enter the delivery address';
  return errors;
};

const CustomerFormScreen = ({ route, navigation }: any) => {
  const editCustomer = route.params?.customer;
  const isEditing = !!editCustomer;
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();

  const [createCustomer] = useCreateCustomerMutation();
  const [updateCustomer] = useUpdateCustomerMutation();
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [formData, setFormData] = useState<FormData>({
    name: '',
    phone: '',
    email: '',
    address: '',
    message: '',
  });

  const phoneRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const addressRef = useRef<TextInputInstance>(null);
  const notesRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (isEditing) {
      setFormData({
        name: editCustomer.name || '',
        phone: editCustomer.phone || '',
        email: editCustomer.email || '',
        address: editCustomer.address || '',
        message: (editCustomer as any).message || '',
      });
    }
  }, [editCustomer, isEditing]);

  // Errors only appear after the first save attempt, then update live as the user fixes them.
  const errors = submitted ? validate(formData) : {};

  const setField = (field: keyof FormData) => (text: string) =>
    setFormData((prev) => ({ ...prev, [field]: text }));

  const handleBack = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home'));

  const handleSave = async () => {
    setSubmitted(true);
    const found = validate(formData);
    if (Object.keys(found).length > 0) {
      showToast('Please fix the highlighted fields', 'error');
      return;
    }

    const body = {
      name: formData.name.trim(),
      phone: formData.phone.trim(),
      email: formData.email.trim(),
      address: formData.address.trim(),
      message: formData.message.trim(),
    };

    setLoading(true);
    try {
      if (isEditing) {
        await updateCustomer({ id: editCustomer.id, body }).unwrap();
        showToast('Customer updated', 'success');
      } else {
        await createCustomer(body).unwrap();
        showToast('Customer added', 'success');
      }
      navigation.goBack();
    } catch (error: any) {
      console.error('Error saving customer:', error);
      const msg = error?.data?.error || 'Failed to save customer. Please check your data.';
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={isEditing ? 'Edit customer' : 'New customer'}
        subtitle={isEditing ? editCustomer.name || 'Update contact details' : 'Add a contact for orders & deliveries'}
        onBack={handleBack}
      />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          {/* Live preview — makes it obvious who you're editing */}
          <View style={styles.preview}>
            <Avatar name={formData.name || '?'} size={52} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.previewName, !formData.name.trim() && { color: Colors.textTertiary }]} numberOfLines={1}>
                {formData.name.trim() || 'Customer name'}
              </Text>
              <Text style={styles.previewMeta} numberOfLines={1}>
                {formData.phone.trim() || 'Phone number'}
              </Text>
            </View>
          </View>

          <Text style={styles.groupLabel}>Contact</Text>
          <View style={styles.card}>
            <Field
              label="Full name"
              required
              icon={User}
              value={formData.name}
              onChangeText={setField('name')}
              placeholder="Customer name"
              autoCapitalize="words"
              returnKeyType="next"
              onSubmitEditing={() => phoneRef.current?.focus()}
              submitBehavior="submit"
              error={errors.name}
            />
            <Field
              ref={phoneRef}
              label="Phone number"
              required
              icon={Phone}
              value={formData.phone}
              onChangeText={setField('phone')}
              placeholder="10-digit mobile number"
              keyboardType="phone-pad"
              maxLength={15}
              returnKeyType="next"
              onSubmitEditing={() => emailRef.current?.focus()}
              submitBehavior="submit"
              error={errors.phone}
            />
            <Field
              ref={emailRef}
              label="Email"
              hint="Optional"
              icon={Mail}
              value={formData.email}
              onChangeText={setField('email')}
              placeholder="name@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              onSubmitEditing={() => addressRef.current?.focus()}
              submitBehavior="submit"
              error={errors.email}
              last
            />
          </View>

          <Text style={styles.groupLabel}>Delivery address</Text>
          <View style={styles.card}>
            <Field
              ref={addressRef}
              label="Address"
              required
              icon={MapPin}
              value={formData.address}
              onChangeText={setField('address')}
              placeholder="House / building, street, area, city"
              multiline
              error={errors.address}
              last
            />
          </View>

          <Text style={styles.groupLabel}>Notes</Text>
          <View style={styles.card}>
            <Field
              ref={notesRef}
              label="Internal notes"
              hint="Optional"
              icon={StickyNote}
              value={formData.message}
              onChangeText={setField('message')}
              placeholder="Preferences, landmarks, dietary notes…"
              multiline
              last
            />
          </View>
        </ScrollView>

        {/* Sticky save bar */}
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Button
            title={isEditing ? 'Save changes' : 'Save customer'}
            icon={Check}
            onPress={handleSave}
            loading={loading}
            style={{ flex: 1 }}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

/* ---------------- Field — same look as the inputs in NewOrderScreen ---------------- */

type FieldProps = TextInputProps & {
  label: string;
  icon: any;
  required?: boolean;
  hint?: string;
  error?: string;
  last?: boolean;
};

const Field = React.forwardRef<TextInputInstance, FieldProps>(
  ({ label, icon: Icon, required, hint, error, last, multiline, style, ...props }, ref) => {
    const [focused, setFocused] = useState(false);
    const iconColor = error ? Colors.error : focused ? Colors.primary : Colors.textTertiary;
    return (
      <View style={[!last && { marginBottom: 16 }]}>
        <View style={styles.labelRow}>
          <Text style={styles.fieldLabel}>
            {label}
            {required && <Text style={{ color: Colors.primary }}> *</Text>}
          </Text>
          {!!hint && <Text style={styles.fieldHint}>{hint}</Text>}
        </View>
        <View
          style={[
            styles.fieldBox,
            multiline && styles.fieldBoxMultiline,
            focused && styles.fieldBoxFocused,
            !!error && styles.fieldBoxError,
          ]}
        >
          <Icon size={16} color={iconColor} style={multiline ? { marginTop: 15 } : undefined} />
          <TextInput
            ref={ref}
            style={[styles.fieldInput, multiline && styles.fieldInputMultiline, style]}
            placeholderTextColor={Colors.textTertiary}
            accessibilityLabel={label}
            {...props}
            multiline={multiline}
            onFocus={(e) => {
              setFocused(true);
              props.onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              props.onBlur?.(e);
            }}
          />
        </View>
        {!!error && (
          <View style={styles.errorRow}>
            <AlertCircle size={13} color={Colors.error} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scrollContent: { padding: Spacing.screen, paddingBottom: 32 },

  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    borderWidth: 1.5,
    borderColor: Colors.primarySoft,
    ...Shadows.small,
  },
  previewName: { fontSize: 17, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  previewMeta: { fontSize: 13, color: Colors.textSecondary, marginTop: 2 },

  groupLabel: {
    ...Typography.overline,
    color: Colors.textSecondary,
    marginTop: 22,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    ...Shadows.small,
  },

  labelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: Colors.text, flexShrink: 1 },
  fieldHint: { fontSize: 12, fontWeight: '500', color: Colors.textTertiary },
  fieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: Radii.md,
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1.5,
    borderColor: Colors.surfaceSubtle,
  },
  fieldBoxMultiline: { alignItems: 'flex-start' },
  fieldBoxFocused: { backgroundColor: Colors.white, borderColor: Colors.primary },
  fieldBoxError: { backgroundColor: Colors.errorLight, borderColor: Colors.error },
  fieldInput: { flex: 1, fontSize: 15, color: Colors.text, paddingVertical: 12 },
  fieldInputMultiline: { minHeight: 88, textAlignVertical: 'top', paddingTop: 13 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  errorText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: Colors.error },

  bottomBar: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.screen,
    paddingTop: 12,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    ...Shadows.large,
  },
});

export default CustomerFormScreen;
