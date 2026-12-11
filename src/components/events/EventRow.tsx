import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Clock, MapPin, Users } from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../theme/colors';
import { PressableScale, StatusBadge, getStatusMeta } from '../ui';
import { CalendarEntry, formatTime } from './eventUtils';

type Props = {
  entry: CalendarEntry;
  onPress?: () => void;
};

/** One catering event on one day: title, meal sessions with times, venue, plates and status. */
const EventRow = ({ entry, onPress }: Props) => {
  const meta = getStatusMeta(entry.status);
  const cancelled = entry.status.toLowerCase() === 'cancelled';
  const serial = entry.order?.serialNumber;

  return (
    <PressableScale
      onPress={onPress}
      style={styles.card}
      scaleTo={0.985}
      accessibilityLabel={`${entry.title}, ${meta.label}`}
    >
      <View style={[styles.accent, { backgroundColor: meta.color }]} />
      <View style={styles.body}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, cancelled && styles.struck]} numberOfLines={1}>
              {entry.title}
            </Text>
            {(!!entry.subtitle || !!serial) && (
              <Text style={styles.subtitle} numberOfLines={1}>
                {[serial ? `#${serial}` : '', entry.subtitle].filter(Boolean).join(' · ')}
              </Text>
            )}
          </View>
          <StatusBadge status={entry.status} size="sm" />
        </View>

        {entry.sessions.length > 0 && (
          <View style={styles.mealRow}>
            {entry.sessions.map((s) => (
              <View key={s.key} style={styles.mealPill}>
                <Text style={styles.mealPillText} numberOfLines={1}>
                  {s.label}
                  {s.time ? ` · ${formatTime(s.time)}` : ''}
                </Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.metaRow}>
          {entry.sessions.length === 0 && !!entry.sortTime && (
            <View style={styles.metaItem}>
              <Clock size={13} color={Colors.textTertiary} />
              <Text style={styles.metaText}>{formatTime(entry.sortTime)}</Text>
            </View>
          )}
          {entry.plates > 0 && (
            <View style={styles.metaItem}>
              <Users size={13} color={Colors.textTertiary} />
              <Text style={styles.metaText}>{entry.plates.toLocaleString('en-IN')} plates</Text>
            </View>
          )}
          {!!entry.venue && (
            <View style={[styles.metaItem, { flexShrink: 1 }]}>
              <MapPin size={13} color={Colors.textTertiary} />
              <Text style={[styles.metaText, { flexShrink: 1 }]} numberOfLines={1}>
                {entry.venue}
              </Text>
            </View>
          )}
        </View>
      </View>
    </PressableScale>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    marginBottom: 10,
    overflow: 'hidden',
    minHeight: 64,
    ...Shadows.small,
  },
  accent: { width: 4 },
  body: { flex: 1, paddingVertical: 12, paddingHorizontal: 14, gap: 8 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { fontSize: 15, fontWeight: '700', color: Colors.text, letterSpacing: -0.2 },
  struck: { textDecorationLine: 'line-through', color: Colors.textSecondary },
  subtitle: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },
  mealRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  mealPill: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: Radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
    maxWidth: '100%',
  },
  mealPillText: { fontSize: 11.5, fontWeight: '700', color: Colors.textSecondary },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 4 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 12.5, color: Colors.textSecondary, fontWeight: '500' },
});

export default EventRow;
