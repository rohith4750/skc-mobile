import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { printAndSharePdf } from '../utils/pdfSharing';
import {
  Plus,
  Share2,
  ArrowRight,
  Trash2,
  Pencil,
  Layers,
  Check,
  UtensilsCrossed,
} from 'lucide-react-native';
import { Colors, Fonts, Radii, Spacing, TabularNums } from '../theme/colors';
import {
  AppSheet,
  Button,
  Chip,
  ConfirmSheet,
  EmptyState,
  IconButton,
  PressableScale,
  ScreenHeader,
  SearchBar,
  formatINR,
} from '../components/ui';
import { useGetMenuQuery } from '../services/menuApi';
import { useToast } from '../components/Toast';

const STORAGE_KEY = 'skc_packages_v1';

export type CateringPackage = {
  id: string;
  name: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snacks' | 'hi-tea';
  ratePerPlate: number;
  minGuests: number;
  description: string;
  menuItemIds: string[];
  createdAt: string;
};

const MEAL_OPTIONS: { key: CateringPackage['mealType']; label: string }[] = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snacks', label: 'Snacks' },
  { key: 'hi-tea', label: 'Hi-Tea' },
];

const DEFAULT_PACKAGES: CateringPackage[] = [
  {
    id: 'pkg_morning',
    name: 'Classic Morning Tiffin',
    mealType: 'breakfast',
    ratePerPlate: 140,
    minGuests: 50,
    description: 'Traditional South Indian vegetarian breakfast with chutneys, sambar & hot filter coffee.',
    menuItemIds: [],
    createdAt: new Date().toISOString(),
  },
  {
    id: 'pkg_muhurtham',
    name: 'Traditional Muhurtham Lunch',
    mealType: 'lunch',
    ratePerPlate: 320,
    minGuests: 100,
    description: 'Authentic banana-leaf wedding feast with sweets, flavoured rice, curries, pappu, sambar & curd.',
    menuItemIds: [],
    createdAt: new Date().toISOString(),
  },
  {
    id: 'pkg_reception',
    name: 'Executive Reception Dinner',
    mealType: 'dinner',
    ratePerPlate: 420,
    minGuests: 150,
    description: 'Curated vegetarian buffet with welcome drinks, starters, North & South Indian mains & desserts.',
    menuItemIds: [],
    createdAt: new Date().toISOString(),
  },
];

const esc = (v: any) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const PackagesScreen = ({ navigation }: any) => {
  const { showToast } = useToast();
  const { data: menuItems = [] } = useGetMenuQuery();

  const [packages, setPackages] = useState<CateringPackage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CateringPackage | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CateringPackage | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [mealType, setMealType] = useState<CateringPackage['mealType']>('lunch');
  const [rate, setRate] = useState('');
  const [minGuests, setMinGuests] = useState('50');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dishSearch, setDishSearch] = useState('');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw);
          setPackages(Array.isArray(parsed) ? parsed : DEFAULT_PACKAGES);
        } else {
          setPackages(DEFAULT_PACKAGES);
          AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_PACKAGES)).catch(() => {});
        }
      })
      .catch(() => setPackages(DEFAULT_PACKAGES))
      .finally(() => setLoaded(true));
  }, []);

  const persist = async (next: CateringPackage[]): Promise<boolean> => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setPackages(next);
      return true;
    } catch {
      showToast('Could not save packages locally', 'error');
      return false;
    }
  };

  const menuById = useMemo(() => {
    const m = new Map<string, any>();
    menuItems.forEach((it) => m.set(it.id, it));
    return m;
  }, [menuItems]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return packages.filter((p) => {
      if (filter !== 'all' && p.mealType !== filter) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    });
  }, [packages, filter, search]);

  const filteredDishes = useMemo(() => {
    const q = dishSearch.trim().toLowerCase();
    return menuItems
      .filter(
        (m) =>
          (m.isActive || selectedIds.includes(m.id)) &&
          (!q || String(m.name || '').toLowerCase().includes(q) || String(m.nameTelugu || '').toLowerCase().includes(q))
      )
      .slice(0, 60);
  }, [menuItems, dishSearch, selectedIds]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setMealType('lunch');
    setRate('');
    setMinGuests('50');
    setDescription('');
    setSelectedIds([]);
    setDishSearch('');
    setSheetOpen(true);
  };

  const openEdit = (pkg: CateringPackage) => {
    setEditing(pkg);
    setName(pkg.name);
    setMealType(pkg.mealType);
    setRate(String(pkg.ratePerPlate));
    setMinGuests(String(pkg.minGuests));
    setDescription(pkg.description);
    setSelectedIds(pkg.menuItemIds || []);
    setDishSearch('');
    setSheetOpen(true);
  };

  const savePackage = async () => {
    if (!name.trim()) {
      showToast('Enter a package name', 'error');
      return;
    }
    const price = Number(rate);
    if (!Number.isFinite(price) || price <= 0) {
      showToast('Enter a valid per-plate rate', 'error');
      return;
    }
    const guestsRaw = parseInt(minGuests, 10);
    if (!Number.isFinite(guestsRaw) || guestsRaw <= 0) {
      showToast('Enter a valid minimum guest count', 'error');
      return;
    }
    const guests = guestsRaw;
    if (editing) {
      const next = packages.map((p) =>
        p.id === editing.id
          ? { ...p, name: name.trim(), mealType, ratePerPlate: price, minGuests: guests, description: description.trim(), menuItemIds: selectedIds }
          : p
      );
      if (await persist(next)) showToast('Package updated', 'success');
    } else {
      const created: CateringPackage = {
        id: `pkg_${Date.now()}`,
        name: name.trim(),
        mealType,
        ratePerPlate: price,
        minGuests: guests,
        description: description.trim(),
        menuItemIds: selectedIds,
        createdAt: new Date().toISOString(),
      };
      await persist([created, ...packages]);
      showToast('Package created', 'success');
    }
    setSheetOpen(false);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await persist(packages.filter((p) => p.id !== deleteTarget.id));
    setDeleteTarget(null);
    showToast('Package deleted', 'info');
  };

  const toggleDish = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const useInOrder = (pkg: CateringPackage) => {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const sessionId = `mt_${Date.now()}`;
    const prefill = {
      eventName: pkg.name,
      eventDate: today,
      orderType: 'EVENT',
      totalAmount: pkg.ratePerPlate * pkg.minGuests,
      numberOfMembers: pkg.minGuests,
      mealTypeAmounts: {
        [sessionId]: {
          menuType: pkg.mealType,
          eventName: pkg.name,
          venue: '',
          date: today,
          time: '',
          pricingMethod: 'plate-based',
          numberOfPlates: pkg.minGuests,
          platePrice: pkg.ratePerPlate,
          manualAmount: 0,
          amount: pkg.ratePerPlate * pkg.minGuests,
          numberOfMembers: pkg.minGuests,
          services: [],
          description: pkg.description,
        },
      },
      items: pkg.menuItemIds.map((id) => ({ menuItemId: id, quantity: 1, mealType: sessionId })),
    };
    navigation.navigate('Orders', { screen: 'NewOrder', params: { duplicateFrom: prefill } });
  };

  const shareBrochure = async (pkg: CateringPackage) => {
    if (sharingId) return;
    setSharingId(pkg.id);
    try {
      const dishes = pkg.menuItemIds.map((id) => menuById.get(id)).filter(Boolean);
      const dishRows =
        dishes.length > 0
          ? dishes.map((d: any, i: number) => `<tr><td>${i + 1}</td><td>${esc(d.name)}${d.nameTelugu ? ` <span class="tel">(${esc(d.nameTelugu)})</span>` : ''}</td></tr>`).join('')
          : `<tr><td colspan="2" style="color:#666;font-style:italic;">Customisable dish selection — contact us to finalise your menu.</td></tr>`;
      const html = `
        <html><head><style>
          body { font-family: -apple-system, Arial, sans-serif; padding: 32px; color: #14171F; }
          .head { border-bottom: 3px solid #8B0A1F; padding-bottom: 14px; margin-bottom: 20px; }
          .brand { font-size: 11px; letter-spacing: 1.5px; color: #8B0A1F; font-weight: 700; text-transform: uppercase; }
          h1 { margin: 6px 0 4px; font-size: 24px; color: #14171F; }
          .sub { color: #555B67; font-size: 13px; }
          .rate { background: #F9ECEF; border: 1px solid #ECCAD1; border-radius: 10px; padding: 14px 18px; margin: 18px 0; display: flex; justify-content: space-between; align-items: center; }
          .price { font-size: 24px; font-weight: 800; color: #8B0A1F; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          th, td { border-bottom: 1px solid #E5E7EB; padding: 9px 10px; text-align: left; font-size: 13px; }
          th { background: #F4F5F7; font-size: 11px; text-transform: uppercase; letter-spacing: 0.6px; color: #555B67; }
          .tel { color: #6B7280; font-size: 12px; }
          .foot { margin-top: 28px; padding-top: 12px; border-top: 1px solid #DFE3EA; font-size: 11.5px; color: #6B7280; }
        </style></head><body>
          <div class="head">
            <div class="brand">Srivatsasa &amp; Koundinya Caterers · Pure Vegetarian · Estd. 1989</div>
            <h1>${esc(pkg.name)}</h1>
            <div class="sub">${esc(pkg.mealType.toUpperCase())} PACKAGE · Minimum ${pkg.minGuests} guests</div>
          </div>
          ${pkg.description ? `<p style="font-size:13.5px;line-height:1.55;color:#374151;">${esc(pkg.description)}</p>` : ''}
          <div class="rate">
            <div><div style="font-size:11px;font-weight:700;color:#555B67;text-transform:uppercase;">Package Rate</div><div style="font-size:12px;color:#6B7280;margin-top:2px;">Estimate for ${pkg.minGuests} plates: ${esc(formatINR(pkg.ratePerPlate * pkg.minGuests))}</div></div>
            <div class="price">${esc(formatINR(pkg.ratePerPlate))} <span style="font-size:12px;font-weight:600;color:#555B67;">/ plate</span></div>
          </div>
          <table><thead><tr><th style="width:42px;">#</th><th>Included Menu Items</th></tr></thead><tbody>${dishRows}</tbody></table>
          <div class="foot">Srivatsasa &amp; Koundinya Caterers · Pure Vegetarian Specialists · Call: 9866525102</div>
        </body></html>
      `;
      await printAndSharePdf(html, {
        dialogTitle: `${pkg.name} Rate Card`,
        fileName: `${pkg.name.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}_rate_card`,
      });
    } catch {
      showToast('Could not generate rate card PDF', 'error');
    } finally {
      setSharingId(null);
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Menu packages"
        subtitle={`${packages.length} rate cards saved`}
        onBack={() => navigation.goBack()}
        right={
          <PressableScale style={styles.newBtn} onPress={openCreate} accessibilityLabel="New package">
            <Plus size={16} color={Colors.white} strokeWidth={2.4} />
            <Text style={styles.newBtnText}>New</Text>
          </PressableScale>
        }
      >
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search package name" style={{ marginTop: 10 }} />
        <FlatList
          horizontal
          data={[{ key: 'all', label: 'All' }, ...MEAL_OPTIONS]}
          keyExtractor={(x) => x.key}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6, paddingTop: 10 }}
          renderItem={({ item }) => (
            <Chip label={item.label} active={filter === item.key} onPress={() => setFilter(item.key)} />
          )}
        />
      </ScreenHeader>

      {!loaded ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const dishCount = item.menuItemIds.length;
            const estTotal = item.ratePerPlate * item.minGuests;
            return (
              <View style={styles.card}>
                <View style={styles.stripe} />
                <View style={styles.cardInner}>
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.mealTag}>{item.mealType.toUpperCase()} · MIN {item.minGuests}</Text>
                      <Text style={styles.pkgName} numberOfLines={1}>{item.name}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.rateValue}>{formatINR(item.ratePerPlate)}</Text>
                      <Text style={styles.rateUnit}>per plate</Text>
                    </View>
                  </View>

                  {!!item.description && (
                    <Text style={styles.desc} numberOfLines={2}>{item.description}</Text>
                  )}

                  <View style={styles.metaRow}>
                    <UtensilsCrossed size={12} color={Colors.textTertiary} strokeWidth={1.9} />
                    <Text style={styles.metaText}>
                      {dishCount > 0 ? `${dishCount} dishes selected` : 'No fixed dishes linked yet'} · Starts at {formatINR(estTotal)}
                    </Text>
                  </View>

                  <View style={styles.footer}>
                    <Pressable style={styles.iconAction} onPress={() => openEdit(item)} hitSlop={4}>
                      <Pencil size={14} color={Colors.textSecondary} strokeWidth={1.9} />
                    </Pressable>
                    <Pressable style={styles.iconAction} onPress={() => setDeleteTarget(item)} hitSlop={4}>
                      <Trash2 size={14} color={Colors.error} strokeWidth={1.9} />
                    </Pressable>
                    <Pressable style={styles.pdfBtn} onPress={() => shareBrochure(item)} disabled={!!sharingId}>
                      {sharingId === item.id ? (
                        <ActivityIndicator size="small" color={Colors.text} />
                      ) : (
                        <>
                          <Share2 size={13} color={Colors.text} strokeWidth={2} />
                          <Text style={styles.pdfText}>Rate card</Text>
                        </>
                      )}
                    </Pressable>
                    <Pressable style={styles.useBtn} onPress={() => useInOrder(item)}>
                      <Text style={styles.useText}>Use in order</Text>
                      <ArrowRight size={13} color={Colors.white} strokeWidth={2.2} />
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon={Layers}
              title="No packages found"
              message="Create reusable menu packages to quote events in seconds."
              actionLabel="New package"
              onAction={openCreate}
            />
          }
        />
      )}

      <AppSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? 'Edit package' : 'New menu package'}
        subtitle="Build a reusable quote template"
        showClose
        footer={<Button title={editing ? 'Save changes' : 'Create package'} icon={Check} onPress={savePackage} />}
      >
        <Text style={styles.label}>Package name</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Gold Muhurtham Feast" placeholderTextColor={Colors.textTertiary} />

        <Text style={styles.label}>Meal type</Text>
        <View style={styles.wrapRow}>
          {MEAL_OPTIONS.map((m) => (
            <Chip key={m.key} label={m.label} active={mealType === m.key} onPress={() => setMealType(m.key)} />
          ))}
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Rate / plate (₹)</Text>
            <TextInput style={[styles.input, TabularNums]} value={rate} onChangeText={setRate} keyboardType="numeric" placeholder="320" placeholderTextColor={Colors.textTertiary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Min guests</Text>
            <TextInput style={[styles.input, TabularNums]} value={minGuests} onChangeText={setMinGuests} keyboardType="numeric" placeholder="100" placeholderTextColor={Colors.textTertiary} />
          </View>
        </View>

        <Text style={styles.label}>Description</Text>
        <TextInput
          style={[styles.input, { minHeight: 62, textAlignVertical: 'top', paddingTop: 10 }]}
          value={description}
          onChangeText={setDescription}
          multiline
          placeholder="Short summary for customer brochure"
          placeholderTextColor={Colors.textTertiary}
        />

        <Text style={styles.label}>Link menu dishes ({selectedIds.length} selected)</Text>
        <SearchBar value={dishSearch} onChangeText={setDishSearch} placeholder="Filter dishes…" style={{ marginBottom: 8 }} />
        <View style={styles.dishBox}>
          {filteredDishes.map((d) => {
            const on = selectedIds.includes(d.id);
            return (
              <Pressable key={d.id} onPress={() => toggleDish(d.id)} style={[styles.dishRow, on && styles.dishRowOn]}>
                <Text style={[styles.dishName, on && { color: Colors.primary, fontFamily: Fonts.semiBold }]} numberOfLines={1}>
                  {d.name}
                </Text>
                <View style={[styles.checkDot, on && styles.checkDotOn]}>
                  {on && <Check size={11} color={Colors.white} strokeWidth={3} />}
                </View>
              </Pressable>
            );
          })}
          {filteredDishes.length === 0 && <Text style={styles.emptyDish}>No dishes match</Text>}
        </View>
      </AppSheet>

      <ConfirmSheet
        visible={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete package"
        message={`Delete "${deleteTarget?.name || ''}" from your saved rate cards?`}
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
  list: { paddingHorizontal: Spacing.screen, paddingTop: 12, paddingBottom: 32, flexGrow: 1 },

  card: { flexDirection: 'row', backgroundColor: Colors.surface, borderRadius: Radii.lg, borderWidth: 1, borderColor: Colors.border, marginBottom: 10, overflow: 'hidden' },
  stripe: { width: 3, backgroundColor: Colors.primary },
  cardInner: { flex: 1, padding: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  mealTag: { fontFamily: Fonts.bold, fontSize: 9.5, letterSpacing: 0.7, color: Colors.secondary },
  pkgName: { fontFamily: Fonts.semiBold, fontSize: 15, color: Colors.text, marginTop: 2 },
  rateValue: { fontFamily: Fonts.bold, fontSize: 17, color: Colors.text, ...TabularNums },
  rateUnit: { fontFamily: Fonts.regular, fontSize: 10.5, color: Colors.textTertiary },
  desc: { fontFamily: Fonts.regular, fontSize: 12.5, color: Colors.textSecondary, marginTop: 6, lineHeight: 17 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  metaText: { fontFamily: Fonts.medium, fontSize: 11.5, color: Colors.textSecondary, ...TabularNums },

  footer: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 10, paddingTop: 9, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.borderLight },
  iconAction: { width: 32, height: 32, borderRadius: Radii.sm, borderWidth: 1, borderColor: Colors.borderLight, backgroundColor: Colors.surfaceSubtle, alignItems: 'center', justifyContent: 'center' },
  pdfBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 10, borderRadius: Radii.sm, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceSubtle, marginLeft: 'auto' },
  pdfText: { fontFamily: Fonts.semiBold, fontSize: 11.5, color: Colors.text },
  useBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 11, borderRadius: Radii.sm, backgroundColor: Colors.primary },
  useText: { fontFamily: Fonts.semiBold, fontSize: 11.5, color: Colors.white },

  label: { fontFamily: Fonts.semiBold, fontSize: 12, color: Colors.textSecondary, marginTop: 12, marginBottom: 5 },
  input: { fontFamily: Fonts.regular, height: 42, borderRadius: Radii.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background, paddingHorizontal: 12, fontSize: 14, color: Colors.text },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row2: { flexDirection: 'row', gap: 10 },
  dishBox: { borderWidth: 1, borderColor: Colors.border, borderRadius: Radii.md, overflow: 'hidden', marginBottom: 8 },
  dishRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.borderLight },
  dishRowOn: { backgroundColor: Colors.primaryLight },
  dishName: { fontFamily: Fonts.regular, flex: 1, fontSize: 13, color: Colors.text, paddingRight: 8 },
  checkDot: { width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  checkDotOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  emptyDish: { fontFamily: Fonts.regular, padding: 14, textAlign: 'center', fontSize: 12.5, color: Colors.textTertiary },
});

export default PackagesScreen;
