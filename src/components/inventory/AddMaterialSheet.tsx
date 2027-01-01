import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Check, Package, Scale } from 'lucide-react-native';
import { Button, Chip } from '../ui';
import { useToast } from '../Toast';
import { useCreateStockItemMutation } from '../../services/adminApi';
import { Field, fieldStyles } from '../menu/FormField';
import BottomSheet from './BottomSheet';
import { STOCK_CATEGORIES, UNIT_PRESETS } from './inventoryUtils';

type Props = { visible: boolean; onClose: () => void };

const EMPTY = { name: '', category: 'store', unit: 'kg', currentStock: '', minStock: '', price: '' };
type Errors = Partial<Record<'name' | 'unit' | 'currentStock' | 'minStock' | 'price', string>>;

const numOrEmpty = (t: string) => t.replace(/[^0-9.]/g, '');

const AddMaterialSheet = ({ visible, onClose }: Props) => {
  const { showToast } = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [createStockItem, { isLoading }] = useCreateStockItemMutation();

  useEffect(() => {
    if (visible) {
      setForm(EMPTY);
      setErrors({});
    }
  }, [visible]);

  const set = (key: keyof typeof EMPTY, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    if ((errors as any)[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const handleSave = async () => {
    // Mirrors POST /api/stock validation: name, category and unit required; numbers non-negative.
    const next: Errors = {};
    if (!form.name.trim()) next.name = 'Material name is required';
    if (!form.unit.trim()) next.unit = 'Unit is required';
    const opening = form.currentStock.trim() ? Number(form.currentStock) : 0;
    if (!isFinite(opening) || opening < 0) next.currentStock = 'Enter a valid quantity';
    const min = form.minStock.trim() ? Number(form.minStock) : null;
    if (min !== null && (!isFinite(min) || min < 0)) next.minStock = 'Enter a valid quantity';
    const price = form.price.trim() ? Number(form.price) : null;
    if (price !== null && (!isFinite(price) || price <= 0)) next.price = 'Enter a valid price';
    setErrors(next);
    if (Object.keys(next).length) return;

    try {
      await createStockItem({
        name: form.name.trim(),
        category: form.category,
        unit: form.unit.trim(),
        currentStock: opening,
        ...(min !== null ? { minStock: min } : {}),
        ...(price !== null ? { price } : {}),
      }).unwrap();
      showToast(`${form.name.trim()} added to inventory`, 'success');
      onClose();
    } catch (error: any) {
      showToast(error?.data?.error || "Couldn't add this material", 'error');
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Add raw material"
      subtitle="Track a new store, vegetable, gas or disposable item"
      footer={<Button title="Save material" icon={Check} onPress={handleSave} loading={isLoading} />}
    >
      <Field
        label="Material name"
        required
        icon={Package}
        value={form.name}
        onChangeText={(t) => set('name', t)}
        placeholder="e.g. Basmati rice"
        error={errors.name}
        autoCapitalize="words"
      />

      <Text style={fieldStyles.label}>Category</Text>
      <View style={[fieldStyles.chipWrap, { marginBottom: 16 }]}>
        {STOCK_CATEGORIES.map((c) => (
          <Chip key={c.value} icon={c.icon} label={c.label} active={form.category === c.value} onPress={() => set('category', c.value)} />
        ))}
      </View>

      <Field
        label="Unit"
        required
        icon={Scale}
        value={form.unit}
        onChangeText={(t) => set('unit', t)}
        placeholder="kg, litres, pieces…"
        error={errors.unit}
        autoCapitalize="none"
        style={{ marginBottom: 10 }}
      />
      <View style={[fieldStyles.chipWrap, { marginBottom: 16 }]}>
        {UNIT_PRESETS.map((u) => (
          <Chip key={u} label={u} active={form.unit.trim().toLowerCase() === u} onPress={() => set('unit', u)} />
        ))}
      </View>

      <View style={styles.row2}>
        <Field
          style={{ flex: 1 }}
          label="Opening stock"
          value={form.currentStock}
          onChangeText={(t) => set('currentStock', numOrEmpty(t))}
          placeholder="0"
          keyboardType="decimal-pad"
          error={errors.currentStock}
        />
        <Field
          style={{ flex: 1 }}
          label="Low-stock alert at"
          value={form.minStock}
          onChangeText={(t) => set('minStock', numOrEmpty(t))}
          placeholder="Optional"
          keyboardType="decimal-pad"
          error={errors.minStock}
        />
      </View>
      <Field
        label={`Price per ${form.unit.trim() || 'unit'}`}
        prefix="₹"
        value={form.price}
        onChangeText={(t) => set('price', numOrEmpty(t))}
        placeholder="Optional"
        hint="Used for dish costs and shopping lists"
        keyboardType="decimal-pad"
        error={errors.price}
      />
    </BottomSheet>
  );
};

export default AddMaterialSheet;

const styles = StyleSheet.create({
  row2: { flexDirection: 'row', gap: 12 },
});
