import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, Pressable, RefreshControl } from 'react-native';
import { AlertTriangle, Plus, Star, Trash2, MessageSquareText, UserCheck } from 'lucide-react-native';
import { Colors, Fonts, Radii, Spacing, TabularNums } from '../theme/colors';
import {
  AppSheet,
  Avatar,
  Button,
  Chip,
  ConfirmSheet,
  EmptyState,
  PressableScale,
  ScreenHeader,
  SearchBar,
  SkeletonCard,
  SyncStatusBanner,
  formatShortDate,
} from '../components/ui';
import { useGetOrdersQuery } from '../services/orderApi';
import {
  FeedbackEntry,
  saveErrorText,
  useAddFeedbackMutation,
  useDeleteFeedbackMutation,
  useGetFeedbackQuery,
} from '../services/sharedRecordsApi';
import { useToast } from '../components/Toast';
import { useDeviceUpload } from '../components/useDeviceUpload';

const REFERRAL_SOURCES = ['Repeat client', 'Word of mouth', 'Priest / Purohit', 'Function hall', 'Google / Instagram', 'Other'];

const FeedbackScreen = ({ navigation }: any) => {
  const { showToast } = useToast();
  const { data: orders = [] } = useGetOrdersQuery();

  const { data: items = [], isLoading, isFetching, error, refetch } = useGetFeedbackQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const loadError = !!error && items.length === 0;
  const [addFeedback, { isLoading: saving }] = useAddFeedbackMutation();
  const [deleteFeedback] = useDeleteFeedbackMutation();
  const { failed: uploadFailed, retry: retryUpload } = useDeviceUpload('feedback');

  const [ratingFilter, setRatingFilter] = useState<number>(0);
  const [search, setSearch] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FeedbackEntry | null>(null);

  // Form
  const [orderId, setOrderId] = useState<string | undefined>(undefined);
  const [clientName, setClientName] = useState('');
  const [eventName, setEventName] = useState('');
  const [rating, setRating] = useState(5);
  const [highlight, setHighlight] = useState('');
  const [improve, setImprove] = useState('');
  const [referral, setReferral] = useState('');

  const recentOrders = useMemo(() => orders.slice(0, 6), [orders]);

  const avgRating = useMemo(() => {
    if (items.length === 0) return 0;
    const sum = items.reduce((s, i) => s + (Number.isFinite(Number(i.rating)) ? Number(i.rating) : 0), 0);
    return sum / items.length;
  }, [items]);

  const repeatCount = useMemo(
    () => items.filter((i) => i.referralSource === 'Repeat client' || i.referralSource === 'Word of mouth').length,
    [items]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (ratingFilter > 0 && i.rating !== ratingFilter) return false;
      if (!q) return true;
      return (
        String(i.clientName || '').toLowerCase().includes(q) ||
        String(i.eventName || '').toLowerCase().includes(q) ||
        String(i.highlight || '').toLowerCase().includes(q) ||
        String(i.improve || '').toLowerCase().includes(q) ||
        String(i.referralSource || '').toLowerCase().includes(q)
      );
    });
  }, [items, ratingFilter, search]);

  const saveEntry = async () => {
    if (!clientName.trim()) {
      showToast('Enter client name', 'error');
      return;
    }
    try {
      await addFeedback({
        orderId,
        clientName: clientName.trim(),
        eventName: eventName.trim(),
        rating,
        highlight: highlight.trim(),
        improve: improve.trim(),
        referralSource: referral || undefined,
      }).unwrap();
    } catch (err) {
      showToast(saveErrorText(err, 'Could not save the feedback'), 'error');
      return;
    }
    setSheetOpen(false);
    setOrderId(undefined);
    setClientName('');
    setEventName('');
    setRating(5);
    setHighlight('');
    setImprove('');
    setReferral('');
    showToast('Feedback saved', 'success');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const { id } = deleteTarget;
    setDeleteTarget(null);
    try {
      await deleteFeedback(id).unwrap();
      showToast('Feedback removed', 'info');
    } catch (err) {
      showToast(saveErrorText(err, 'Could not delete the feedback'), 'error');
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Client feedback"
        subtitle="Ratings, kitchen notes & referral tracking"
        onBack={() => navigation.goBack()}
        right={
          <PressableScale style={styles.newBtn} onPress={() => setSheetOpen(true)}>
            <Plus size={16} color={Colors.white} strokeWidth={2.4} />
            <Text style={styles.newBtnText}>Log</Text>
          </PressableScale>
        }
      >
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search client, event or referral" style={{ marginTop: 10 }} />
        <FlatList
          horizontal
          data={[0, 5, 4, 3, 2, 1]}
          keyExtractor={(x) => String(x)}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6, paddingTop: 10 }}
          renderItem={({ item }) => (
            <Chip
              label={item === 0 ? 'All' : `${item}★`}
              active={ratingFilter === item}
              onPress={() => setRatingFilter(item)}
            />
          )}
        />
        {uploadFailed && (
          <View style={{ marginTop: 10 }}>
            <SyncStatusBanner message="Some feedback records are still only on this phone" onRetry={retryUpload} />
          </View>
        )}
      </ScreenHeader>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={() => { refetch(); }} tintColor={Colors.primary} colors={[Colors.primary]} />}
        ListHeaderComponent={
          <View style={styles.kpiRow}>
            <View style={styles.kpiCell}>
              <Text style={[styles.kpiVal, { color: Colors.secondary }]}>{avgRating ? avgRating.toFixed(1) : '—'}</Text>
              <Text style={styles.kpiLbl}>Avg rating</Text>
            </View>
            <View style={styles.kpiCell}>
              <Text style={styles.kpiVal}>{items.length}</Text>
              <Text style={styles.kpiLbl}>Reviews</Text>
            </View>
            <View style={styles.kpiCell}>
              <Text style={[styles.kpiVal, { color: Colors.success }]}>{repeatCount}</Text>
              <Text style={styles.kpiLbl}>Repeat / ref.</Text>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardTop}>
              <Avatar name={item.clientName} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={styles.clientName} numberOfLines={1}>{item.clientName}</Text>
                <Text style={styles.meta} numberOfLines={1}>{item.eventName} · {formatShortDate(item.createdAt)}</Text>
              </View>
              <View style={styles.starBadge}>
                <Star size={12} color={Colors.secondary} fill={Colors.secondary} />
                <Text style={styles.starText}>{item.rating}.0</Text>
              </View>
            </View>

            {!!item.highlight && (
              <Text style={styles.noteLine}>
                <Text style={styles.noteKey}>Loved: </Text>{item.highlight}
              </Text>
            )}
            {!!item.improve && (
              <Text style={styles.noteLine}>
                <Text style={[styles.noteKey, { color: Colors.warning }]}>Improve: </Text>{item.improve}
              </Text>
            )}

            <View style={styles.footer}>
              {item.referralSource ? (
                <View style={styles.refPill}>
                  <UserCheck size={11} color={Colors.textSecondary} strokeWidth={2} />
                  <Text style={styles.refText}>{item.referralSource}</Text>
                </View>
              ) : (
                <View />
              )}
              <Pressable onPress={() => setDeleteTarget(item)} hitSlop={8} style={styles.delBtn}>
                <Trash2 size={14} color={Colors.error} strokeWidth={1.9} />
              </Pressable>
            </View>
          </View>
        )}
        ListEmptyComponent={
          isLoading ? (
            <View>{[0, 1, 2].map((i) => <SkeletonCard key={i} />)}</View>
          ) : loadError ? (
            <EmptyState
              icon={AlertTriangle}
              title="Couldn't load feedback"
              message="Check your connection and try again."
              actionLabel="Retry"
              onAction={refetch}
            />
          ) : (
            <EmptyState
            icon={MessageSquareText}
            title="No feedback recorded yet"
            message="Capture post-event ratings, kitchen improvements, and referral sources to grow repeat business."
            actionLabel="Log feedback"
            onAction={() => setSheetOpen(true)}
          />
          )
        }
      />

      <AppSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Log client feedback"
        subtitle="Capture quality notes and referral source"
        showClose
        footer={<Button title="Save feedback" onPress={saveEntry} loading={saving} />}
      >
        {recentOrders.length > 0 && (
          <>
            <Text style={styles.label}>Pick recent event (optional)</Text>
            <View style={styles.wrapRow}>
              {recentOrders.map((o: any) => (
                <Chip
                  key={o.id}
                  label={o.customer?.name || o.eventName || `#${String(o.id).slice(-4)}`}
                  active={orderId === o.id}
                  onPress={() => {
                    setOrderId(o.id);
                    setClientName(o.customer?.name || '');
                    setEventName(o.eventName || '');
                  }}
                />
              ))}
            </View>
          </>
        )}

        <Text style={styles.label}>Client name</Text>
        <TextInput style={styles.input} value={clientName} onChangeText={setClientName} placeholder="Customer name" placeholderTextColor={Colors.textTertiary} />

        <Text style={styles.label}>Event name</Text>
        <TextInput style={styles.input} value={eventName} onChangeText={setEventName} placeholder="e.g. Griha Pravesham" placeholderTextColor={Colors.textTertiary} />

        <Text style={styles.label}>Rating</Text>
        <View style={styles.starRow}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} onPress={() => setRating(n)} hitSlop={6} style={[styles.starPick, rating >= n && styles.starPickOn]}>
              <Star size={20} color={rating >= n ? Colors.secondary : Colors.textTertiary} fill={rating >= n ? Colors.secondary : 'none'} />
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>How did they find you?</Text>
        <View style={styles.wrapRow}>
          {REFERRAL_SOURCES.map((r) => (
            <Chip key={r} label={r} active={referral === r} onPress={() => setReferral(referral === r ? '' : r)} />
          ))}
        </View>

        <Text style={styles.label}>What they loved</Text>
        <TextInput style={[styles.input, { minHeight: 54, textAlignVertical: 'top', paddingTop: 10 }]} value={highlight} onChangeText={setHighlight} multiline placeholder="e.g. Pongal & service timing praised" placeholderTextColor={Colors.textTertiary} />

        <Text style={styles.label}>Kitchen / service notes to improve</Text>
        <TextInput style={[styles.input, { minHeight: 54, textAlignVertical: 'top', paddingTop: 10 }]} value={improve} onChangeText={setImprove} multiline placeholder="e.g. Keep extra sambar buffer" placeholderTextColor={Colors.textTertiary} />
      </AppSheet>

      <ConfirmSheet
        visible={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete feedback"
        message={`Remove feedback from ${deleteTarget?.clientName || 'this client'}?`}
        confirmLabel="Delete"
        destructive
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  newBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: 12, borderRadius: Radii.md, backgroundColor: Colors.primary },
  newBtnText: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.white },
  list: { paddingHorizontal: Spacing.screen, paddingTop: 10, paddingBottom: 32, flexGrow: 1 },

  kpiRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  kpiCell: { flex: 1, backgroundColor: Colors.surface, borderRadius: Radii.lg, borderWidth: 1, borderColor: Colors.border, paddingVertical: 10, alignItems: 'center' },
  kpiVal: { fontFamily: Fonts.bold, fontSize: 20, color: Colors.text, ...TabularNums },
  kpiLbl: { fontFamily: Fonts.medium, fontSize: 11, color: Colors.textSecondary, marginTop: 1 },

  card: { backgroundColor: Colors.surface, borderRadius: Radii.lg, borderWidth: 1, borderColor: Colors.border, padding: 12, marginBottom: 8 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  clientName: { fontFamily: Fonts.semiBold, fontSize: 14.5, color: Colors.text },
  meta: { fontFamily: Fonts.regular, fontSize: 11.5, color: Colors.textSecondary, marginTop: 1.5, ...TabularNums },
  starBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.accentLight, borderWidth: 1, borderColor: Colors.borderGold, borderRadius: Radii.xs, paddingHorizontal: 7, paddingVertical: 3 },
  starText: { fontFamily: Fonts.bold, fontSize: 11.5, color: Colors.secondary, ...TabularNums },
  noteLine: { fontFamily: Fonts.regular, fontSize: 12.5, color: Colors.textSecondary, marginTop: 8, lineHeight: 17 },
  noteKey: { fontFamily: Fonts.semiBold, color: Colors.text },

  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 9, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.borderLight },
  refPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.surfaceSubtle, borderRadius: Radii.xs, paddingHorizontal: 7, paddingVertical: 3 },
  refText: { fontFamily: Fonts.medium, fontSize: 11, color: Colors.textSecondary },
  delBtn: { width: 30, height: 30, borderRadius: Radii.sm, backgroundColor: Colors.errorLight, alignItems: 'center', justifyContent: 'center' },

  label: { fontFamily: Fonts.semiBold, fontSize: 12, color: Colors.textSecondary, marginTop: 12, marginBottom: 5 },
  input: { fontFamily: Fonts.regular, height: 42, borderRadius: Radii.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background, paddingHorizontal: 12, fontSize: 14, color: Colors.text },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  starRow: { flexDirection: 'row', gap: 8 },
  starPick: { width: 42, height: 42, borderRadius: Radii.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center' },
  starPickOn: { backgroundColor: Colors.accentLight, borderColor: Colors.borderGold },
});

export default FeedbackScreen;
