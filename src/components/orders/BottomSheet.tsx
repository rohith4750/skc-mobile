import React from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Shadows, Spacing, Typography } from '../../theme/colors';

/**
 * Bottom sheet matching the filter sheet on OrdersScreen: dimmed backdrop,
 * rounded top, drag handle, title row and an optional sticky footer.
 */
export const BottomSheet = ({
  visible,
  onClose,
  title,
  subtitle,
  headerAction,
  footer,
  children,
  maxBodyHeight = 460,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerAction?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxBodyHeight?: number;
}) => {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{title}</Text>
            {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
          </View>
          {headerAction}
        </View>
        <ScrollView style={{ maxHeight: maxBodyHeight }} contentContainerStyle={{ paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
        {footer}
      </View>
    </Modal>
  );
};

/** One tappable row inside a sheet (icon tile, title, caption, optional trailing element). */
export const SheetOption = ({
  icon: Icon,
  tint = Colors.primary,
  bg = Colors.primaryLight,
  title,
  caption,
  trailing,
  onPress,
  disabled,
  destructive,
}: {
  icon: any;
  tint?: string;
  bg?: string;
  title: string;
  caption?: string;
  trailing?: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  destructive?: boolean;
}) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={title}
    style={({ pressed }) => [styles.option, pressed && { backgroundColor: Colors.surfaceSubtle }, disabled && { opacity: 0.55 }]}
  >
    <View style={[styles.optionIcon, { backgroundColor: bg }]}>
      <Icon size={20} color={tint} strokeWidth={2.2} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={[styles.optionTitle, destructive && { color: Colors.error }]}>{title}</Text>
      {!!caption && <Text style={styles.optionCaption}>{caption}</Text>}
    </View>
    {trailing}
  </Pressable>
);

/** Wait for the sheet's slide-out before presenting a native dialog (iOS can't present two at once). */
export const afterSheetClose = (fn: () => void) => setTimeout(fn, 350);

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: Colors.overlay },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radii.xxl,
    borderTopRightRadius: Radii.xxl,
    paddingHorizontal: Spacing.xl,
    paddingTop: 10,
    ...Shadows.large,
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: Colors.border, marginBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  title: { ...Typography.h2, fontSize: 20, color: Colors.text },
  subtitle: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: Radii.lg,
  },
  optionIcon: { width: 42, height: 42, borderRadius: Radii.md, alignItems: 'center', justifyContent: 'center' },
  optionTitle: { ...Typography.bodyBold, fontSize: 15, color: Colors.text },
  optionCaption: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2, lineHeight: 16 },
});
