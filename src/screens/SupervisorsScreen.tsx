import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl, ScrollView, Alert, Linking } from 'react-native';
import { AlertTriangle, Building2, Check, Mail, Pencil, Phone, Plus, Trash2, UserCheck } from 'lucide-react-native';
import { Colors, Spacing } from '../theme/colors';
import { Avatar, Button, Chip, EmptyState, PressableScale, ScreenHeader, SearchBar, SkeletonCard } from '../components/ui';
import { BottomSheet, ErrorBanner, FormField, Pill, ToggleRow, teamStyles, tones } from '../components/team';
import { isValidEmail } from '../components/team/userRules';
import { useToast } from '../components/Toast';
import { useDeleteSupervisorMutation, useGetSupervisorsQuery } from '../services/adminApi';
import { Supervisor, SupervisorInput, getApiErrorMessage, useCreateSupervisorMutation, useUpdateSupervisorMutation } from '../services/teamApi';

type Filter = 'all' | 'active' | 'inactive';

const SupervisorsScreen = ({ navigation }: any) => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Supervisor | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const { data, isLoading, isFetching, error, refetch } = useGetSupervisorsQuery(undefined, { refetchOnMountOrArgChange: true });
  const supervisors: Supervisor[] = Array.isArray(data) ? data : [];
  const [deleteSupervisor] = useDeleteSupervisorMutation();

  const counts = useMemo(
    () => ({
      all: supervisors.length,
      active: supervisors.filter((s) => s.isActive).length,
      inactive: supervisors.filter((s) => !s.isActive).length,
    }),
    [supervisors]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return supervisors.filter((s) => {
      if (filter === 'active' && !s.isActive) return false;
      if (filter === 'inactive' && s.isActive) return false;
      if (!q) return true;
      return (
        s.name?.toLowerCase().includes(q) ||
        s.phone?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q) ||
        s.cateringServiceName?.toLowerCase().includes(q)
      );
    });
  }, [supervisors, filter, search]);

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const openForm = (s: Supervisor | null) => {
    setEditing(s);
    setFormOpen(true);
  };

  const confirmDelete = (s: Supervisor) => {
    Alert.alert('Delete supervisor?', `${s.name} will be removed. This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteSupervisor(s.id).unwrap();
            showToast(`${s.name} deleted`, 'success');
          } catch (err) {
            Alert.alert('Could not delete', getApiErrorMessage(err));
          }
        },
      },
    ]);
  };

  const open = (url: string) => Linking.openURL(url).catch(() => showToast('Could not open the app for this action', 'error'));

  const renderItem = ({ item }: { item: Supervisor }) => (
    <View style={[teamStyles.rowCard, !item.isActive && { opacity: 0.7 }]}>
      <View style={styles.row}>
        <Avatar name={item.name} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
          {!!item.cateringServiceName && (
            <View style={styles.serviceRow}>
              <Building2 size={12} color={Colors.textTertiary} />
              <Text style={styles.service} numberOfLines={1}>{item.cateringServiceName}</Text>
            </View>
          )}
        </View>
        <Pill label={item.isActive ? 'Active' : 'Inactive'} tone={item.isActive ? tones.green : tones.grey} dot />
      </View>

      <View style={styles.contacts}>
        {!!item.phone && (
          <PressableScale style={styles.contact} onPress={() => open(`tel:${item.phone.replace(/[^\d+]/g, '')}`)} accessibilityLabel={`Call ${item.name}`}>
            <Phone size={15} color={Colors.primary} strokeWidth={2.2} />
            <Text style={styles.contactText} numberOfLines={1}>{item.phone}</Text>
          </PressableScale>
        )}
        {!!item.email && (
          <PressableScale style={styles.contact} onPress={() => open(`mailto:${item.email}`)} accessibilityLabel={`Email ${item.name}`}>
            <Mail size={15} color={Colors.primary} strokeWidth={2.2} />
            <Text style={styles.contactText} numberOfLines={1}>{item.email}</Text>
          </PressableScale>
        )}
      </View>

      <View style={styles.actions}>
        <Button title="Edit" icon={Pencil} variant="secondary" onPress={() => openForm(item)} style={styles.editBtn} />
        <PressableScale style={[teamStyles.smallActionBtn, styles.deleteBtn]} onPress={() => confirmDelete(item)} accessibilityLabel={`Delete ${item.name}`}>
          <Trash2 size={17} color={Colors.error} strokeWidth={2.2} />
        </PressableScale>
      </View>
    </View>
  );

  const hasFilter = filter !== 'all' || search.trim().length > 0;

  return (
    <View style={teamStyles.canvas}>
      <ScreenHeader
        title="Supervisors"
        subtitle={isLoading ? 'Loading…' : `${counts.active} active · ${counts.all} total`}
        onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home'))}
        right={
          <PressableScale style={teamStyles.headerAddBtn} onPress={() => openForm(null)} accessibilityLabel="Add supervisor">
            <Plus size={18} color={Colors.white} strokeWidth={2.6} />
            <Text style={teamStyles.headerAddText}>Add</Text>
          </PressableScale>
        }
      >
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search name, phone, email or service" style={{ marginTop: 12 }} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={teamStyles.chipRow} style={{ marginHorizontal: -Spacing.screen }}>
          <Chip label="All" count={counts.all} active={filter === 'all'} onPress={() => setFilter('all')} />
          <Chip label="Active" count={counts.active} active={filter === 'active'} onPress={() => setFilter('active')} />
          <Chip label="Inactive" count={counts.inactive} active={filter === 'inactive'} onPress={() => setFilter('inactive')} />
        </ScrollView>
      </ScreenHeader>

      {isLoading ? (
        <View style={teamStyles.list}>
          {[0, 1, 2].map((i) => <SkeletonCard key={i} />)}
        </View>
      ) : error ? (
        <EmptyState icon={AlertTriangle} title="Couldn't load supervisors" message={getApiErrorMessage(error, 'Check your connection and try again.')} actionLabel="Retry" onAction={onRefresh} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(s) => String(s.id)}
          renderItem={renderItem}
          contentContainerStyle={teamStyles.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />}
          ListEmptyComponent={
            <EmptyState
              icon={UserCheck}
              title={hasFilter ? 'No matching supervisors' : 'No supervisors yet'}
              message={hasFilter ? 'Try a different search or filter.' : 'Add the supervisors who run your events on site.'}
              actionLabel={hasFilter ? 'Clear filters' : 'Add supervisor'}
              onAction={
                hasFilter
                  ? () => {
                      setSearch('');
                      setFilter('all');
                    }
                  : () => openForm(null)
              }
            />
          }
        />
      )}

      <SupervisorFormSheet visible={formOpen} supervisor={editing} onClose={() => setFormOpen(false)} />
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Add / edit sheet                                                    */
/* ------------------------------------------------------------------ */

const EMPTY: SupervisorInput = { name: '', email: '', phone: '', cateringServiceName: 'SKC Caterers', isActive: true };

const SupervisorFormSheet = ({ visible, supervisor, onClose }: { visible: boolean; supervisor: Supervisor | null; onClose: () => void }) => {
  const { showToast } = useToast();
  const [form, setForm] = useState<SupervisorInput>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof SupervisorInput, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [createSupervisor, { isLoading: creating }] = useCreateSupervisorMutation();
  const [updateSupervisor, { isLoading: updating }] = useUpdateSupervisorMutation();

  useEffect(() => {
    if (!visible) return;
    setForm(
      supervisor
        ? {
            name: supervisor.name || '',
            email: supervisor.email || '',
            phone: supervisor.phone || '',
            cateringServiceName: supervisor.cateringServiceName || '',
            isActive: supervisor.isActive !== false,
          }
        : EMPTY
    );
    setErrors({});
    setFormError(null);
  }, [visible, supervisor]);

  const set = (key: keyof SupervisorInput) => (value: any) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async () => {
    // Mirrors backend validation (lib/validation isEmail / isPhone).
    const e: typeof errors = {};
    if (!form.name.trim()) e.name = 'Name is required';
    if (!form.phone.trim()) e.phone = 'Phone is required';
    else {
      const p = form.phone.trim();
      const digits = p.replace(/\D/g, '').length;
      if (!/^[0-9+\-() ]{8,15}$/.test(p) || digits < 8 || digits > 15) e.phone = 'Enter a valid phone number';
    }
    if (!form.email.trim()) e.email = 'Email is required';
    else if (!isValidEmail(form.email)) e.email = 'Enter a valid email address';
    if (!form.cateringServiceName.trim()) e.cateringServiceName = 'Service name is required';
    setErrors(e);
    if (Object.keys(e).length) return;

    const body: SupervisorInput = {
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      cateringServiceName: form.cateringServiceName.trim(),
      isActive: form.isActive,
    };
    try {
      if (supervisor) await updateSupervisor({ id: supervisor.id, ...body }).unwrap();
      else await createSupervisor(body).unwrap();
      showToast(supervisor ? `${body.name} updated` : `${body.name} added`, 'success');
      onClose();
    } catch (err) {
      setFormError(getApiErrorMessage(err, supervisor ? 'Failed to update supervisor' : 'Failed to add supervisor'));
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={supervisor ? 'Edit supervisor' : 'Add supervisor'}
      footer={<Button title={supervisor ? 'Save changes' : 'Add supervisor'} icon={Check} onPress={submit} loading={creating || updating} />}
    >
      <ErrorBanner message={formError} icon={AlertTriangle} />
      <FormField label="Full name" required value={form.name} onChangeText={set('name')} placeholder="e.g. Suresh Reddy" autoCapitalize="words" error={errors.name} />
      <FormField label="Phone" required icon={Phone} value={form.phone} onChangeText={set('phone')} placeholder="10-digit mobile" keyboardType="phone-pad" error={errors.phone} />
      <FormField
        label="Email"
        required
        icon={Mail}
        value={form.email}
        onChangeText={set('email')}
        placeholder="name@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        error={errors.email}
      />
      <FormField
        label="Catering service"
        required
        icon={Building2}
        value={form.cateringServiceName}
        onChangeText={set('cateringServiceName')}
        placeholder="e.g. SKC Caterers"
        error={errors.cateringServiceName}
      />
      <ToggleRow label="Active" description="Inactive supervisors stay on record but are hidden from active lists" value={form.isActive} onValueChange={set('isActive')} />
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 15.5, fontWeight: '700', color: Colors.text, letterSpacing: -0.2 },
  serviceRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  service: { flex: 1, fontSize: 12.5, color: Colors.textSecondary },
  contacts: { marginTop: 12, gap: 6 },
  contact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: Colors.background,
  },
  contactText: { flex: 1, fontSize: 13.5, fontWeight: '600', color: Colors.text },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  editBtn: { flex: 1, height: 44 },
  deleteBtn: { backgroundColor: Colors.errorLight, borderColor: Colors.errorLight },
});

export default SupervisorsScreen;
