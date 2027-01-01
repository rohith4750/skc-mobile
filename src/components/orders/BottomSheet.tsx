import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Colors, Radii, Typography } from '../../theme/colors';
import { AppSheet } from '../ui';

/**
 * Bottom sheet backed by the unified animated AppSheet (fading backdrop,
 * spring slide, swipe-down-to-dismiss).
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
}) => (
  <AppSheet
    visible={visible}
    onClose={onClose}
    title={title}
    subtitle={subtitle}
    headerAction={headerAction}
    footer={footer}
    maxBodyHeight={maxBodyHeight}
    avoidKeyboard={false}
  >
    {children}
  </AppSheet>
);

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
export const afterSheetClose = (fn: () => void) => setTimeout(fn, 240);

const styles = StyleSheet.create({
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
