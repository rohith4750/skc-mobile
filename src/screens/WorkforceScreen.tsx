import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl, ScrollView, Alert, Platform, Pressable } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  AlertTriangle,
  Calendar,
  CircleCheck,
  HardHat,
  IndianRupee,
  Plus,
  Power,
  Receipt,
  Trash2,
  Wallet,
  UserPlus,
} from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing, Typography } from '../theme/colors';
import {
  Avatar,
  Button,
  Chip,
  EmptyState,
  PressableScale,
  ScreenHeader,
  SearchBar,
  SectionHeader,
  Skeleton,
  SkeletonCard,
  StatusBadge,
  formatINR,
  formatINRCompact,
} from '../components/ui';
import {
  BottomSheet,
  ErrorBanner,
  FieldLabel,
  FormField,
  Pill,
  Stat,
  formatLongDate,
  getWorkforceRoleMeta,
  teamStyles,
  tones,
} from '../components/team';
import { useToast } from '../components/Toast';
import { useAuth } from '../services/AuthContext';
import { hasPermission, Permissions } from '../utils/rbac';
import { useCreateWorkforceMutation } from '../services/adminApi';
import {
  WORKFORCE_PAYMENT_METHODS,
  WORKFORCE_ROLES,
  WorkforceMember,
  WorkforcePayment,
  WorkforceRoleSummary,
  getApiErrorMessage,
  toLocalISODate,
  useDeleteWorkforceMemberMutation,
  useGetWorkforceOutstandingQuery,
  useGetWorkforceOverviewQuery,
  useRecordWorkforceRolePaymentMutation,
  useUpdateWorkforceMemberMutation,
} from '../services/teamApi';

/* ------------------------------------------------------------------ */
/* Dues logic                                                          */
/* ------------------------------------------------------------------ */

const METHOD_LABEL: Record<string, string> = Object.fromEntries(WORKFORCE_PAYMENT_METHODS.map((m) => [m.value, m.label]));

/**
 * Payments are stored per ROLE on the backend. The web app attributes a payment to a person by
 * prefixing its notes with the person's name ("Name - note"). When one worker's name is a prefix
 * of another's (e.g. "Ramesh" vs "Ramesh Kumar"), assign the payment to the longest match only
 * so it is never double-counted.
 */
const matchPaymentOwnerId = (p: WorkforcePayment, members: WorkforceMember[]): string | null => {
  const role = (p.role || 'other').toLowerCase();
  const notes = (p.notes || '').trim().toLowerCase();
  if (!notes) return null;
  let bestId: string | null = null;
  let bestLen = -1;
  for (const member of members) {
    if (role !== (member.role || '').toLowerCase()) continue;
    const name = (member.name || '').trim().toLowerCase();
    if (!name || !notes.startsWith(name)) continue;
    const next = notes.charAt(name.length);
    if (next !== '' && !/[\s\-–:,]/.test(next)) continue;
    if (name.length > bestLen) {
      bestLen = name.length;
      bestId = member.id;
    }
  }
  return bestId;
};

const stripNamePrefix = (notes: string | null | undefined, name: string) => {
  const n = (notes || '').trim();
  if (!n.toLowerCase().startsWith(name.trim().toLowerCase())) return n;
  return n.slice(name.trim().length).replace(/^[\s\-–:,]+/, '').trim();
};

type MemberDues = { billed: number; paidOnExpenses: number; paidDirect: number; outstanding: number; payments: WorkforcePayment[] };

const computeDues = (member: WorkforceMember, ownPayments: WorkforcePayment[]): MemberDues => {
  const billed = Number(member.totalAmount || 0);
  const paidOnExpenses = Number(member.totalPaidAmount || 0);
  const paidDirect = ownPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
  return { billed, paidOnExpenses, paidDirect, outstanding: Math.max(0, billed - paidOnExpenses - paidDirect), payments: ownPayments };
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

const WorkforceScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const canSeeMoney = hasPermission(user?.role, Permissions.MANAGE_WORKFORCE_PAYMENTS);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const overviewQ = useGetWorkforceOverviewQuery(undefined, { refetchOnMountOrArgChange: true });
  const outstandingQ = useGetWorkforceOutstandingQuery(undefined, { skip: !canSeeMoney, refetchOnMountOrArgChange: true });

  const members = overviewQ.data?.workforce ?? [];
  const payments = overviewQ.data?.workforcePayments ?? [];

  const duesById = useMemo(() => {
    const owned = new Map<string, WorkforcePayment[]>();
    payments.forEach((p) => {
      const ownerId = matchPaymentOwnerId(p, members);
      if (!ownerId) return;
      const list = owned.get(ownerId);
      if (list) list.push(p);
      else owned.set(ownerId, [p]);
    });
    const map: Record<string, MemberDues> = {};
    members.forEach((m) => {
      map[m.id] = computeDues(m, owned.get(m.id) || []);
    });
    return map;
  }, [members, payments]);

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    members.forEach((m) => {
      const r = (m.role || 'other').toLowerCase();
      counts[r] = (counts[r] || 0) + 1;
    });
    return counts;
  }, [members]);

  const roleChips = useMemo(() => WORKFORCE_ROLES.filter((r) => roleCounts[r]), [roleCounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = members.filter((m) => {
      if (roleFilter !== 'all' && (m.role || '').toLowerCase() !== roleFilter) return false;
      if (!q) return true;
      return m.name?.toLowerCase().includes(q) || getWorkforceRoleMeta(m.role).label.toLowerCase().includes(q);
    });
    return list.sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      if (canSeeMoney) {
        const diff = (duesById[b.id]?.outstanding || 0) - (duesById[a.id]?.outstanding || 0);
        if (diff !== 0) return diff;
      }
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [members, roleFilter, search, canSeeMoney, duesById]);

  const selected = useMemo(() => members.find((m) => m.id === selectedId) || null, [members, selectedId]);

  const onRefresh = useCallback(() => {
    overviewQ.refetch();
    if (canSeeMoney) outstandingQ.refetch();
  }, [overviewQ, outstandingQ, canSeeMoney]);

  const hasFilter = roleFilter !== 'all' || search.trim().length > 0;

  const renderMember = ({ item }: { item: WorkforceMember }) => {
    const meta = getWorkforceRoleMeta(item.role);
    const dues = duesById[item.id];
    const owed = dues?.outstanding || 0;
    return (
      <PressableScale style={teamStyles.rowCard} onPress={() => setSelectedId(item.id)} scaleTo={0.985} accessibilityLabel={`Open ${item.name}`}>
        <View style={[styles.memberRow, !item.isActive && { opacity: 0.6 }]}>
          <Avatar name={item.name} size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.memberName} numberOfLines={1}>{item.name}</Text>
            <View style={styles.pillRow}>
              <Pill label={meta.label} tone={meta.tone} />
              {!item.isActive && <Pill label="Inactive" tone={tones.grey} />}
            </View>
          </View>
          {canSeeMoney && (
            <View style={styles.oweCol}>
              <Text style={[styles.oweValue, { color: owed > 0 ? Colors.warning : Colors.success }]} numberOfLines={1}>
                {owed > 0 ? formatINR(owed) : 'Settled'}
              </Text>
              <Text style={styles.oweCaption}>{owed > 0 ? 'outstanding' : dues?.billed ? 'all paid' : 'no dues'}</Text>
            </View>
          )}
        </View>
        {canSeeMoney && !!dues?.billed && (
          <View style={styles.memberFooter}>
            <Text style={styles.footerText} numberOfLines={1}>
              {formatINRCompact(dues.billed)} billed · {formatINRCompact(dues.paidOnExpenses + dues.paidDirect)} paid · {item.expenseCount || 0}{' '}
              {item.expenseCount === 1 ? 'entry' : 'entries'}
            </Text>
          </View>
        )}
      </PressableScale>
    );
  };

  const header = canSeeMoney ? (
    <OutstandingSummary
      loading={outstandingQ.isLoading}
      failed={!!outstandingQ.error}
      data={outstandingQ.data}
      fallbackOutstanding={Object.values(duesById).reduce((s, d) => s + d.outstanding, 0)}
      activeRole={roleFilter}
      onRolePress={(r) => setRoleFilter((cur) => (cur === r ? 'all' : r))}
    />
  ) : undefined;

  return (
    <View style={teamStyles.canvas}>
      <ScreenHeader
        title="Workforce"
        subtitle={overviewQ.isLoading ? 'Loading team…' : `${members.length} ${members.length === 1 ? 'member' : 'members'} · ${members.filter((m) => m.isActive).length} active`}
        onBack={() => navigation.goBack()}
        right={
          <PressableScale style={teamStyles.headerAddBtn} onPress={() => setAddOpen(true)} accessibilityLabel="Add workforce member">
            <Plus size={18} color={Colors.white} strokeWidth={2.6} />
            <Text style={teamStyles.headerAddText}>Add</Text>
          </PressableScale>
        }
      >
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search by name or role" style={{ marginTop: 12 }} />
        {roleChips.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={teamStyles.chipRow} style={{ marginHorizontal: -Spacing.screen }}>
            <Chip label="All" count={members.length} active={roleFilter === 'all'} onPress={() => setRoleFilter('all')} />
            {roleChips.map((r) => (
              <Chip key={r} label={getWorkforceRoleMeta(r).plural} count={roleCounts[r]} active={roleFilter === r} onPress={() => setRoleFilter(r)} />
            ))}
          </ScrollView>
        )}
      </ScreenHeader>

      {overviewQ.isLoading ? (
        <ScrollView contentContainerStyle={teamStyles.list}>
          {canSeeMoney && <SummarySkeleton />}
          {[0, 1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </ScrollView>
      ) : overviewQ.error ? (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load workforce"
          message={getApiErrorMessage(overviewQ.error, 'Check your connection and try again.')}
          actionLabel="Retry"
          onAction={onRefresh}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(m) => m.id}
          renderItem={renderMember}
          contentContainerStyle={teamStyles.list}
          ListHeaderComponent={header}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={overviewQ.isFetching && !overviewQ.isLoading} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />
          }
          ListEmptyComponent={
            <EmptyState
              icon={HardHat}
              title={hasFilter ? 'No matching members' : 'No team members yet'}
              message={hasFilter ? 'Try a different name or role.' : 'Add chefs, supervisors, transport and labour to track their dues.'}
              actionLabel={hasFilter ? 'Clear filters' : 'Add member'}
              onAction={
                hasFilter
                  ? () => {
                      setSearch('');
                      setRoleFilter('all');
                    }
                  : () => setAddOpen(true)
              }
            />
          }
        />
      )}

      {selected && (
        <MemberSheet
          member={selected}
          dues={duesById[selected.id]}
          roleSummary={outstandingQ.data?.roleSummary?.find((r) => r.role === (selected.role || '').toLowerCase())}
          canSeeMoney={canSeeMoney}
          isLastMember={members.length === 1}
          onClose={() => setSelectedId(null)}
        />
      )}

      <AddMemberSheet visible={addOpen} onClose={() => setAddOpen(false)} defaultRole={roleFilter !== 'all' ? roleFilter : 'chef'} />
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Outstanding summary card                                            */
/* ------------------------------------------------------------------ */

const SummarySkeleton = () => (
  <View style={[styles.summary, { gap: 12 }]}>
    <Skeleton width="40%" height={12} />
    <Skeleton width="60%" height={28} />
    <Skeleton height={12} />
  </View>
);

const OutstandingSummary = ({
  loading,
  failed,
  data,
  fallbackOutstanding,
  activeRole,
  onRolePress,
}: {
  loading: boolean;
  failed: boolean;
  data?: { totalOutstanding: number; totalDues: number; totalPaid: number; roleSummary: WorkforceRoleSummary[] };
  fallbackOutstanding: number;
  activeRole: string;
  onRolePress: (role: string) => void;
}) => {
  if (loading) return <SummarySkeleton />;
  const total = data ? data.totalOutstanding : fallbackOutstanding;
  const roles = (data?.roleSummary || []).filter((r) => r.outstanding > 0 || r.totalDues > 0).sort((a, b) => b.outstanding - a.outstanding);

  return (
    <View style={styles.summary}>
      <View style={styles.summaryTop}>
        <View style={styles.summaryIcon}>
          <Wallet size={20} color={Colors.primary} strokeWidth={2.2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.summaryLabel}>Total outstanding</Text>
          <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {formatINR(total)}
          </Text>
        </View>
      </View>
      {failed || !data ? (
        <Text style={styles.summaryNote}>Estimated from member dues — the full outstanding report couldn't be loaded.</Text>
      ) : (
        <>
          <View style={styles.summaryStats}>
            <Stat label="Total dues" value={formatINRCompact(data.totalDues)} />
            <Stat label="Paid" value={formatINRCompact(data.totalPaid)} color={Colors.success} align="center" />
            <Stat label="Due" value={formatINRCompact(data.totalOutstanding)} color={data.totalOutstanding > 0 ? Colors.warning : Colors.success} align="right" />
          </View>
          {roles.length > 0 && (
            <View style={styles.roleList}>
              {roles.map((r) => {
                const meta = getWorkforceRoleMeta(r.role);
                const pct = r.totalDues > 0 ? Math.min(1, r.totalPaid / r.totalDues) : 1;
                const active = activeRole === r.role;
                return (
                  <Pressable
                    key={r.role}
                    onPress={() => onRolePress(r.role)}
                    style={[styles.roleRow, active && { backgroundColor: Colors.primaryLight }]}
                    accessibilityLabel={`Filter by ${meta.plural}`}
                  >
                    <View style={[styles.roleDot, { backgroundColor: meta.tone.color }]} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.roleRowTop}>
                        <Text style={styles.roleName} numberOfLines={1}>{meta.plural}</Text>
                        <Text style={[styles.roleAmt, { color: r.outstanding > 0 ? Colors.text : Colors.success }]}>
                          {r.outstanding > 0 ? formatINRCompact(r.outstanding) : 'Settled'}
                        </Text>
                      </View>
                      <View style={styles.track}>
                        <View style={[styles.trackFill, { width: `${pct * 100}%`, backgroundColor: pct >= 1 ? Colors.success : meta.tone.color }]} />
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      )}
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Member detail sheet + record payment                                */
/* ------------------------------------------------------------------ */

type HistoryEntry =
  | { kind: 'payment'; id: string; date: string; amount: number; method: string; note: string }
  | { kind: 'due'; id: string; date: string; amount: number; paid: number; status: string; label: string };

const MemberSheet = ({
  member,
  dues,
  roleSummary,
  canSeeMoney,
  isLastMember,
  onClose,
}: {
  member: WorkforceMember;
  dues?: MemberDues;
  roleSummary?: WorkforceRoleSummary;
  canSeeMoney: boolean;
  isLastMember: boolean;
  onClose: () => void;
}) => {
  const { showToast } = useToast();
  const meta = getWorkforceRoleMeta(member.role);
  const [mode, setMode] = useState<'details' | 'pay'>('details');
  const [updateMember, { isLoading: toggling }] = useUpdateWorkforceMemberMutation();
  const [deleteMember, { isLoading: deleting }] = useDeleteWorkforceMemberMutation();

  const history = useMemo<HistoryEntry[]>(() => {
    const list: HistoryEntry[] = [];
    (dues?.payments || []).forEach((p) =>
      list.push({
        kind: 'payment',
        id: `p-${p.id}`,
        date: p.paymentDate || p.createdAt || '',
        amount: Number(p.amount || 0),
        method: METHOD_LABEL[p.paymentMethod] || String(p.paymentMethod || 'cash').replace('_', ' '),
        note: stripNamePrefix(p.notes, member.name),
      })
    );
    (member.expenses || []).forEach((e) =>
      list.push({
        kind: 'due',
        id: `e-${e.id}`,
        date: e.paymentDate || e.createdAt || '',
        amount: Number(e.amount || 0),
        paid: Number(e.paidAmount || 0),
        status: e.paymentStatus || 'pending',
        label: e.order?.eventName || e.order?.customer?.name || e.description || 'Work entry',
      })
    );
    return list.sort((a, b) => {
      const ta = new Date(a.date).getTime();
      const tb = new Date(b.date).getTime();
      const na = isNaN(ta) ? -Infinity : ta;
      const nb = isNaN(tb) ? -Infinity : tb;
      if (na === nb) return 0;
      return nb - na;
    });
  }, [dues, member]);

  const toggleActive = async () => {
    try {
      await updateMember({ id: member.id, isActive: !member.isActive }).unwrap();
      showToast(member.isActive ? `${member.name} marked inactive` : `${member.name} is active again`, 'success');
    } catch (err) {
      Alert.alert('Could not update', getApiErrorMessage(err));
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      'Delete member?',
      `${member.name} will be removed from the workforce.${isLastMember ? '\n\nThis is the last member — all recorded workforce payments will also be cleared.' : ''}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteMember(member.id).unwrap();
              showToast(`${member.name} deleted`, 'success');
              onClose();
            } catch (err) {
              Alert.alert('Could not delete', getApiErrorMessage(err));
            }
          },
        },
      ]
    );
  };

  // One Modal for both modes: swapping between two Modals can glitch on iOS.
  const paying = mode === 'pay' && canSeeMoney;

  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={paying ? 'Record payment' : member.name}
      subtitle={
        paying
          ? `${member.name} · ${meta.label}`
          : `${meta.label} · ${member.isActive ? 'Active' : 'Inactive'}${member.createdAt ? ` · since ${formatLongDate(member.createdAt)}` : ''}`
      }
      footer={
        paying ? undefined : (
        <View style={{ gap: 10 }}>
          {canSeeMoney && <Button title="Record payment" icon={IndianRupee} onPress={() => setMode('pay')} />}
          <View style={styles.footerRow}>
            <Button
              title={member.isActive ? 'Mark inactive' : 'Mark active'}
              icon={Power}
              variant="secondary"
              onPress={toggleActive}
              loading={toggling}
              style={{ flex: 1 }}
            />
            <PressableScale
              style={[teamStyles.smallActionBtn, styles.deleteBtn]}
              onPress={confirmDelete}
              disabled={deleting}
              accessibilityLabel={`Delete ${member.name}`}
            >
              <Trash2 size={18} color={Colors.error} strokeWidth={2.2} />
            </PressableScale>
          </View>
        </View>
        )
      }
    >
      {paying ? (
        <RecordPaymentForm member={member} outstanding={dues?.outstanding || 0} onDone={() => setMode('details')} />
      ) : canSeeMoney ? (
        <>
          <View style={styles.statBox}>
            <Stat label="Billed" value={formatINR(dues?.billed || 0)} />
            <Stat label="Paid" value={formatINR((dues?.paidOnExpenses || 0) + (dues?.paidDirect || 0))} color={Colors.success} align="center" />
            <Stat
              label="Outstanding"
              value={formatINR(dues?.outstanding || 0)}
              color={(dues?.outstanding || 0) > 0 ? Colors.warning : Colors.success}
              align="right"
            />
          </View>
          {roleSummary && (
            <Text style={styles.roleNote}>
              All {meta.plural.toLowerCase()}: {formatINR(roleSummary.outstanding)} outstanding across {roleSummary.expenseCount}{' '}
              {roleSummary.expenseCount === 1 ? 'entry' : 'entries'}
            </Text>
          )}

          <SectionHeader title="Payment history" style={{ marginTop: 18 }} />
          {history.length === 0 ? (
            <View style={styles.historyEmpty}>
              <Receipt size={22} color={Colors.textTertiary} strokeWidth={1.8} />
              <Text style={styles.historyEmptyText}>No dues or payments recorded for {member.name} yet.</Text>
            </View>
          ) : (
            history.slice(0, 60).map((h) => <HistoryRow key={h.id} entry={h} />)
          )}
          {history.length > 60 && <Text style={styles.roleNote}>Showing the latest 60 of {history.length} entries.</Text>}
        </>
      ) : (
        <View style={styles.historyEmpty}>
          <Text style={styles.historyEmptyText}>Payment details are only visible to super admins.</Text>
        </View>
      )}
    </BottomSheet>
  );
};

const HistoryRow = ({ entry }: { entry: HistoryEntry }) => {
  if (entry.kind === 'payment') {
    return (
      <View style={styles.historyRow}>
        <View style={[styles.historyIcon, { backgroundColor: Colors.successLight }]}>
          <CircleCheck size={16} color={Colors.success} strokeWidth={2.3} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.historyTitle} numberOfLines={1}>Payment · {entry.method}</Text>
          <Text style={styles.historyMeta} numberOfLines={2}>
            {formatLongDate(entry.date)}
            {entry.note ? ` · ${entry.note}` : ''}
          </Text>
        </View>
        <Text style={[styles.historyAmt, { color: Colors.success }]}>−{formatINR(entry.amount)}</Text>
      </View>
    );
  }
  return (
    <View style={styles.historyRow}>
      <View style={[styles.historyIcon, { backgroundColor: Colors.warningLight }]}>
        <Receipt size={16} color={Colors.warning} strokeWidth={2.3} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.historyTitle} numberOfLines={1}>{entry.label}</Text>
        <Text style={styles.historyMeta} numberOfLines={1}>
          {formatLongDate(entry.date)}
          {entry.paid > 0 ? ` · ${formatINRCompact(entry.paid)} paid` : ''}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text style={styles.historyAmt}>{formatINR(entry.amount)}</Text>
        <StatusBadge status={entry.status} size="sm" />
      </View>
    </View>
  );
};

const RecordPaymentForm = ({
  member,
  outstanding,
  onDone,
}: {
  member: WorkforceMember;
  outstanding: number;
  onDone: () => void;
}) => {
  const { showToast } = useToast();
  const meta = getWorkforceRoleMeta(member.role);
  const [recordPayment, { isLoading }] = useRecordWorkforceRolePaymentMutation();
  const [amount, setAmount] = useState(outstanding > 0 ? String(Number(outstanding.toFixed(2))) : '');
  const [method, setMethod] = useState<string>('cash');
  const [date, setDate] = useState(new Date());
  const [showPicker, setShowPicker] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const trimmedAmount = amount.trim();
  const validDecimal = /^\d+(?:\.\d{1,2})?$/.test(trimmedAmount);
  const amountNum = validDecimal ? Number(trimmedAmount) : NaN;
  const amountError =
    trimmedAmount && (!validDecimal || !Number.isFinite(amountNum) || amountNum <= 0)
      ? 'Enter a valid amount greater than ₹0'
      : null;

  const submit = async () => {
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setError('Enter a valid amount.');
      return;
    }
    setError(null);
    try {
      await recordPayment({
        amount: amountNum,
        role: (member.role || 'other').toLowerCase(),
        paymentMethod: method,
        // Same convention as the web app: notes start with the person's name.
        notes: notes.trim() ? `${member.name} - ${notes.trim()}` : member.name,
        paymentDate: toLocalISODate(date),
      }).unwrap();
      showToast(`${formatINR(amountNum)} paid to ${member.name}`, 'success');
      onDone();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to record payment'));
    }
  };

  return (
    <>
      <ErrorBanner message={error} icon={AlertTriangle} />
      <FormField
        label="Amount"
        required
        hint={outstanding > 0 ? `Due ${formatINR(outstanding)}` : 'No dues pending'}
        icon={IndianRupee}
        value={amount}
        onChangeText={(t) => setAmount(t.replace(/[^0-9.]/g, ''))}
        keyboardType="decimal-pad"
        placeholder="0"
        error={amountError}
        style={{ fontSize: 20, fontWeight: '800' }}
      />
      {outstanding > 0 && (
        <View style={[teamStyles.chipWrap, { marginTop: -6, marginBottom: 16 }]}>
          <Chip
            label={`Full due ${formatINRCompact(outstanding)}`}
            active={amountNum === Number(outstanding.toFixed(2))}
            onPress={() => setAmount(String(Number(outstanding.toFixed(2))))}
          />
          {outstanding >= 2000 && (
            <Chip
              label={`Half ${formatINRCompact(outstanding / 2)}`}
              active={amountNum === Number((outstanding / 2).toFixed(2))}
              onPress={() => setAmount(String(Number((outstanding / 2).toFixed(2))))}
            />
          )}
        </View>
      )}

      <FieldLabel label="Payment method" required />
      <View style={[teamStyles.chipWrap, { marginBottom: 16 }]}>
        {WORKFORCE_PAYMENT_METHODS.map((m) => (
          <Chip key={m.value} label={m.label} active={method === m.value} onPress={() => setMethod(m.value)} />
        ))}
      </View>

      <FieldLabel label="Payment date" />
      <View style={[teamStyles.chipWrap, { marginBottom: 16 }]}>
        <Chip icon={Calendar} label={formatLongDate(date)} active onPress={() => setShowPicker((s) => !s)} />
        {toLocalISODate(date) !== toLocalISODate() && <Chip label="Today" onPress={() => setDate(new Date())} />}
      </View>
      {showPicker && (
        <DateTimePicker
          value={date}
          mode="date"
          maximumDate={new Date()}
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(event: any, d?: Date) => {
            setShowPicker(false);
            if (d && event.type !== 'dismissed') setDate(d);
          }}
        />
      )}

      <FormField label="Notes" hint="Optional" value={notes} onChangeText={setNotes} placeholder="e.g. Advance for Sunday event" multiline />
      <Text style={styles.roleNote}>
        Recorded against the {meta.label.toLowerCase()} role and tagged with {member.name}'s name, the same way the web app does it.
      </Text>
      <View style={[styles.footerRow, { marginTop: 16 }]}>
        <Button title="Back" variant="secondary" onPress={onDone} style={{ flex: 1 }} disabled={isLoading} />
        <Button title="Save payment" icon={Wallet} onPress={submit} loading={isLoading} disabled={!!amountError || !amount} style={{ flex: 1.4 }} />
      </View>
    </>
  );
};

/* ------------------------------------------------------------------ */
/* Add member                                                          */
/* ------------------------------------------------------------------ */

const AddMemberSheet = ({ visible, onClose, defaultRole }: { visible: boolean; onClose: () => void; defaultRole: string }) => {
  const { showToast } = useToast();
  const [createMember, { isLoading }] = useCreateWorkforceMutation();
  const [name, setName] = useState('');
  const [role, setRole] = useState<string>(defaultRole);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (visible) {
      setName('');
      setRole(defaultRole);
      setError(null);
    }
  }, [visible, defaultRole]);

  const submit = async () => {
    if (!name.trim()) {
      setError('Name is required.');
      return;
    }
    try {
      await createMember({ name: name.trim(), role, isActive: true }).unwrap();
      showToast(`${name.trim()} added`, 'success');
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to add member'));
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Add team member"
      subtitle="Dues are matched to members by name from expenses."
      footer={<Button title="Add member" icon={UserPlus} onPress={submit} loading={isLoading} disabled={!name.trim()} />}
    >
      <ErrorBanner message={error} icon={AlertTriangle} />
      <FormField label="Full name" required value={name} onChangeText={setName} placeholder="e.g. Ramesh Kumar" autoCapitalize="words" autoFocus />
      <FieldLabel label="Role" required />
      <View style={teamStyles.chipWrap}>
        {WORKFORCE_ROLES.map((r) => (
          <Chip key={r} label={getWorkforceRoleMeta(r).label} active={role === r} onPress={() => setRole(r)} />
        ))}
      </View>
    </BottomSheet>
  );
};

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

const styles = StyleSheet.create({
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  memberName: { fontSize: 15.5, fontWeight: '700', color: Colors.text, letterSpacing: -0.2 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 5 },
  oweCol: { alignItems: 'flex-end', maxWidth: '40%' },
  oweValue: { fontSize: 16, fontWeight: '800', letterSpacing: -0.3 },
  oweCaption: { fontSize: 11, fontWeight: '600', color: Colors.textTertiary, marginTop: 2 },
  memberFooter: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.borderLight },
  footerText: { fontSize: 12.5, fontWeight: '600', color: Colors.textSecondary },

  summary: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    marginBottom: 16,
    ...Shadows.small,
  },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  summaryLabel: { ...Typography.overline, color: Colors.textSecondary },
  summaryValue: { ...Typography.display, fontSize: 28, color: Colors.text, marginTop: 2 },
  summaryNote: { ...Typography.caption, color: Colors.textSecondary, marginTop: 12 },
  summaryStats: { flexDirection: 'row', gap: 8, marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: Colors.borderLight },
  roleList: { marginTop: 14, gap: 2 },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 8, borderRadius: Radii.md, marginHorizontal: -8 },
  roleDot: { width: 8, height: 8, borderRadius: 4 },
  roleRowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  roleName: { flex: 1, fontSize: 13.5, fontWeight: '700', color: Colors.text },
  roleAmt: { fontSize: 13.5, fontWeight: '800' },
  track: { height: 4, borderRadius: 2, backgroundColor: Colors.surfaceSubtle, marginTop: 6, overflow: 'hidden' },
  trackFill: { height: '100%', borderRadius: 2 },

  statBox: { flexDirection: 'row', gap: 8, backgroundColor: Colors.background, borderRadius: Radii.lg, padding: 14 },
  roleNote: { ...Typography.caption, color: Colors.textSecondary, marginTop: 10, lineHeight: 17 },
  historyEmpty: { alignItems: 'center', gap: 8, paddingVertical: 24, paddingHorizontal: 12 },
  historyEmptyText: { ...Typography.body, color: Colors.textSecondary, textAlign: 'center' },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  historyIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  historyTitle: { fontSize: 14, fontWeight: '700', color: Colors.text },
  historyMeta: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  historyAmt: { fontSize: 14, fontWeight: '800', color: Colors.text },

  footerRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  deleteBtn: { width: 52, height: 52, borderRadius: Radii.lg, backgroundColor: Colors.errorLight, borderColor: Colors.errorLight },
});

export default WorkforceScreen;
