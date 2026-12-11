import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet, Switch, TextInputProps, StyleProp, ViewStyle, TextStyle } from 'react-native';
import { Colors, Radii, Shadows, Spacing } from '../../theme/colors';

/**
 * Form primitives that match the NewOrderScreen field style (filled, rounded input,
 * maroon focus ring) so every form in the app reads the same.
 */

type FieldProps = TextInputProps & {
  label?: string;
  icon?: any;
  prefix?: string;
  suffix?: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
};

export const Field = ({ label, icon: Icon, prefix, suffix, hint, error, required, style, inputStyle, multiline, ...props }: FieldProps) => {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.wrap, style]}>
      {!!label && (
        <Text style={styles.label} numberOfLines={1}>
          {label}
          {required && <Text style={{ color: Colors.primary }}> *</Text>}
        </Text>
      )}
      <View
        style={[
          styles.box,
          multiline && styles.boxMultiline,
          focused && styles.boxFocused,
          !!error && styles.boxError,
          props.editable === false && { opacity: 0.6 },
        ]}
      >
        {Icon && (
          <Icon
            size={16}
            color={error ? Colors.error : focused ? Colors.primary : Colors.textTertiary}
            style={multiline ? { marginTop: 15 } : undefined}
          />
        )}
        {!!prefix && <Text style={styles.affix}>{prefix}</Text>}
        <TextInput
          style={[styles.input, multiline && styles.inputMultiline, inputStyle]}
          placeholderTextColor={Colors.textTertiary}
          multiline={multiline}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
        />
        {!!suffix && <Text style={styles.affix}>{suffix}</Text>}
      </View>
      {!!error ? (
        <Text style={styles.error}>{error}</Text>
      ) : !!hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
};

export const FormSection = ({
  title,
  subtitle,
  icon: Icon,
  children,
  style,
}: {
  title: string;
  subtitle?: string;
  icon?: any;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) => (
  <View style={[styles.card, style]}>
    <View style={styles.sectionHead}>
      {Icon && (
        <View style={styles.sectionIcon}>
          <Icon size={16} color={Colors.primary} strokeWidth={2.2} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {!!subtitle && <Text style={styles.sectionSubtitle}>{subtitle}</Text>}
      </View>
    </View>
    {children}
  </View>
);

export const ToggleRow = ({
  label,
  description,
  value,
  onValueChange,
  tint = Colors.primary,
  last,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  tint?: string;
  last?: boolean;
}) => (
  <View style={[styles.toggleRow, !last && styles.toggleDivider]}>
    <View style={{ flex: 1 }}>
      <Text style={styles.toggleLabel}>{label}</Text>
      {!!description && <Text style={styles.toggleDesc}>{description}</Text>}
    </View>
    <Switch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: Colors.border, true: tint }}
      thumbColor={Colors.white}
      ios_backgroundColor={Colors.border}
      accessibilityLabel={label}
    />
  </View>
);

export const fieldStyles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '700', color: Colors.text, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

const styles = StyleSheet.create({
  wrap: { marginBottom: 14 },
  label: fieldStyles.label,
  box: {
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
  boxMultiline: { alignItems: 'flex-start' },
  boxFocused: { backgroundColor: Colors.white, borderColor: Colors.primary },
  boxError: { backgroundColor: Colors.errorLight, borderColor: Colors.error },
  affix: { fontSize: 15, fontWeight: '700', color: Colors.textSecondary },
  input: { flex: 1, fontSize: 15, color: Colors.text, paddingVertical: 12 },
  inputMultiline: { minHeight: 84, textAlignVertical: 'top', paddingTop: 13 },
  hint: { fontSize: 12, color: Colors.textTertiary, marginTop: 6, lineHeight: 16 },
  error: { fontSize: 12, fontWeight: '600', color: Colors.error, marginTop: 6 },

  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    ...Shadows.small,
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  sectionIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: Colors.text, letterSpacing: -0.2 },
  sectionSubtitle: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 1 },

  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  toggleDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  toggleLabel: { fontSize: 15, fontWeight: '700', color: Colors.text },
  toggleDesc: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2, lineHeight: 17 },
});
