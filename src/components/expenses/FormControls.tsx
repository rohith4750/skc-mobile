import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  TextInputProps,
  StyleProp,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, X } from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing, Typography } from '../../theme/colors';

/* Inputs mirror NewOrderScreen's Field / PickerButton / Segmented so forms look identical app-wide. */

type FieldProps = Omit<TextInputProps, 'style'> & {
  label?: string;
  icon?: any;
  prefix?: string;
  hint?: string;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
};

export const Field = ({ label, icon: Icon, prefix, hint, style, inputStyle, multiline, onFocus, onBlur, ...props }: FieldProps) => {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.fieldWrap, style]}>
      {!!label && <Text style={styles.fieldLabel}>{label}</Text>}
      <View
        style={[
          styles.fieldBox,
          multiline && styles.fieldBoxMultiline,
          focused && styles.fieldBoxFocused,
          props.editable === false && { opacity: 0.6 },
        ]}
      >
        {Icon && <Icon size={16} color={focused ? Colors.primary : Colors.textTertiary} style={multiline ? { marginTop: 14 } : undefined} />}
        {!!prefix && <Text style={styles.fieldPrefix}>{prefix}</Text>}
        <TextInput
          style={[styles.fieldInput, multiline && styles.fieldInputMultiline, inputStyle]}
          placeholderTextColor={Colors.textTertiary}
          multiline={multiline}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...props}
        />
      </View>
      {!!hint && <Text style={styles.fieldHint}>{hint}</Text>}
    </View>
  );
};

export const PickerButton = ({
  label,
  icon: Icon,
  value,
  placeholder,
  onPress,
  trailing,
  style,
  accessibilityLabel,
}: {
  label: string;
  icon: any;
  value?: string;
  placeholder?: string;
  onPress: () => void;
  trailing?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) => (
  <View style={[styles.fieldWrap, style]}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      style={({ pressed }) => [styles.fieldBox, pressed && { opacity: 0.7 }]}
    >
      <Icon size={16} color={value ? Colors.primary : Colors.textTertiary} />
      <Text style={[styles.fieldInput, !value && { color: Colors.textTertiary }]} numberOfLines={1}>
        {value || placeholder}
      </Text>
      {trailing}
    </Pressable>
  </View>
);

export const Segmented = <T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; color?: string }[];
  value: T;
  onChange: (v: T) => void;
}) => (
  <View style={styles.segmented}>
    {options.map((o) => {
      const active = value === o.value;
      return (
        <Pressable
          key={o.value}
          onPress={() => onChange(o.value)}
          style={[styles.segment, active && styles.segmentActive]}
          accessibilityRole="button"
          accessibilityState={{ selected: active }}
        >
          <Text
            style={[styles.segmentText, active && styles.segmentTextActive, active && !!o.color && { color: o.color }]}
            numberOfLines={1}
          >
            {o.label}
          </Text>
        </Pressable>
      );
    })}
  </View>
);

/** Selectable list row (event pickers). */
export const OptionRow = ({
  title,
  subtitle,
  selected,
  onPress,
  icon: Icon,
}: {
  title: string;
  subtitle?: string;
  selected?: boolean;
  onPress: () => void;
  icon?: any;
}) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityState={{ selected: !!selected }}
    style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && { opacity: 0.7 }]}
  >
    {Icon && (
      <View style={[styles.optionIcon, selected && { backgroundColor: Colors.white }]}>
        <Icon size={16} color={selected ? Colors.primary : Colors.textSecondary} />
      </View>
    )}
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={[styles.optionTitle, selected && { color: Colors.primary }]} numberOfLines={1}>
        {title}
      </Text>
      {!!subtitle && (
        <Text style={styles.optionSubtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      )}
    </View>
    {selected && <CheckCircle2 size={18} color={Colors.primary} />}
  </Pressable>
);

/** Bottom sheet shell — same look as the sheets on Orders / New Order. */
export const Sheet = ({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) => {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, Shadows.large, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.sheetTitle} numberOfLines={1}>{title}</Text>
              {!!subtitle && <Text style={styles.sheetSubtitle} numberOfLines={1}>{subtitle}</Text>}
            </View>
            <Pressable onPress={onClose} hitSlop={6} style={styles.sheetClose} accessibilityRole="button" accessibilityLabel="Close">
              <X size={18} color={Colors.text} />
            </Pressable>
          </View>
          <ScrollView
            style={{ maxHeight: height * (footer ? 0.6 : 0.68) }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingTop: 16, paddingBottom: 4 }}
          >
            {children}
          </ScrollView>
          {!!footer && <View style={styles.sheetFooter}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  fieldWrap: { marginBottom: 14 },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: Colors.text, marginBottom: 8 },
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
  fieldPrefix: { fontSize: 15, fontWeight: '700', color: Colors.textSecondary },
  fieldInput: { flex: 1, fontSize: 15, color: Colors.text, paddingVertical: 12 },
  fieldInputMultiline: { minHeight: 84, textAlignVertical: 'top' },
  fieldHint: { ...Typography.caption, color: Colors.textSecondary, marginTop: 6 },

  segmented: { flexDirection: 'row', backgroundColor: Colors.surfaceSubtle, borderRadius: Radii.md, padding: 4, marginBottom: 14 },
  segment: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  segmentActive: { backgroundColor: Colors.white, ...Shadows.small },
  segmentText: { fontSize: 13.5, fontWeight: '600', color: Colors.textSecondary },
  segmentTextActive: { color: Colors.primary, fontWeight: '800' },

  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.md,
    marginBottom: 4,
  },
  optionSelected: { backgroundColor: Colors.primaryLight },
  optionIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTitle: { ...Typography.bodyBold, color: Colors.text },
  optionSubtitle: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },

  backdrop: { flex: 1, backgroundColor: Colors.overlay },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radii.xxl,
    borderTopRightRadius: Radii.xxl,
    paddingHorizontal: Spacing.xl,
    paddingTop: 10,
  },
  sheetHandle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: Colors.border, marginBottom: 14 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: Colors.text, letterSpacing: -0.4 },
  sheetSubtitle: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  sheetClose: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sheetFooter: {
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
  },
});
