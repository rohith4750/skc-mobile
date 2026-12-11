import React from 'react';
import { StyleSheet, Text, View, StyleProp, ViewStyle } from 'react-native';
import { Colors, Radii, Shadows, Spacing, Typography } from '../../theme/colors';
import { PressableScale } from '../ui';

/** Small coloured pill — same visual language as StatusBadge, for non-order statuses. */
export const Pill = ({
  label,
  color,
  bg,
  icon: Icon,
  dot,
}: {
  label: string;
  color: string;
  bg: string;
  icon?: any;
  dot?: boolean;
}) => (
  <View style={[styles.pill, { backgroundColor: bg }]}>
    {dot && <View style={[styles.pillDot, { backgroundColor: color }]} />}
    {Icon && <Icon size={11} color={color} strokeWidth={2.4} />}
    <Text style={[styles.pillText, { color }]} numberOfLines={1}>
      {label}
    </Text>
  </View>
);

/** Square 44×44 icon action used on list cards (call / WhatsApp / share). */
export const QuickAction = ({
  icon: Icon,
  onPress,
  color,
  bg,
  accessibilityLabel,
  disabled,
}: {
  icon: any;
  onPress: () => void;
  color: string;
  bg: string;
  accessibilityLabel: string;
  disabled?: boolean;
}) => (
  <PressableScale
    onPress={onPress}
    style={[styles.quick, { backgroundColor: bg }]}
    scaleTo={0.92}
    accessibilityLabel={accessibilityLabel}
    disabled={disabled}
    hitSlop={4}
  >
    <Icon size={19} color={color} strokeWidth={2.2} />
  </PressableScale>
);

/** Labelled contact tile (icon over label) for detail screens. */
export const ContactTile = ({
  icon: Icon,
  label,
  onPress,
  color,
  bg,
  disabled,
}: {
  icon: any;
  label: string;
  onPress: () => void;
  color: string;
  bg: string;
  disabled?: boolean;
}) => (
  <PressableScale
    onPress={onPress}
    style={[styles.contactTile, { backgroundColor: bg }]}
    scaleTo={0.95}
    accessibilityLabel={label}
    disabled={disabled}
  >
    <Icon size={20} color={color} strokeWidth={2.2} />
    <Text style={[styles.contactLabel, { color }]} numberOfLines={1}>
      {label}
    </Text>
  </PressableScale>
);

/** Compact metric tile for summary strips. */
export const StatTile = ({
  label,
  value,
  tone = Colors.text,
  style,
}: {
  label: string;
  value: string | number;
  tone?: string;
  style?: StyleProp<ViewStyle>;
}) => (
  <View style={[styles.stat, style]}>
    <Text style={[styles.statValue, { color: tone }]} numberOfLines={1} adjustsFontSizeToFit>
      {value}
    </Text>
    <Text style={styles.statLabel} numberOfLines={1}>
      {label}
    </Text>
  </View>
);

/** Icon + label/value row for detail cards. */
export const InfoRow = ({
  icon: Icon,
  label,
  value,
  onPress,
  last,
}: {
  icon: any;
  label: string;
  value: string;
  onPress?: () => void;
  last?: boolean;
}) => {
  const body = (
    <View style={[styles.infoRow, !last && styles.infoRowBorder]}>
      <View style={styles.infoIcon}>
        <Icon size={16} color={Colors.primary} strokeWidth={2.2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={[styles.infoValue, onPress && { color: Colors.primary }]} selectable={!onPress}>
          {value}
        </Text>
      </View>
    </View>
  );
  return onPress ? (
    <PressableScale onPress={onPress} scaleTo={0.985} accessibilityLabel={`${label}: ${value}`}>
      {body}
    </PressableScale>
  ) : (
    body
  );
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    alignSelf: 'flex-start',
    maxWidth: 180,
  },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: '700' },

  quick: {
    width: 44,
    height: 44,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },

  contactTile: {
    flex: 1,
    minHeight: 64,
    borderRadius: Radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 6,
  },
  contactLabel: { fontSize: 12.5, fontWeight: '700' },

  stat: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    ...Shadows.small,
  },
  statValue: { ...Typography.h2, fontWeight: '800' },
  statLabel: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },

  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 44 },
  infoRowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  infoIcon: {
    width: 34,
    height: 34,
    borderRadius: Radii.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoLabel: { ...Typography.caption, color: Colors.textTertiary },
  infoValue: { ...Typography.body, color: Colors.text, marginTop: 1 },
});
