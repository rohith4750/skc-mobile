import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, Pressable, RefreshControl } from 'react-native';
import { Plus, CheckCircle2, AlertTriangle, Package, Trash2, MapPin, RotateCcw } from 'lucide-react-native';
import { Colors, Fonts, Radii, Spacing, TabularNums } from '../theme/colors';
import {
  AppSheet,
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
  VesselDispatch,
  VesselStatus,
  saveErrorText,
  useAddVesselDispatchMutation,
  useDeleteVesselDispatchMutation,
  useGetVesselDispatchesQuery,
  useSetVesselStatusMutation,
} from '../services/sharedRecordsApi';
import { useToast } from '../components/Toast';
import { useDeviceUpload } from '../components/useDeviceUpload';

const QUICK_ITEMS = ['Biryani Handi', 'Chafing Dish', 'Gas Cylinder', 'Serving Spoons', 'Steel Drums', 'Water Dispenser', 'Plates Crate', 'Tables'];

const STATUS_META: Record<VesselStatus, { label: string; color: string; bg: string }> = {
  out: { label: 'At venue', color: Colors.warning, bg: Colors.warningLight },
  returned: { label: 'Returned', color: Colors.success, bg: Colors.successLight },
  missing: { label: 'Missing', color: Colors.error, bg: Colors.errorLight },
};

const VesselsScreen = ({ navigation }: any) => {
  const { showToast } = useToast();
  const { data: orders = [] } = useGetOrdersQuery();

  const { data: records = [], isLoading, isFetching, error, refetch } = useGetVesselDispatchesQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const loadError = !!error && records.length === 0;
  const [addDispatch, { isLoading: saving }] = useAddVesselDispatchMutation();
  const [updateStatus, { isLoading: updating }] = useSetVesselStatusMutation();
  const [deleteDispatch] = useDeleteVesselDispatchMutation();
  const { failed: uploadFailed, retry: retryUpload } = useDeviceUpload('vessels');

  const [filter, setFilter] = useState<'all' | VesselStatus>('all');
  const [search, setSearch] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<VesselDispatch | null>(null);

  // Form
  const [itemName, setItemName] = useState('');
  const [qtySent, setQtySent] = useState('');
  const [eventLabel, setEventLabel] = useState('');
  const [venue, setVenue] = useState('');
  const [orderId, setOrderId] = useState<string | undefined>(undefined);
  const [note, setNote] = useState('');

  const recentOrders = useMemo(() => orders.slice(0, 6), [orders]);

  const counts = useMemo(() => {
    let outQty = 0;
    let missingCount = 0;
    let outCount = 0;
    records.forEach((r) => {
      if (r.status === 'out') {
        outCount += 1;
        outQty += Math.max(0, r.qtySent - r.qtyReturned);
      } else if (r.status === 'missing') {
        missingCount += 1;
      }
    });
    return { outQty, outCount, missingCount };
  }, [records]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (!q) return true;
      return (
        r.itemName.toLowerCase().includes(q) ||
        r.eventLabel.toLowerCase().includes(q) ||
        r.venue.toLowerCase().includes(q)
      );
    });
  }, [records, filter, search]);

  const saveRecord = async () => {
    const qty = parseInt(qtySent, 10);
    if (!itemName.trim() || !Number.isFinite(qty) || qty <= 0) {
      showToast('Enter item name and quantity sent', 'error');
      return;
    }
    try {
      await addDispatch({
        itemName: itemName.trim(),
        qtySent: qty,
        eventLabel: eventLabel.trim(),
        venue: venue.trim(),
        orderId,
        note: note.trim(),
      }).unwrap();
    } catch (err) {
      showToast(saveErrorText(err, 'Could not save the dispatch'), 'error');
      return;
    }
    setSheetOpen(false);
    setItemName('');
    setQtySent('');
    setEventLabel('');
    setVenue('');
    setOrderId(undefined);
    setNote('');
    showToast('Dispatch logged', 'success');
  };

  const setStatus = async (rec: VesselDispatch, status: VesselStatus) => {
    if (updating) return;
    try {
      await updateStatus({ id: rec.id, status }).unwrap();
      showToast(status === 'returned' ? 'Marked returned' : status === 'missing' ? 'Flagged as missing' : 'Moved back to venue', 'success');
    } catch (err) {
      showToast(saveErrorText(err, 'Could not update the record'), 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const { id } = deleteTarget;
    setDeleteTarget(null);
    try {
      await deleteDispatch(id).unwrap();
      showToast('Record removed', 'info');
    } catch (err) {
      showToast(saveErrorText(err, 'Could not delete the record'), 'error');
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Vessel tracker"
        subtitle="Track handis, cylinders & equipment returns"
        onBack={() => navigation.goBack()}
        right={
          <PressableScale style={styles.newBtn} onPress={() => setSheetOpen(true)}>
            <Plus size={16} color={Colors.white} strokeWidth={2.4} />
            <Text style={styles.newBtnText}>Log</Text>
          </PressableScale>
        }
      >
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search item, event or venue" style={{ marginTop: 10 }} />
        <FlatList
          horizontal
          data={[
            { key: 'all', label: 'All' },
            { key: 'out', label: 'At venue' },
            { key: 'missing', label: 'Missing' },
            { key: 'returned', label: 'Returned' },
          ]}
          keyExtractor={(x) => x.key}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6, paddingTop: 10 }}
          renderItem={({ item }) => (
            <Chip label={item.label} active={filter === item.key} onPress={() => setFilter(item.key as any)} />
          )}
        />
        {uploadFailed && (
          <View style={{ marginTop: 10 }}>
            <SyncStatusBanner message="Some vessel records are still only on this phone" onRetry={retryUpload} />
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
              <Text style={[styles.kpiVal, { color: Colors.warning }]}>{counts.outQty}</Text>
              <Text style={styles.kpiLbl}>Units out</Text>
            </View>
            <View style={styles.kpiCell}>
              <Text style={styles.kpiVal}>{counts.outCount}</Text>
              <Text style={styles.kpiLbl}>Pending logs</Text>
            </View>
            <View style={styles.kpiCell}>
              <Text style={[styles.kpiVal, { color: counts.missingCount > 0 ? Colors.error : Colors.textTertiary }]}>{counts.missingCount}</Text>
              <Text style={styles.kpiLbl}>Missing</Text>
            </View>
          </View>
        }
        renderItem={({ item }) => {
          const meta = STATUS_META[item.status];
          return (
            <View style={styles.card}>
              <View style={[styles.stripe, { backgroundColor: meta.color }]} />
              <View style={styles.cardInner}>
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{item.itemName} <Text style={styles.qty}>×{item.qtySent}</Text></Text>
                    <Text style={styles.eventSub} numberOfLines={1}>{item.eventLabel} · {formatShortDate(item.date)}</Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: meta.bg }]}>
                    <Text style={[styles.badgeText, { color: meta.color }]}>{meta.label}</Text>
                  </View>
                </View>

                <View style={styles.venueRow}>
                  <MapPin size={12} color={Colors.textTertiary} strokeWidth={1.85} />
                  <Text style={styles.venueText} numberOfLines={1}>{item.venue}</Text>
                </View>
                {!!item.note && <Text style={styles.note}>{item.note}</Text>}

                <View style={styles.footer}>
                  <Pressable style={styles.iconBtn} onPress={() => setDeleteTarget(item)} hitSlop={4}>
                    <Trash2 size={14} color={Colors.error} strokeWidth={1.9} />
                  </Pressable>
                  {item.status !== 'missing' && item.status !== 'returned' && (
                    <Pressable style={styles.warnBtn} onPress={() => setStatus(item, 'missing')}>
                      <AlertTriangle size={13} color={Colors.error} strokeWidth={2} />
                      <Text style={styles.warnText}>Missing</Text>
                    </Pressable>
                  )}
                  {item.status === 'returned' ? (
                    <Pressable style={styles.returnBtn} onPress={() => setStatus(item, 'out')}>
                      <RotateCcw size={13} color={Colors.textSecondary} strokeWidth={2} />
                      <Text style={[styles.returnText, { color: Colors.textSecondary }]}>Reopen</Text>
                    </Pressable>
                  ) : (
                    <Pressable style={[styles.returnBtn, { backgroundColor: Colors.success, borderColor: Colors.success }]} onPress={() => setStatus(item, 'returned')}>
                      <CheckCircle2 size={13} color={Colors.white} strokeWidth={2} />
                      <Text style={[styles.returnText, { color: Colors.white }]}>Mark returned</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          isLoading ? (
            <View>{[0, 1, 2].map((i) => <SkeletonCard key={i} />)}</View>
          ) : loadError ? (
            <EmptyState
              icon={AlertTriangle}
              title="Couldn't load vessel records"
              message="Check your connection and try again."
              actionLabel="Retry"
              onAction={refetch}
            />
          ) : (
            <EmptyState
            icon={Package}
            title="No vessel logs yet"
            message="Record handis, gas cylinders, chafing dishes, or tables sent to venues to prevent losses."
            actionLabel="Log dispatch"
            onAction={() => setSheetOpen(true)}
          />
          )
        }
      />

      <AppSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Log vessel dispatch"
        subtitle="Record equipment sent to a catering venue"
        showClose
        footer={<Button title="Save dispatch" onPress={saveRecord} loading={saving} />}
      >
        <Text style={styles.label}>Quick pick item</Text>
        <View style={styles.wrapRow}>
          {QUICK_ITEMS.map((q) => (
            <Chip key={q} label={q} active={itemName === q} onPress={() => setItemName(q)} />
          ))}
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1.5 }}>
            <Text style={styles.label}>Item name</Text>
            <TextInput style={styles.input} value={itemName} onChangeText={setItemName} placeholder="e.g. Biryani Handi" placeholderTextColor={Colors.textTertiary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Quantity</Text>
            <TextInput style={[styles.input, TabularNums]} value={qtySent} onChangeText={setQtySent} keyboardType="numeric" placeholder="0" placeholderTextColor={Colors.textTertiary} />
          </View>
        </View>

        {recentOrders.length > 0 && (
          <>
            <Text style={styles.label}>Link to recent event (optional)</Text>
            <View style={styles.wrapRow}>
              {recentOrders.map((o: any) => (
                <Chip
                  key={o.id}
                  label={o.eventName || o.customer?.name || `#${String(o.id).slice(-4)}`}
                  active={orderId === o.id}
                  onPress={() => {
                    setOrderId(o.id);
                    setEventLabel(o.eventName || o.customer?.name || '');
                    setVenue(o.venue || o.address || '');
                  }}
                />
              ))}
            </View>
          </>
        )}

        <Text style={styles.label}>Event name</Text>
        <TextInput style={styles.input} value={eventLabel} onChangeText={setEventLabel} placeholder="e.g. Rao Wedding" placeholderTextColor={Colors.textTertiary} />

        <Text style={styles.label}>Venue / location</Text>
        <TextInput style={styles.input} value={venue} onChangeText={setVenue} placeholder="Hall or area" placeholderTextColor={Colors.textTertiary} />

        <Text style={styles.label}>Note (optional)</Text>
        <TextInput style={styles.input} value={note} onChangeText={setNote} placeholder="Driver name or condition" placeholderTextColor={Colors.textTertiary} />
      </AppSheet>

      <ConfirmSheet
        visible={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete record"
        message={`Remove ${deleteTarget?.itemName || 'this item'} dispatch log?`}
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

  card: { flexDirection: 'row', backgroundColor: Colors.surface, borderRadius: Radii.lg, borderWidth: 1, borderColor: Colors.border, marginBottom: 8, overflow: 'hidden' },
  stripe: { width: 3 },
  cardInner: { flex: 1, padding: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  itemName: { fontFamily: Fonts.semiBold, fontSize: 14.5, color: Colors.text },
  qty: { fontFamily: Fonts.bold, color: Colors.primary, ...TabularNums },
  eventSub: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  badge: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: Radii.xs },
  badgeText: { fontFamily: Fonts.semiBold, fontSize: 10.5 },
  venueRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  venueText: { fontFamily: Fonts.regular, fontSize: 12, color: Colors.textSecondary, flex: 1 },
  note: { fontFamily: Fonts.regular, fontSize: 11.5, color: Colors.textTertiary, marginTop: 4 },

  footer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9, paddingTop: 9, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.borderLight },
  iconBtn: { width: 32, height: 32, borderRadius: Radii.sm, borderWidth: 1, borderColor: '#F0CFD3', backgroundColor: Colors.errorLight, alignItems: 'center', justifyContent: 'center' },
  warnBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 10, borderRadius: Radii.sm, borderWidth: 1, borderColor: '#F0CFD3', backgroundColor: Colors.errorLight, marginLeft: 'auto' },
  warnText: { fontFamily: Fonts.semiBold, fontSize: 11.5, color: Colors.error },
  returnBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 11, borderRadius: Radii.sm, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceSubtle, marginLeft: 'auto' },
  returnText: { fontFamily: Fonts.semiBold, fontSize: 11.5 },

  label: { fontFamily: Fonts.semiBold, fontSize: 12, color: Colors.textSecondary, marginTop: 12, marginBottom: 5 },
  input: { fontFamily: Fonts.regular, height: 42, borderRadius: Radii.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background, paddingHorizontal: 12, fontSize: 14, color: Colors.text },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row2: { flexDirection: 'row', gap: 10 },
});

export default VesselsScreen;
