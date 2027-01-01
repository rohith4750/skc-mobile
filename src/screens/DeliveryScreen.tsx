import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  RefreshControl,
  Modal,
  FlatList,
  Alert,
  Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import {
  Truck,
  Navigation,
  Package,
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  X,
  AlertTriangle,
  RefreshCw,
  CalendarCheck,
  UserRound,
  Satellite,
} from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing, Typography } from '../theme/colors';
import { useGetOrdersQuery } from '../services/orderApi';
import { useGetWorkforceQuery } from '../services/adminApi';
import { trackingService } from '../services/trackingService';
import { useAuth } from '../services/AuthContext';
import { hasPermission, Permissions, UserRole } from '../utils/rbac';
import { useToast } from '../components/Toast';
import { Avatar, Button, EmptyState, IconButton, ScreenHeader, SkeletonCard } from '../components/ui';
import DeliveryCard from '../components/delivery/DeliveryCard';
import { buildDeliveryStops, groupDeliveryStops, DeliveryStop } from '../components/delivery/deliveryStops';
import { openDialer, openDirections } from '../components/customers/contactActions';

type SectionKey = 'today' | 'upcoming' | 'past';
type Row = DeliveryStop | { key: string; placeholder: true };

const DeliveryScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  // Roles come back from the API as `super_admin`; hasPermission also accepts the legacy `superadmin`.
  const isAdmin = hasPermission(user?.role, [UserRole.SUPER_ADMIN]);
  const canOpenOrders = hasPermission(user?.role, Permissions.VIEW_ORDERS_TAB);

  const {
    data: orders = [],
    isLoading: isLoadingOrders,
    isFetching: isFetchingOrders,
    error: ordersError,
    refetch: refetchOrders,
  } = useGetOrdersQuery();
  const { data: workforce = [] } = useGetWorkforceQuery();

  const [isTracking, setIsTracking] = useState(false);
  const [isTogglingTracking, setIsTogglingTracking] = useState(false);
  const [selectedDriver, setSelectedDriver] = useState<any>(null);
  const [showDriverModal, setShowDriverModal] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [showPast, setShowPast] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const active = await trackingService.isTrackingActive();
        if (!cancelled && active) setIsTracking(true);
      } catch {}
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const loc = await Location.getCurrentPositionAsync({});
        if (!cancelled) setCurrentLocation({ lat: loc.coords.latitude, lng: loc.coords.longitude });
      } catch {
        // Location is only used for the live-session panel; ignore failures here.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const transportDrivers = useMemo(() => {
    if (!Array.isArray(workforce)) return [];
    return workforce.filter((w: any) => w.role === 'transport' && w.isActive);
  }, [workforce]);

  const stops = useMemo(() => buildDeliveryStops(Array.isArray(orders) ? orders : []), [orders]);
  const groups = useMemo(() => groupDeliveryStops(stops), [stops]);
  const { todayKey } = groups;
  const activeStops = useMemo(() => [...groups.today, ...groups.upcoming], [groups]);

  const sections = useMemo(() => {
    const list: { key: SectionKey; title: string; count: number; data: Row[] }[] = [];
    list.push({
      key: 'today',
      title: 'Today',
      count: groups.today.length,
      data: groups.today.length > 0 ? groups.today : [{ key: 'today-empty', placeholder: true }],
    });
    if (groups.upcoming.length > 0) {
      list.push({ key: 'upcoming', title: 'Upcoming', count: groups.upcoming.length, data: groups.upcoming });
    }
    if (groups.past.length > 0) {
      list.push({ key: 'past', title: 'Earlier · still open', count: groups.past.length, data: showPast ? groups.past : [] });
    }
    return list;
  }, [groups, showPast]);

  const handleCall = useCallback(async (stop: DeliveryStop) => {
    if (!stop.phone) {
      showToast('No phone number on this order', 'error');
      return;
    }
    const ok = await openDialer(stop.phone);
    if (!ok) showToast('Could not open the phone dialer', 'error');
  }, [showToast]);

  const handleOpenNavigation = useCallback(async (stop: DeliveryStop) => {
    if (!stop.routeQuery) {
      Alert.alert('No Address', 'This order does not have a delivery address.');
      return;
    }
    const ok = await openDirections(stop.routeQuery);
    if (!ok) showToast('Could not open Google Maps', 'error');
  }, [showToast]);

  const handleOpenOrder = useCallback((stop: DeliveryStop) => {
    navigation.navigate('OrderDetail', { order: stop.order });
  }, [navigation]);

  const handleToggleTracking = async () => {
    if (!selectedDriver) {
      Alert.alert('Select Identity', 'Please select your driver profile to start tracking.');
      setShowDriverModal(true);
      return;
    }

    if (isTracking) {
      if (!isAdmin) {
        Alert.alert('Access Denied', 'Only main administrators can stop a live trip tracking session.');
        return;
      }
      setIsTogglingTracking(true);
      try {
        await trackingService.stopTracking();
        setIsTracking(false);
      } catch (err: any) {
        Alert.alert('Tracking Error', err?.message || 'Failed to stop GPS tracking.');
      } finally {
        setIsTogglingTracking(false);
      }
    } else {
      setIsTogglingTracking(true);
      try {
        trackingService.setToken(selectedDriver.trackingToken);
        await trackingService.startTracking();
        setIsTracking(true);
        // startTracking may have just been granted location permission — refresh the position shown.
        Location.getCurrentPositionAsync({})
          .then((loc) => setCurrentLocation({ lat: loc.coords.latitude, lng: loc.coords.longitude }))
          .catch(() => {});
      } catch (err: any) {
        Alert.alert('Tracking Error', err.message || 'Failed to start GPS tracking.');
      } finally {
        setIsTogglingTracking(false);
      }
    }
  };

  const handleSelectDriver = async (item: any) => {
    if (isTogglingTracking) return;
    if (isTracking && selectedDriver?.id !== item.id) {
      if (!isAdmin) {
        Alert.alert('Access Denied', 'Only main administrators can switch or stop a live trip tracking session.');
        setShowDriverModal(false);
        return;
      }
      setIsTogglingTracking(true);
      try {
        await trackingService.stopTracking();
        setIsTracking(false);
        setSelectedDriver(item);
      } catch (err: any) {
        Alert.alert('Tracking Error', err?.message || 'Failed to stop current tracking session.');
      } finally {
        setIsTogglingTracking(false);
      }
    } else {
      setSelectedDriver(item);
    }
    setShowDriverModal(false);
  };

  const subtitle = isLoadingOrders
    ? 'Loading deliveries…'
    : `${groups.today.length} today · ${groups.upcoming.length} upcoming`;

  /* ---------------- Tracking cockpit (list header) ---------------- */

  const cockpit = (
    <View style={styles.cockpit}>
      <View style={styles.cockpitTop}>
        <View style={[styles.cockpitIcon, isTracking && { backgroundColor: Colors.successLight }]}>
          <Truck size={20} color={isTracking ? Colors.success : Colors.primary} strokeWidth={2.2} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cockpitTitle}>Live trip tracking</Text>
          <Text style={styles.cockpitHint} numberOfLines={2}>
            {isTracking ? 'Your location is being shared with the office' : 'Start a session to share your live location'}
          </Text>
        </View>
        <View style={[styles.livePill, isTracking ? styles.livePillOn : styles.livePillOff]}>
          <View style={[styles.liveDot, { backgroundColor: isTracking ? Colors.success : Colors.textTertiary }]} />
          <Text style={[styles.livePillText, { color: isTracking ? Colors.success : Colors.textSecondary }]}>
            {isTracking ? 'Live' : 'Offline'}
          </Text>
        </View>
      </View>

      <Pressable
        onPress={() => setShowDriverModal(true)}
        disabled={isTogglingTracking}
        style={({ pressed }) => [styles.driverRow, pressed && { backgroundColor: Colors.surfaceSubtle }, isTogglingTracking && { opacity: 0.6 }]}
        accessibilityRole="button"
        accessibilityLabel="Select driver profile"
      >
        {selectedDriver ? (
          <Avatar name={selectedDriver.name} size={36} />
        ) : (
          <View style={styles.driverPlaceholder}>
            <UserRound size={18} color={Colors.textTertiary} />
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.driverRowLabel}>Driver profile</Text>
          <Text style={[styles.driverRowValue, !selectedDriver && { color: Colors.primary }]} numberOfLines={1}>
            {selectedDriver ? selectedDriver.name : 'Select your profile'}
          </Text>
        </View>
        <ChevronRight size={18} color={Colors.textTertiary} />
      </Pressable>

      <Button
        title={isTracking ? 'Stop tracking' : 'Start tracking'}
        icon={Navigation}
        variant={isTracking ? 'danger' : 'primary'}
        onPress={handleToggleTracking}
        loading={isTogglingTracking}
        style={{ marginTop: 12 }}
      />

      {isTracking && currentLocation && (
        <View style={styles.liveSession}>
          <View style={styles.liveSessionHeader}>
            <Satellite size={14} color={Colors.success} />
            <Text style={styles.liveSessionTitle}>GPS session active</Text>
            <Text style={styles.coordText} numberOfLines={1}>
              {currentLocation.lat.toFixed(4)}, {currentLocation.lng.toFixed(4)}
            </Text>
          </View>
          {activeStops.slice(0, 3).map((stop) => (
            <Pressable
              key={stop.key}
              style={({ pressed }) => [styles.navItem, pressed && { opacity: 0.7 }]}
              onPress={() => handleOpenNavigation(stop)}
              accessibilityRole="button"
              accessibilityLabel={`Navigate to ${stop.venue || stop.customerName}`}
            >
              <View style={styles.navIconBox}>
                <Navigation size={14} color={Colors.primary} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.navCustomer} numberOfLines={1}>{stop.customerName}</Text>
                <Text style={styles.navAddress} numberOfLines={1}>{stop.venue || 'No address'}</Text>
              </View>
              <Text style={styles.navOpenText}>Navigate</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );

  /* ---------------- Rows & section headers ---------------- */

  const renderItem = ({ item, section }: { item: Row; section: any }) => {
    if ('placeholder' in item) {
      return (
        <View style={styles.todayEmpty}>
          <CalendarCheck size={20} color={Colors.success} />
          <Text style={styles.todayEmptyText}>
            {groups.upcoming.length > 0 ? 'Nothing due today — upcoming trips are below.' : 'Nothing due today.'}
          </Text>
        </View>
      );
    }
    return (
      <DeliveryCard
        stop={item}
        todayKey={todayKey}
        muted={section.key === 'past'}
        onPress={canOpenOrders ? () => handleOpenOrder(item) : undefined}
        onCall={() => handleCall(item)}
        onRoute={() => handleOpenNavigation(item)}
      />
    );
  };

  const renderSectionHeader = ({ section }: any) => {
    const collapsible = section.key === 'past';
    const content = (
      <>
        <Text style={styles.sectionTitle}>{section.title}</Text>
        <View style={[styles.countPill, section.key === 'today' && section.count > 0 && { backgroundColor: Colors.primary }]}>
          <Text style={[styles.countText, section.key === 'today' && section.count > 0 && { color: Colors.white }]}>
            {section.count}
          </Text>
        </View>
        <View style={{ flex: 1 }} />
        {collapsible && (
          <>
            <Text style={styles.sectionAction}>{showPast ? 'Hide' : 'Show'}</Text>
            {showPast ? <ChevronDown size={18} color={Colors.primary} /> : <ChevronRight size={18} color={Colors.primary} />}
          </>
        )}
      </>
    );
    return collapsible ? (
      <Pressable
        onPress={() => setShowPast((v) => !v)}
        style={styles.sectionHeader}
        accessibilityRole="button"
        accessibilityLabel={`${showPast ? 'Hide' : 'Show'} earlier open deliveries`}
      >
        {content}
      </Pressable>
    ) : (
      <View style={styles.sectionHeader}>{content}</View>
    );
  };

  const hasAnyStop = stops.length > 0;

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Deliveries"
        subtitle={subtitle}
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
        right={
          <IconButton
            icon={RefreshCw}
            onPress={() => {
              void refetchOrders();
            }}
            accessibilityLabel="Refresh deliveries"
          />
        }
      />

      {isLoadingOrders ? (
        <View style={styles.listContent}>
          {cockpit}
          {[0, 1, 2].map((i) => <SkeletonCard key={i} />)}
        </View>
      ) : ordersError && !hasAnyStop ? (
        <View style={styles.listContent}>
          {cockpit}
          <EmptyState
            icon={AlertTriangle}
            title="Couldn't load deliveries"
            message="Check your connection and try again."
            actionLabel="Retry"
            onAction={() => {
              void refetchOrders();
            }}
          />
        </View>
      ) : (
        <SectionList
          sections={hasAnyStop ? (sections as any) : []}
          keyExtractor={(item: Row) => item.key}
          renderItem={renderItem}
          renderSectionHeader={renderSectionHeader}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={cockpit}
          ListEmptyComponent={
            <EmptyState
              icon={Package}
              title="No deliveries in queue"
              message="Confirmed orders with upcoming events will show up here."
              actionLabel="Refresh"
              onAction={() => {
                void refetchOrders();
              }}
            />
          }
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isFetchingOrders && !isLoadingOrders}
              onRefresh={() => {
                void refetchOrders();
              }}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
        />
      )}

      {/* Driver picker — bottom sheet */}
      <Modal
        visible={showDriverModal}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setShowDriverModal(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setShowDriverModal(false)} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>Select driver</Text>
              <Text style={styles.sheetSubtitle}>Your trips will be tracked under this profile</Text>
            </View>
            <Pressable
              onPress={() => setShowDriverModal(false)}
              style={styles.sheetClose}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <X size={18} color={Colors.text} />
            </Pressable>
          </View>
          <FlatList
            data={transportDrivers}
            keyExtractor={(item) => item.id}
            style={{ maxHeight: 420 }}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const active = selectedDriver?.id === item.id;
              return (
                <Pressable
                  style={({ pressed }) => [styles.driverItem, active && styles.driverItemActive, pressed && { opacity: 0.8 }]}
                  onPress={() => handleSelectDriver(item)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Avatar name={item.name} size={40} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.driverName, active && { color: Colors.primary }]} numberOfLines={1}>{item.name}</Text>
                    {!!item.phone && <Text style={styles.driverMeta} numberOfLines={1}>{item.phone}</Text>}
                  </View>
                  {active && <CheckCircle2 size={22} color={Colors.primary} />}
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <EmptyState
                icon={UserRound}
                title="No driver profiles"
                message="Add active transport staff in Workforce to start tracking."
              />
            }
          />
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  listContent: { padding: Spacing.screen, paddingBottom: 32, flexGrow: 1 },

  /* Cockpit */
  cockpit: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.sm,
    ...Shadows.small,
  },
  cockpitTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cockpitIcon: {
    width: 44,
    height: 44,
    borderRadius: Radii.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cockpitTitle: { ...Typography.h3, color: Colors.text },
  cockpitHint: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: Radii.pill },
  livePillOn: { backgroundColor: Colors.successLight },
  livePillOff: { backgroundColor: Colors.surfaceSubtle },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  livePillText: { fontSize: 11, fontWeight: '800' },

  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  driverPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverRowLabel: { fontSize: 11.5, fontWeight: '600', color: Colors.textTertiary },
  driverRowValue: { fontSize: 15, fontWeight: '700', color: Colors.text, marginTop: 1 },

  liveSession: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  liveSessionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  liveSessionTitle: { ...Typography.overline, color: Colors.success },
  coordText: { flex: 1, textAlign: 'right', fontSize: 11, color: Colors.textTertiary },
  navItem: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 6 },
  navIconBox: {
    width: 32,
    height: 32,
    borderRadius: Radii.sm,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navCustomer: { fontSize: 13.5, fontWeight: '700', color: Colors.text },
  navAddress: { fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  navOpenText: { fontSize: 13, fontWeight: '800', color: Colors.primary },

  /* Sections */
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, marginTop: 12, marginBottom: 4 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: Colors.text, letterSpacing: -0.3 },
  sectionAction: { fontSize: 13, fontWeight: '700', color: Colors.primary },
  countPill: {
    minWidth: 24,
    height: 22,
    paddingHorizontal: 7,
    borderRadius: 11,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { fontSize: 12, fontWeight: '800', color: Colors.textSecondary },
  todayEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    borderRadius: Radii.xl,
    backgroundColor: Colors.successLight,
  },
  todayEmptyText: { flex: 1, fontSize: 13.5, fontWeight: '600', color: Colors.text },

  /* Driver sheet */
  backdrop: { flex: 1, backgroundColor: Colors.overlay },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radii.xxl,
    borderTopRightRadius: Radii.xxl,
    paddingHorizontal: 20,
    paddingTop: 10,
    ...Shadows.large,
  },
  sheetHandle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: Colors.border, marginBottom: 12 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: Colors.text, letterSpacing: -0.4 },
  sheetSubtitle: { fontSize: 13, color: Colors.textSecondary, marginTop: 2 },
  sheetClose: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radii.lg,
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  driverItemActive: { backgroundColor: Colors.primaryLight, borderColor: Colors.primary },
  driverName: { fontSize: 15, fontWeight: '700', color: Colors.text },
  driverMeta: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 1 },
});

export default DeliveryScreen;
