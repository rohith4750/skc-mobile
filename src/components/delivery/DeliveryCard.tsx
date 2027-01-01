import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Phone, Navigation, MapPin, Users, Clock } from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing } from '../../theme/colors';
import { PressableScale, StatusBadge } from '../ui';
import { DeliveryStop, formatDayLabel, isOutForDelivery } from './deliveryStops';

type Props = {
  stop: DeliveryStop;
  todayKey: string;
  onPress?: () => void;
  onCall: () => void;
  onRoute: () => void;
  muted?: boolean;
};

const DeliveryCard = ({ stop, todayKey, onPress, onCall, onRoute, muted }: Props) => {
  const isToday = stop.dateKey === todayKey;
  const out = isOutForDelivery(stop.status);
  const dayLabel = formatDayLabel(stop.date, todayKey);
  const timeMatch = (stop.timeLabel || '').match(/^(\d{1,2}:\d{2})\s+(AM|PM)$/i);
  const timeMain = timeMatch ? timeMatch[1] : stop.timeLabel || '';
  const timeSuffix = timeMatch ? timeMatch[2].toUpperCase() : '';
  const subtitleParts = [stop.customerName, stop.sessionLabel || stop.eventName].filter(Boolean);

  const body = (
    <>
      <View style={styles.top}>
        {/* Time block — the first thing a driver needs */}
        <View style={[styles.timeBox, isToday && styles.timeBoxToday, out && styles.timeBoxOut, muted && styles.timeBoxMuted]}>
          {stop.timeLabel ? (
            <>
              <Text style={[styles.timeMain, (isToday || out) && styles.timeMainOnTint]} numberOfLines={1} adjustsFontSizeToFit>
                {timeMain}
              </Text>
              {!!timeSuffix && <Text style={[styles.timeSuffix, (isToday || out) && styles.timeSuffixOnTint]}>{timeSuffix}</Text>}
            </>
          ) : (
            <Clock size={20} color={isToday || out ? Colors.primary : Colors.textTertiary} />
          )}
        </View>

        <View style={styles.info}>
          <Text style={styles.dayLabel} numberOfLines={1}>
            {dayLabel}
            {!stop.timeLabel ? ' · time not set' : ''}
          </Text>
          <Text style={[styles.venue, !stop.venue && styles.venueMissing]} numberOfLines={2}>
            {stop.venue || 'Venue not set'}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitleParts.join(' · ')}
          </Text>
        </View>
      </View>

      {!!stop.addressLine && (
        <View style={styles.addressRow}>
          <MapPin size={14} color={Colors.textTertiary} style={{ marginTop: 2 }} />
          <Text style={styles.addressText} numberOfLines={2}>{stop.addressLine}</Text>
        </View>
      )}

      <View style={styles.metaRow}>
        <StatusBadge status={stop.status} size="sm" />
        <Text style={styles.orderId}>#{stop.order.id.slice(-6).toUpperCase()}</Text>
        {!!stop.guests && (
          <View style={styles.guests}>
            <Users size={12} color={Colors.textSecondary} />
            <Text style={styles.guestsText}>{stop.guests}</Text>
          </View>
        )}
      </View>

      <View style={styles.actions}>
        <PressableScale
          style={[styles.actionBtn, styles.callBtn]}
          onPress={onCall}
          disabled={!stop.phone}
          scaleTo={0.95}
          accessibilityLabel={`Call ${stop.customerName}`}
        >
          <Phone size={16} color={Colors.primary} strokeWidth={2.3} />
          <Text style={[styles.actionText, { color: Colors.primary }]} numberOfLines={1}>Call</Text>
        </PressableScale>
        <PressableScale
          style={[styles.actionBtn, styles.routeBtn]}
          onPress={onRoute}
          disabled={!stop.routeQuery}
          scaleTo={0.95}
          accessibilityLabel={`Directions to ${stop.venue || 'venue'}`}
        >
          <Navigation size={16} color={Colors.white} strokeWidth={2.3} />
          <Text style={[styles.actionText, { color: Colors.white }]} numberOfLines={1}>Route</Text>
        </PressableScale>
      </View>
    </>
  );

  return onPress ? (
    <PressableScale style={[styles.card, out && styles.cardOut]} onPress={onPress} scaleTo={0.985}>
      {body}
    </PressableScale>
  ) : (
    <View style={[styles.card, out && styles.cardOut]}>{body}</View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderWidth: 1.5,
    borderColor: Colors.surface,
    ...Shadows.small,
  },
  cardOut: { borderColor: Colors.borderGold },

  top: { flexDirection: 'row', gap: 12 },
  timeBox: {
    width: 64,
    minHeight: 64,
    borderRadius: Radii.lg,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  timeBoxToday: { backgroundColor: Colors.primaryLight },
  timeBoxOut: { backgroundColor: Colors.accentLight },
  // Past-dated but still open — tint amber so it reads as "needs attention".
  timeBoxMuted: { backgroundColor: Colors.warningLight },
  timeMain: { fontSize: 18, fontWeight: '800', color: Colors.text, letterSpacing: -0.5 },
  timeMainOnTint: { color: Colors.primary },
  timeSuffix: { fontSize: 11, fontWeight: '800', color: Colors.textSecondary, marginTop: 1, letterSpacing: 0.4 },
  timeSuffixOnTint: { color: Colors.primary },

  info: { flex: 1, minWidth: 0 },
  dayLabel: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary },
  venue: { fontSize: 16, fontWeight: '800', color: Colors.text, letterSpacing: -0.3, marginTop: 2, lineHeight: 21 },
  venueMissing: { color: Colors.textTertiary, fontStyle: 'italic', fontWeight: '700' },
  subtitle: { fontSize: 13, color: Colors.textSecondary, marginTop: 3 },

  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 12,
    padding: 10,
    borderRadius: Radii.md,
    backgroundColor: Colors.background,
  },
  addressText: { flex: 1, fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },

  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  orderId: { fontSize: 12, fontWeight: '700', color: Colors.textTertiary, letterSpacing: 0.3 },
  guests: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' },
  guestsText: { fontSize: 12, fontWeight: '700', color: Colors.textSecondary },

  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  actionBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
  },
  callBtn: { backgroundColor: Colors.surface, borderColor: Colors.primarySoft },
  routeBtn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  actionText: { fontSize: 14, fontWeight: '700' },
});

export default DeliveryCard;
