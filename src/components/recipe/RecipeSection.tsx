import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { PackagePlus, Plus, Salad, Sparkles, X } from 'lucide-react-native';
import { Colors, Fonts, Radii, TabularNums } from '../../theme/colors';
import { Button, SearchBar, formatINR } from '../ui';
import { useToast } from '../Toast';
import { FormSection } from '../menu/FormField';
import BottomSheet from '../inventory/BottomSheet';
import { toNum } from '../inventory/inventoryUtils';
import { useCreateStockItemMutation, useGetMaterialsQuery } from '../../services/adminApi';
import { RecipeSuggestion, useSuggestRecipeMutation } from '../../services/recipeApi';
import { useAuth } from '../../services/AuthContext';
import { hasPermission, Permissions } from '../../utils/rbac';
import type { RecipeEditor } from './useRecipeEditor';

type Props = {
  editor: RecipeEditor;
  /** What the AI needs to know about the dish */
  dish: { name: string; nameTelugu: string; description: string };
};

type Missing = RecipeSuggestion['missing'][number];

/** Raw materials for 100 plates of the dish: typed in, or drafted by AI and then corrected. */
const RecipeSection = ({ editor, dish }: Props) => {
  const { showToast } = useToast();
  const { user } = useAuth();
  const canAddMaterial = hasPermission(user?.role, Permissions.MANAGE_INVENTORY);

  const { data: materials = [] } = useGetMaterialsQuery();
  const [suggestRecipe, { isLoading: suggesting }] = useSuggestRecipeMutation();
  const [createStockItem, { isLoading: adding }] = useCreateStockItemMutation();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [isDraft, setIsDraft] = useState(false);
  const [missing, setMissing] = useState<Missing[]>([]);

  const { lines, change } = editor;
  const priceById = useMemo(() => new Map(materials.map((m: any) => [m.id, toNum(m.price)])), [materials]);

  const choices = useMemo(() => {
    const used = new Set(lines.map((l) => l.stockId));
    const q = search.trim().toLowerCase();
    return materials
      .filter((m: any) => m.isActive !== false && !used.has(m.id) && (!q || String(m.name || '').toLowerCase().includes(q)))
      .sort((a: any, b: any) => String(a.name).localeCompare(String(b.name)));
  }, [materials, lines, search]);

  const { cost, unpriced } = useMemo(() => {
    let sum = 0;
    let none = 0;
    lines.forEach((l) => {
      const price = priceById.get(l.stockId);
      if (!price) none += 1;
      else sum += (Number(l.qty) || 0) * price;
    });
    return { cost: sum, unpriced: none };
  }, [lines, priceById]);

  const runSuggest = async () => {
    try {
      const draft = await suggestRecipe({
        name: dish.name.trim(),
        nameTelugu: dish.nameTelugu.trim() || undefined,
        description: dish.description.trim() || undefined,
      }).unwrap();
      if (draft.ingredients.length === 0 && draft.missing.length === 0) {
        showToast('No suggestion for this dish. Add the ingredients yourself.', 'info');
        return;
      }
      change(() => draft.ingredients.map((i) => ({ stockId: i.stockId, name: i.name, unit: i.unit, qty: String(i.quantityPer100) })));
      setMissing(draft.missing);
      setIsDraft(true);
    } catch (error: any) {
      showToast(error?.data?.error || "Couldn't get a suggestion. Please try again.", 'error');
    }
  };

  const onSuggest = () => {
    if (!dish.name.trim()) {
      showToast('Enter the dish name first', 'error');
      return;
    }
    if (lines.length === 0) {
      runSuggest();
      return;
    }
    Alert.alert('Replace this recipe?', 'The AI suggestion will replace the ingredients listed now. Nothing is saved until you save the dish.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Replace', style: 'destructive', onPress: runSuggest },
    ]);
  };

  /** Adds suggested materials to the inventory (with no stock) and to the recipe. */
  const addMissing = async (items: Missing[]) => {
    for (const item of items) {
      try {
        const created = await createStockItem({ name: item.name, category: item.category, unit: item.unit, currentStock: 0 }).unwrap();
        change((prev) => [...prev, { stockId: created.id, name: item.name, unit: item.unit, qty: String(item.quantityPer100) }]);
        setMissing((prev) => prev.filter((m) => m !== item));
      } catch (error: any) {
        showToast(error?.data?.error || `Couldn't add ${item.name}`, 'error');
        return;
      }
    }
    showToast(items.length === 1 ? `${items[0].name} added to inventory` : `${items.length} materials added to inventory`, 'success');
  };

  const setQty = (stockId: string, qty: string) =>
    change((prev) => prev.map((l) => (l.stockId === stockId ? { ...l, qty: qty.replace(/[^0-9.]/g, '') } : l)));

  return (
    <FormSection title="Recipe" subtitle="Raw materials for 100 plates" icon={Salad}>
      {editor.isLoading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginVertical: 12 }} />
      ) : editor.isError ? (
        <View>
          <Text style={styles.note}>Couldn't load the recipe. You can still save the other dish details.</Text>
          <Button title="Try again" variant="secondary" onPress={() => editor.refetch()} style={{ marginTop: 12 }} />
        </View>
      ) : (
        <>
          {isDraft && (
            <View style={styles.draft}>
              <Sparkles size={15} color={Colors.warning} strokeWidth={2.2} />
              <Text style={styles.draftText}>AI suggestion. Check every quantity with your chef before you save.</Text>
            </View>
          )}

          {lines.length === 0 && missing.length === 0 && (
            <Text style={styles.note}>Add the ingredients to see this dish's cost and get shopping lists for its orders.</Text>
          )}

          {lines.map((l) => {
            const price = priceById.get(l.stockId);
            const bad = editor.invalidLine?.stockId === l.stockId;
            return (
              <View key={l.stockId} style={styles.line}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.name} numberOfLines={2}>{l.name}</Text>
                  <Text style={[styles.sub, !price && { color: Colors.warning }]}>
                    {price ? `${formatINR((Number(l.qty) || 0) * price)} · ₹${price}/${l.unit}` : 'No price yet'}
                  </Text>
                </View>
                <TextInput
                  style={[styles.qty, bad && styles.qtyBad]}
                  value={l.qty}
                  onChangeText={(t) => setQty(l.stockId, t)}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={Colors.textTertiary}
                  selectTextOnFocus
                  maxLength={9}
                  accessibilityLabel={`${l.name} quantity for 100 plates, in ${l.unit}`}
                />
                <Text style={styles.unit} numberOfLines={1}>{l.unit}</Text>
                <Pressable
                  onPress={() => change((prev) => prev.filter((x) => x.stockId !== l.stockId))}
                  hitSlop={8}
                  style={styles.remove}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${l.name}`}
                >
                  <X size={16} color={Colors.textSecondary} strokeWidth={2.4} />
                </Pressable>
              </View>
            );
          })}

          {missing.length > 0 && (
            <View style={styles.missing}>
              <Text style={styles.missingTitle}>Not in your inventory yet</Text>
              <Text style={styles.missingHint}>
                {canAddMaterial ? 'Add them so they count in the cost and shopping list.' : 'Ask a super admin to add these, then pick them here.'}
              </Text>
              {missing.map((m) => (
                <View key={m.name} style={styles.missingRow}>
                  <Text style={styles.missingName} numberOfLines={2}>{`${m.name} · ${m.quantityPer100} ${m.unit}`}</Text>
                  {canAddMaterial && (
                    <Pressable
                      onPress={() => addMissing([m])}
                      disabled={adding}
                      hitSlop={6}
                      style={[styles.addOne, adding && { opacity: 0.5 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${m.name} to inventory`}
                    >
                      <Text style={styles.addOneText}>Add</Text>
                    </Pressable>
                  )}
                </View>
              ))}
              {canAddMaterial && missing.length > 1 && (
                <Button
                  title={`Add all ${missing.length}`}
                  icon={PackagePlus}
                  variant="secondary"
                  loading={adding}
                  onPress={() => addMissing(missing)}
                  style={{ marginTop: 10 }}
                />
              )}
            </View>
          )}

          {lines.length > 0 && (
            <View style={styles.total}>
              <View style={{ flex: 1 }}>
                <Text style={styles.totalLabel}>Material cost</Text>
                {unpriced > 0 && <Text style={styles.totalWarn}>{`${unpriced} without a price not counted`}</Text>}
              </View>
              <Text style={styles.totalValue}>
                {formatINR(cost)}
                <Text style={styles.totalUnit}> / 100 plates</Text>
              </Text>
            </View>
          )}

          <View style={styles.actions}>
            <Button title="Add item" icon={Plus} variant="secondary" onPress={() => { setSearch(''); setPickerOpen(true); }} style={{ flex: 1 }} />
            <Button title="Suggest with AI" icon={Sparkles} variant="ghost" onPress={onSuggest} loading={suggesting} disabled={adding} style={{ flex: 1.3 }} />
          </View>
        </>
      )}

      <BottomSheet visible={pickerOpen} onClose={() => setPickerOpen(false)} title="Add ingredient" subtitle="Pick from your inventory">
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search materials" style={{ marginBottom: 8 }} />
        {choices.length === 0 ? (
          <Text style={[styles.note, { paddingVertical: 16 }]}>
            {search.trim() ? 'No material matches. Add it in Inventory first.' : 'No more materials. Add new ones in Inventory.'}
          </Text>
        ) : (
          choices.map((m: any) => (
            <Pressable
              key={m.id}
              onPress={() => {
                change((prev) => [...prev, { stockId: m.id, name: m.name, unit: m.unit, qty: '' }]);
                setPickerOpen(false);
              }}
              style={({ pressed }) => [styles.choice, pressed && { backgroundColor: Colors.surfaceSubtle }]}
              accessibilityRole="button"
            >
              <Text style={styles.choiceName}>{m.name}</Text>
              <Text style={styles.sub}>{m.unit}</Text>
            </Pressable>
          ))
        )}
      </BottomSheet>
    </FormSection>
  );
};

export default RecipeSection;

const styles = StyleSheet.create({
  note: { fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },
  draft: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 12, borderRadius: Radii.md, backgroundColor: Colors.warningLight, marginBottom: 8 },
  draftText: { flex: 1, fontFamily: Fonts.semiBold, fontSize: 12.5, lineHeight: 17, color: Colors.warning },

  line: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.border },
  name: { fontFamily: Fonts.semiBold, fontSize: 14, color: Colors.text },
  sub: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.textSecondary, marginTop: 2, ...TabularNums },
  qty: {
    width: 76,
    height: 44,
    borderRadius: Radii.md,
    borderWidth: 1.5,
    borderColor: Colors.surfaceSubtle,
    backgroundColor: Colors.surfaceSubtle,
    textAlign: 'center',
    fontFamily: Fonts.bold,
    fontSize: 15,
    color: Colors.text,
    paddingVertical: 0,
  },
  qtyBad: { borderColor: Colors.error, backgroundColor: Colors.errorLight },
  unit: { width: 46, fontFamily: Fonts.medium, fontSize: 12.5, color: Colors.textSecondary },
  remove: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center' },

  missing: { marginTop: 14, padding: 12, borderRadius: Radii.md, backgroundColor: Colors.surfaceSubtle },
  missingTitle: { fontFamily: Fonts.bold, fontSize: 13.5, color: Colors.text },
  missingHint: { fontSize: 12, color: Colors.textSecondary, marginTop: 2, marginBottom: 4, lineHeight: 16 },
  missingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  missingName: { flex: 1, fontFamily: Fonts.medium, fontSize: 13.5, color: Colors.text },
  addOne: { minHeight: 34, paddingHorizontal: 14, borderRadius: Radii.pill, backgroundColor: Colors.primaryLight, justifyContent: 'center' },
  addOneText: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.primary },

  total: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  totalLabel: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.textSecondary },
  totalWarn: { fontSize: 12, color: Colors.warning, marginTop: 2 },
  totalValue: { fontFamily: Fonts.bold, fontSize: 18, color: Colors.text, ...TabularNums },
  totalUnit: { fontFamily: Fonts.medium, fontSize: 12, color: Colors.textSecondary },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },

  choice: { minHeight: 52, paddingHorizontal: 8, paddingVertical: 8, borderRadius: Radii.md, flexDirection: 'row', alignItems: 'center', gap: 10 },
  choiceName: { flex: 1, fontFamily: Fonts.semiBold, fontSize: 14.5, color: Colors.text },
});
