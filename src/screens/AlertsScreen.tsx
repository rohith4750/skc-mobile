import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, SectionList, RefreshControl, ScrollView, Pressable } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AlertTriangle,
  BellOff,
  CalendarClock,
  CheckCheck,
  ChevronRight,
  IndianRupee,
  Package,
  ShieldAlert,
  Bell,
} from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing, Typography } from '../theme/colors';
import { Chip, EmptyState, IconButton, PressableScale, ScreenHeader, SkeletonCard, formatINRCompact } from '../components/ui';
import { dayLabel, formatTime, teamStyles, tones, Tone } from '../components/team';
import { useToast } from '../components/Toast';
import { useAuth } from '../services/AuthContext';
import { hasPermission, Permissions } from '../utils/rbac';
import { AppAlert, getApiErrorMessage, useGetAlertsQuery } from '../services/teamApi';

/* ------------------------------------------------------------------ */
/* Meta                                                                */
/* ------------------------------------------------------------------ */

const SEVERITY: Record<string, { label: string; tone: Tone; rank: number }> = {
  critical: { label: 'Critical', tone: tones.red, rank: 0 },
  high: { label: 'High', tone: tones.orange, rank: 1 },
  medium: { label: 'Medium', tone: tones.blue, rank: 2 },
  low: { label: 'Low', tone: tones.grey, rank: 3 },
};
const sevMeta = (s?: string) => SEVERITY[(s || '').toLowerCase()] || SEVERITY.low;

const TYPE_META: Record<string, { label: string; icon: any }> = {
  upcoming_event: { label: 'Orders', icon: CalendarClock },
  payment_reminder: { label: 'Payments', icon: IndianRupee },
  low_stock: { label: 'Stock', icon: Package },
  failed_login: { label: 'Sign-ins', icon: ShieldAlert },
};
const typeMeta = (t?: string) => TYPE_META[t || ''] || { label: 'Other', icon: Bell };

/** The backend puts emoji in some titles; strip leading pictographs without eating currency symbols or non-Latin text. */
const cleanTitle = (title: string) =>
  title.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/gu, '').trim() || title;

const orderIdOf = (a: AppAlert): string | null => {
  if (a.entityType === 'order' && a.entityId) return a.entityId;
  if (a.data?.orderId) return String(a.data.orderId);
  return null;
};

/* ------------------------------------------------------------------ */
/* Local read state — /api/alerts is computed live and has no read flag */
/* ------------------------------------------------------------------ */

const READ_KEY_PREFIX = 'skc_alerts_read_v1';
const MAX_READ_IDS = 500;

const useReadAlerts = (userId?: string | null) => {
  const storageKey = userId ? `${READ_KEY_PREFIX}:${userId}` : READ_KEY_PREFIX;
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    setReady(false);
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setReadIds((prev) => {
            const next = new Set(parsed);
            prev.forEach((id) => next.add(id));
            return next;
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [storageKey]);

  const markRead = useCallback((ids: string[]) => {
    setReadIds((prev) => {
      if (ids.every((id) => prev.has(id))) return prev;
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      return next;
    });
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        const current = raw ? JSON.parse(raw) : [];
        const merged = Array.from(new Set([...(Array.isArray(current) ? current : []), ...ids])).slice(-MAX_READ_IDS);
        return AsyncStorage.setItem(storageKey, JSON.stringify(merged));
      })
      .catch(() => {});
  }, [storageKey]);

  return { readIds, markRead, ready };
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

type Filter = 'all' | 'unread' | `type:${string}` | `sev:${string}`;

const AlertsScreen = ({ navigation }: any) => {
  const { showToast } = useToast();
  const { user } = useAuth();
  const canOpenOrder =
    hasPermission(user?.role, Permissions.VIEW_ORDERS_TAB) ||
    hasPermission(user?.role, Permissions.VIEW_DELIVERY_TAB) ||
    hasPermission(user?.role, Permissions.VIEW_BILLS_TAB);
  const canOpenStock = hasPermission(user?.role, Permissions.MANAGE_MENU_STOCK);
  const { data, isLoading, isFetching, error, refetch } = useGetAlertsQuery(undefined, {
    refetchOnMountOrArgChange: true,
    pollingInterval: 60000,
  });
  const { readIds, markRead, ready } = useReadAlerts(user?.id);
  const [filter, setFilter] = useState<Filter>('all');

  const alerts = data?.alerts ?? [];
  const isUnread = useCallback((a: AppAlert) => ready && !readIds.has(a.id), [ready, readIds]);
  const unreadCount = useMemo(() => alerts.filter(isUnread).length, [alerts, isUnread]);

  const typeCounts = useMemo(() => {
    const c: Record<string, number> = {};
    alerts.forEach((a) => (c[a.type] = (c[a.type] || 0) + 1));
    return c;
  }, [alerts]);

  const sevCounts = useMemo(() => {
    const c: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    alerts.forEach((a) => {
      const raw = (a.severity || 'low').toLowerCase();
      const k = raw in SEVERITY ? raw : 'low';
      c[k] += 1;
    });
    return c;
  }, [alerts]);

  const sections = useMemo(() => {
    const list = alerts.filter((a) => {
      if (filter === 'all') return true;
      if (filter === 'unread') return isUnread(a);
      if (filter.startsWith('type:')) return a.type === filter.slice(5);
      if (filter.startsWith('sev:')) {
        const raw = (a.severity || 'low').toLowerCase();
        const k = raw in SEVERITY ? raw : 'low';
        return k === filter.slice(4);
      }
      return true;
    });
    const sorted = [...list].sort((a, b) => {
      const da = new Date(a.createdAt).getTime() || 0;
      const db = new Date(b.createdAt).getTime() || 0;
      const dayA = new Date(da).toDateString();
      const dayB = new Date(db).toDateString();
      if (dayA !== dayB) return db - da;
      const sev = sevMeta(a.severity).rank - sevMeta(b.severity).rank;
      return sev !== 0 ? sev : db - da;
    });
    const groups: { title: string; data: AppAlert[] }[] = [];
    sorted.forEach((a) => {
      const title = dayLabel(a.createdAt);
      const last = groups[groups.length - 1];
      if (last && last.title === title) last.data.push(a);
      else groups.push({ title, data: [a] });
    });
    return groups;
  }, [alerts, filter, isUnread]);

  const onPressAlert = (a: AppAlert) => {
    markRead([a.id]);
    const orderId = orderIdOf(a);
    if (orderId && canOpenOrder) {
      navigation.navigate('OrderDetail', { order: { id: orderId } });
    } else if (a.type === 'low_stock' && canOpenStock) {
      navigation.navigate('Stock');
    }
  };

  const markAllRead = () => {
    markRead(alerts.map((a) => a.id));
    showToast('All alerts marked as read', 'success');
  };

  const renderAlert = ({ item }: { item: AppAlert }) => {
    const sev = sevMeta(item.severity);
    const type = typeMeta(item.type);
    const Icon = type.icon;
    const unread = isUnread(item);
    const navigable = (!!orderIdOf(item) && canOpenOrder) || (item.type === 'low_stock' && canOpenStock);
    const pending = item.type === 'payment_reminder' ? Number(item.data?.pendingAmount || 0) : 0;
    return (
      <PressableScale style={[styles.card, unread && styles.cardUnread]} onPress={() => onPressAlert(item)} scaleTo={0.985} accessibilityLabel={cleanTitle(item.title)}>
        <View style={[styles.sevBar, { backgroundColor: sev.tone.color }]} />
        <View style={[styles.icon, { backgroundColor: sev.tone.bg }]}>
          <Icon size={18} color={sev.tone.color} strokeWidth={2.2} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, unread && { fontWeight: '800' }]} numberOfLines={1}>
              {cleanTitle(item.title)}
            </Text>
            {unread && <View style={styles.unreadDot} />}
          </View>
          <Text style={styles.message} numberOfLines={3}>{item.message}</Text>
          <View style={styles.metaRow}>
            <View style={[styles.sevPill, { backgroundColor: sev.tone.bg }]}>
              <Text style={[styles.sevPillText, { color: sev.tone.color }]}>{sev.label}</Text>
            </View>
            <Text style={styles.meta} numberOfLines={1}>
              {type.label}
              {pending > 0 ? ` · ${formatINRCompact(pending)} due` : ''}
              {item.type !== 'low_stock' && formatTime(item.createdAt) ? ` · ${formatTime(item.createdAt)}` : ''}
            </Text>
          </View>
        </View>
        {navigable && <ChevronRight size={18} color={Colors.textTertiary} style={{ alignSelf: 'center' }} />}
      </PressableScale>
    );
  };

  const header = alerts.length ? (
    <View style={styles.summary}>
      {(['critical', 'high', 'medium', 'low'] as const).map((k) => {
        const meta = SEVERITY[k];
        const active = filter === `sev:${k}`;
        return (
          <Pressable
            key={k}
            onPress={() => setFilter(active ? 'all' : (`sev:${k}` as Filter))}
            style={[styles.sevTile, { backgroundColor: active ? meta.tone.bg : Colors.surface, borderColor: active ? meta.tone.color : Colors.border }]}
            accessibilityLabel={`Show ${meta.label} alerts`}
          >
            <Text style={[styles.sevCount, { color: sevCounts[k] ? meta.tone.color : Colors.textTertiary }]}>{sevCounts[k] || 0}</Text>
            <Text style={styles.sevLabel} numberOfLines={1}>{meta.label}</Text>
          </Pressable>
        );
      })}
    </View>
  ) : undefined;

  return (
    <View style={teamStyles.canvas}>
      <ScreenHeader
        title="Alerts"
        subtitle={isLoading ? 'Checking…' : unreadCount ? `${unreadCount} unread of ${alerts.length}` : `${alerts.length} active ${alerts.length === 1 ? 'alert' : 'alerts'}`}
        onBack={() => navigation.goBack()}
        right={unreadCount > 0 ? <IconButton icon={CheckCheck} onPress={markAllRead} accessibilityLabel="Mark all as read" /> : null}
      >
        {alerts.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={teamStyles.chipRow} style={{ marginHorizontal: -Spacing.screen }}>
            <Chip label="All" count={alerts.length} active={filter === 'all'} onPress={() => setFilter('all')} />
            <Chip label="Unread" count={unreadCount} active={filter === 'unread'} onPress={() => setFilter('unread')} />
            {Object.keys(TYPE_META)
              .filter((t) => typeCounts[t])
              .map((t) => (
                <Chip
                  key={t}
                  icon={TYPE_META[t].icon}
                  label={TYPE_META[t].label}
                  count={typeCounts[t]}
                  active={filter === `type:${t}`}
                  onPress={() => setFilter(`type:${t}` as Filter)}
                />
              ))}
          </ScrollView>
        )}
      </ScreenHeader>

      {isLoading ? (
        <View style={teamStyles.list}>
          {[0, 1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </View>
      ) : (error || data?.error) && alerts.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load alerts"
          message={error ? getApiErrorMessage(error, 'Check your connection and try again.') : data?.error}
          actionLabel="Retry"
          onAction={() => { refetch(); }}
        />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(a) => a.id}
          renderItem={renderAlert}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <Text style={styles.sectionCount}>{section.data.length}</Text>
            </View>
          )}
          ListHeaderComponent={header}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={teamStyles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={() => { refetch(); }} tintColor={Colors.primary} colors={[Colors.primary]} />}
          ListEmptyComponent={
            <EmptyState
              icon={BellOff}
              title={filter === 'all' ? "You're all caught up" : 'Nothing here'}
              message={
                filter === 'all'
                  ? 'No low stock, overdue payments, pending orders or failed sign-ins right now.'
                  : filter === 'unread'
                  ? 'Every alert has been read.'
                  : 'No alerts match this filter.'
              }
              actionLabel={filter === 'all' ? 'Refresh' : 'Show all'}
              onAction={filter === 'all' ? () => { refetch(); } : () => setFilter('all')}
            />
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  sevTile: {
    flex: 1,
    minHeight: 60,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: Radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.small,
  },
  sevCount: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  sevLabel: { fontSize: 11, fontWeight: '700', color: Colors.textSecondary, marginTop: 2 },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12, paddingBottom: 10 },
  sectionTitle: { ...Typography.overline, color: Colors.textSecondary },
  sectionCount: { fontSize: 11, fontWeight: '800', color: Colors.textTertiary },

  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: 14,
    paddingLeft: 16,
    marginBottom: 10,
    overflow: 'hidden',
    ...Shadows.small,
  },
  cardUnread: { borderWidth: 1, borderColor: Colors.primarySoft },
  sevBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 14.5, fontWeight: '700', color: Colors.text },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },
  message: { fontSize: 13, color: Colors.textSecondary, marginTop: 3, lineHeight: 18 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  sevPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: Radii.pill },
  sevPillText: { fontSize: 10.5, fontWeight: '800' },
  meta: { flex: 1, fontSize: 11.5, fontWeight: '600', color: Colors.textTertiary },
});

export default AlertsScreen;
