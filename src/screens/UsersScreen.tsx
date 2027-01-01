import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl, ScrollView, Alert } from 'react-native';
import { AlertTriangle, ChevronRight, KeyRound, Lock, Plus, Trash2, UserCog, Users } from 'lucide-react-native';
import { Colors, Radii, Spacing } from '../theme/colors';
import {
  Avatar,
  Chip,
  EmptyState,
  PressableScale,
  ScreenHeader,
  SearchBar,
  SkeletonCard,
  formatShortDate,
} from '../components/ui';
import { Pill, getAppUserRoleMeta, teamStyles, tones } from '../components/team';
import { canCreateUsers, canDeleteUser, canEditUser, normalizeRole } from '../components/team/userRules';
import { useToast } from '../components/Toast';
import { useAuth } from '../services/AuthContext';
import { APP_USER_ROLES, AppUser, getApiErrorMessage, useDeleteAppUserMutation, useGetAppUsersQuery } from '../services/teamApi';

type Filter = 'all' | 'no_pin' | 'inactive' | (typeof APP_USER_ROLES)[number];

const UsersScreen = ({ navigation }: any) => {
  const { user: me } = useAuth();
  const { showToast } = useToast();
  const myRole = normalizeRole(me?.role);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const { data: users = [], isLoading, isFetching, error, refetch } = useGetAppUsersQuery(undefined, { refetchOnMountOrArgChange: true });
  const [deleteUser] = useDeleteAppUserMutation();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: users.length, no_pin: 0, inactive: 0 };
    users.forEach((u) => {
      const r = normalizeRole(u.role);
      c[r] = (c[r] || 0) + 1;
      if (!u.hasMobilePin) c.no_pin++;
      if (!u.isActive) c.inactive++;
    });
    return c;
  }, [users]);

  const activeWithoutPin = useMemo(() => users.filter((u) => u.isActive && !u.hasMobilePin).length, [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => {
        if (filter === 'no_pin' && u.hasMobilePin) return false;
        if (filter === 'inactive' && u.isActive) return false;
        if (filter !== 'all' && filter !== 'no_pin' && filter !== 'inactive' && normalizeRole(u.role) !== filter) return false;
        if (!q) return true;
        return u.username?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q);
      })
      .sort((a, b) => (a.isActive === b.isActive ? 0 : a.isActive ? -1 : 1));
  }, [users, filter, search]);

  // transport_admin only ever receives transport users, so role chips add nothing for them.
  const roleChips = myRole === 'transport_admin' ? [] : APP_USER_ROLES.filter((r) => counts[r]);

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const confirmDelete = (u: AppUser) => {
    Alert.alert('Delete user?', `${u.username} will lose access to the web and mobile apps. This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setDeletingId(u.id);
          try {
            await deleteUser(u.id).unwrap();
            showToast(`${u.username} deleted`, 'success');
          } catch (err) {
            Alert.alert('Could not delete user', getApiErrorMessage(err));
          } finally {
            setDeletingId(null);
          }
        },
      },
    ]);
  };

  const renderUser = ({ item }: { item: AppUser }) => {
    const role = getAppUserRoleMeta(item.role);
    const editable = canEditUser(me?.role, item);
    const deletable = canDeleteUser(me?.role, me?.id, item);
    const isMe = me?.id === item.id;
    return (
      <PressableScale
        style={teamStyles.rowCard}
        onPress={editable ? () => navigation.navigate('UserForm', { user: item }) : undefined}
        scaleTo={0.985}
        accessibilityLabel={`Edit ${item.username}`}
      >
        <View style={[styles.row, !item.isActive && { opacity: 0.65 }]}>
          <Avatar name={item.username} size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.name} numberOfLines={1}>
              {item.username}
              {isMe ? <Text style={styles.you}>  (you)</Text> : null}
            </Text>
            <Text style={styles.email} numberOfLines={1}>{item.email}</Text>
          </View>
          {editable && <ChevronRight size={18} color={Colors.textTertiary} />}
        </View>

        <View style={styles.badges}>
          <Pill label={role.label} tone={role.tone} />
          <Pill label={item.isActive ? 'Active' : 'Inactive'} tone={item.isActive ? tones.green : tones.grey} dot />
          <Pill label={item.hasMobilePin ? 'PIN set' : 'No PIN'} tone={item.hasMobilePin ? tones.blue : tones.orange} icon={item.hasMobilePin ? KeyRound : Lock} />
        </View>

        <View style={styles.footer}>
          <Text style={[styles.footerText, !item.hasMobilePin && item.isActive && { color: Colors.warning }]} numberOfLines={2}>
            {!item.hasMobilePin && item.isActive ? "Can't sign in to the mobile app until a PIN is set" : `Added ${formatShortDate(item.createdAt)}`}
          </Text>
          {deletable && (
            <PressableScale
              style={[teamStyles.smallActionBtn, styles.deleteBtn]}
              onPress={() => confirmDelete(item)}
              disabled={deletingId === item.id}
              accessibilityLabel={`Delete ${item.username}`}
            >
              <Trash2 size={17} color={Colors.error} strokeWidth={2.2} />
            </PressableScale>
          )}
        </View>
      </PressableScale>
    );
  };

  const listHeader =
    activeWithoutPin > 0 && filter !== 'no_pin' ? (
      <PressableScale style={styles.banner} onPress={() => setFilter('no_pin')} accessibilityLabel="Show users without a PIN">
        <View style={styles.bannerIcon}>
          <Lock size={18} color={Colors.warning} strokeWidth={2.3} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.bannerTitle}>
            {activeWithoutPin} active {activeWithoutPin === 1 ? 'user has' : 'users have'} no PIN
          </Text>
          <Text style={styles.bannerText}>The mobile app signs in with a 6-digit PIN only. Tap to review and set one.</Text>
        </View>
        <ChevronRight size={18} color={Colors.warning} />
      </PressableScale>
    ) : undefined;

  const hasFilter = filter !== 'all' || search.trim().length > 0;

  React.useEffect(() => {
    if (filter === 'inactive' && counts.inactive === 0) setFilter('all');
  }, [filter, counts.inactive]);

  return (
    <View style={teamStyles.canvas}>
      <ScreenHeader
        title="Users"
        subtitle={isLoading ? 'Loading…' : `${users.length} ${users.length === 1 ? 'account' : 'accounts'}${counts.no_pin ? ` · ${counts.no_pin} without PIN` : ''}`}
        onBack={() => navigation.goBack()}
        right={
          canCreateUsers(me?.role) ? (
            <PressableScale style={teamStyles.headerAddBtn} onPress={() => navigation.navigate('UserForm')} accessibilityLabel="Create user">
              <Plus size={18} color={Colors.white} strokeWidth={2.6} />
              <Text style={teamStyles.headerAddText}>New</Text>
            </PressableScale>
          ) : null
        }
      >
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search username or email" style={{ marginTop: 12 }} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={teamStyles.chipRow} style={{ marginHorizontal: -Spacing.screen }}>
          <Chip label="All" count={counts.all} active={filter === 'all'} onPress={() => setFilter('all')} />
          {roleChips.map((r) => (
            <Chip key={r} label={getAppUserRoleMeta(r).label.replace(' (Driver)', '')} count={counts[r]} active={filter === r} onPress={() => setFilter(r)} />
          ))}
          <Chip icon={Lock} label="No PIN" count={counts.no_pin} active={filter === 'no_pin'} onPress={() => setFilter('no_pin')} />
          {counts.inactive > 0 && <Chip label="Inactive" count={counts.inactive} active={filter === 'inactive'} onPress={() => setFilter('inactive')} />}
        </ScrollView>
      </ScreenHeader>

      {isLoading ? (
        <View style={teamStyles.list}>
          {[0, 1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </View>
      ) : error ? (
        <EmptyState icon={AlertTriangle} title="Couldn't load users" message={getApiErrorMessage(error, 'Check your connection and try again.')} actionLabel="Retry" onAction={onRefresh} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(u) => u.id}
          renderItem={renderUser}
          ListHeaderComponent={listHeader}
          contentContainerStyle={teamStyles.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />}
          ListEmptyComponent={
            <EmptyState
              icon={hasFilter ? Users : UserCog}
              title={hasFilter ? 'No matching users' : 'No users yet'}
              message={hasFilter ? 'Try another search or filter.' : 'Create accounts and give each person a 6-digit PIN for the mobile app.'}
              actionLabel={hasFilter ? 'Clear filters' : canCreateUsers(me?.role) ? 'Create user' : undefined}
              onAction={
                hasFilter
                  ? () => {
                      setFilter('all');
                      setSearch('');
                    }
                  : () => navigation.navigate('UserForm')
              }
            />
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 15.5, fontWeight: '700', color: Colors.text, letterSpacing: -0.2 },
  you: { fontSize: 12.5, fontWeight: '600', color: Colors.textTertiary },
  email: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    minHeight: 44,
  },
  footerText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: Colors.textSecondary },
  deleteBtn: { backgroundColor: Colors.errorLight, borderColor: Colors.errorLight },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Radii.xl,
    backgroundColor: Colors.warningLight,
    marginBottom: 14,
  },
  bannerIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },
  bannerTitle: { fontSize: 14, fontWeight: '800', color: Colors.text },
  bannerText: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 2, lineHeight: 17 },
});

export default UsersScreen;
