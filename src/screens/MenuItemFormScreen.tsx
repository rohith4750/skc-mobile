import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, View, Text, ScrollView, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Eye, Languages, Layers, NotebookText, Tag, Trash2, UtensilsCrossed, IndianRupee, Scale } from 'lucide-react-native';
import { Colors, Radii, Shadows, Spacing } from '../theme/colors';
import { useToast } from '../components/Toast';
import {
  useCreateMenuItemMutation,
  useUpdateMenuItemMutation,
  useDeleteMenuItemMutation,
  useGetMenuQuery,
} from '../services/menuApi';
import { Button, Chip, PressableScale, ScreenHeader } from '../components/ui';
import { Field, FormSection, ToggleRow, fieldStyles } from '../components/menu/FormField';
import RecipeSection from '../components/recipe/RecipeSection';
import { useRecipeEditor } from '../components/recipe/useRecipeEditor';
import { DEFAULT_MENU_TYPES, collectTypes, formatPrice, typeKey, typeLabel } from '../components/menu/menuUtils';

const UNIT_PRESETS = ['PLATE', 'KG', 'PIECE', 'LITRE', 'BOX'];

type FormState = {
  name: string;
  nameTelugu: string;
  types: string[];
  price: string;
  description: string;
  descriptionTelugu: string;
  unit: string;
  isCommon: boolean;
  isActive: boolean;
};

type Errors = Partial<Record<'name' | 'types' | 'price', string>>;

const MenuItemFormScreen = ({ route, navigation }: any) => {
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const editItem = route.params?.item;
  const isEditing = !!editItem;

  const initialTypes: string[] = Array.isArray(editItem?.type)
    ? editItem.type.filter(Boolean)
    : editItem?.type
    ? [editItem.type]
    : ['LUNCH'];

  const [formData, setFormData] = useState<FormState>({
    name: editItem?.name || '',
    nameTelugu: editItem?.nameTelugu || '',
    types: initialTypes,
    price: editItem?.price !== undefined && editItem?.price !== null && editItem?.price !== '' ? String(editItem.price) : '',
    description: editItem?.description || '',
    descriptionTelugu: editItem?.descriptionTelugu || '',
    unit: editItem?.unit || 'PLATE',
    isCommon: editItem?.isCommon ?? false,
    isActive: editItem?.isActive ?? true,
  });
  const [errors, setErrors] = useState<Errors>({});

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (errors[key as keyof Errors]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  // Category options = types already used on the menu + the legacy defaults + this item's own types.
  const { data: menu = [] } = useGetMenuQuery();
  const typeOptions = useMemo(
    () => collectTypes(menu, [...DEFAULT_MENU_TYPES, ...initialTypes]),
    // initialTypes is derived from route params and stable for this screen instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [menu]
  );

  const [createMenuItem, { isLoading: isCreating }] = useCreateMenuItemMutation();
  const [updateMenuItem, { isLoading: isUpdating }] = useUpdateMenuItemMutation();
  const [deleteMenuItem, { isLoading: isDeleting }] = useDeleteMenuItemMutation();

  const recipe = useRecipeEditor(editItem?.id);
  // Set once a new dish is created, so retrying a failed recipe save doesn't create the dish twice
  const savedId = useRef<string | undefined>(editItem?.id);

  const loading = isCreating || isUpdating || isDeleting || recipe.isSaving;

  const toggleType = (value: string) => {
    const key = typeKey(value);
    const has = formData.types.some((t) => typeKey(t) === key);
    set('types', has ? formData.types.filter((t) => typeKey(t) !== key) : [...formData.types, value]);
  };

  const validate = (data: FormState): Errors => {
    const next: Errors = {};
    if (!data.name.trim()) next.name = 'Dish name is required';
    if (data.types.length === 0) next.types = 'Pick at least one category';
    if (data.price.trim()) {
      const p = Number(data.price.trim());
      if (!isFinite(p) || p < 0) next.price = 'Enter a valid price';
    }
    return next;
  };

  const handleSave = async (overrides: Partial<FormState> = {}) => {
    const data = { ...formData, ...overrides };
    const nextErrors = validate(data);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      showToast(Object.values(nextErrors)[0] as string, 'error');
      return;
    }
    if (recipe.invalidLine) {
      showToast(`Enter the quantity of ${recipe.invalidLine.name} in the recipe`, 'error');
      return;
    }

    try {
      const trimmedPrice = data.price.trim();
      const parsedPrice = trimmedPrice === '' ? null : Number(trimmedPrice);
      const payload = {
        name: data.name.trim(),
        nameTelugu: data.nameTelugu.trim(),
        type: data.types,
        price: parsedPrice !== null && Number.isFinite(parsedPrice) ? parsedPrice : undefined,
        unit: data.unit.trim(),
        description: data.description,
        descriptionTelugu: data.descriptionTelugu,
        isCommon: data.isCommon,
        isActive: data.isActive,
      };

      if (savedId.current) {
        await updateMenuItem({ id: savedId.current, ...payload }).unwrap();
      } else {
        const created = await createMenuItem(payload).unwrap();
        savedId.current = created.id;
      }
      try {
        await recipe.save(savedId.current!);
      } catch (error: any) {
        showToast(`Dish saved, but not its recipe. ${error?.data?.error || 'Please save again.'}`, 'error');
        return;
      }

      if (isEditing) {
        showToast(overrides.isActive === false ? 'Dish deactivated' : 'Item updated successfully', 'success');
      } else {
        showToast('Item added to menu', 'success');
      }
      navigation.goBack();
    } catch (error: any) {
      console.error('Error saving menu item:', error);
      const msg = error?.data?.error || "We couldn't save this item.";
      showToast(msg, 'error');
    }
  };

  const handleDelete = async () => {
    if (!isEditing) return;

    Alert.alert('Confirm Delete', 'Are you sure you want to remove this dish?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteMenuItem(editItem.id).unwrap();
            showToast('Item deleted successfully', 'success');
            navigation.goBack();
          } catch (error: any) {
            const backendError = error?.data?.error;
            const details = error?.data?.details;

            if (backendError === 'Cannot delete item') {
              Alert.alert('Cannot Delete', details || 'This item is in use. Deactivate it instead?', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Deactivate',
                  onPress: async () => {
                    try {
                      await updateMenuItem({
                        id: editItem.id,
                        name: editItem.name,
                        nameTelugu: editItem.nameTelugu,
                        type: initialTypes,
                        description: editItem.description,
                        descriptionTelugu: editItem.descriptionTelugu,
                        price: editItem.price !== undefined && editItem.price !== null && editItem.price !== '' ? Number(editItem.price) : undefined,
                        unit: editItem.unit,
                        isCommon: editItem.isCommon,
                        isActive: false,
                      }).unwrap();
                      showToast('Dish deactivated', 'success');
                      navigation.goBack();
                    } catch (err: any) {
                      showToast(err?.data?.error || "Couldn't deactivate this dish", 'error');
                    }
                  },
                },
              ]);
            } else {
              Alert.alert('Delete Failed', backendError || 'An error occurred while deleting.');
            }
          }
        },
      },
    ]);
  };

  const handleBack = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Home'));

  const pricePreview = formatPrice(formData.price.trim() ? formData.price : null);

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={isEditing ? 'Edit dish' : 'Add dish'}
        subtitle={isEditing ? editItem?.name || 'Update dish details' : 'Add to the catering menu'}
        onBack={handleBack}
        right={
          isEditing ? (
            <PressableScale
              style={styles.deleteBtn}
              onPress={handleDelete}
              disabled={loading}
              accessibilityLabel="Delete dish"
              hitSlop={4}
            >
              <Trash2 size={19} color={Colors.error} strokeWidth={2.1} />
            </PressableScale>
          ) : undefined
        }
      />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <FormSection title="Dish details" subtitle="Shown on menus and quotations" icon={UtensilsCrossed}>
            <Field
              label="Dish name"
              required
              icon={Layers}
              value={formData.name}
              onChangeText={(t) => set('name', t)}
              placeholder="e.g. Veg Biryani"
              error={errors.name}
              autoCapitalize="words"
              returnKeyType="next"
            />
            <Field
              label="Telugu name"
              icon={Languages}
              value={formData.nameTelugu}
              onChangeText={(t) => set('nameTelugu', t)}
              placeholder="తెలుగు పేరు"
            />
            <Field
              label="Description"
              icon={NotebookText}
              value={formData.description}
              onChangeText={(t) => set('description', t)}
              placeholder="Brief item description…"
              multiline
              style={{ marginBottom: 0 }}
            />
          </FormSection>

          <FormSection title="Category" subtitle="Pick one or more meal types" icon={Tag}>
            <View style={fieldStyles.chipWrap}>
              {typeOptions.map((opt) => (
                <Chip
                  key={opt.key}
                  label={typeLabel(opt.value)}
                  active={formData.types.some((t) => typeKey(t) === opt.key)}
                  onPress={() => toggleType(opt.value)}
                />
              ))}
            </View>
            {!!errors.types && <Text style={styles.errorText}>{errors.types}</Text>}
          </FormSection>

          <FormSection title="Pricing" subtitle="Base price per unit" icon={IndianRupee}>
            <View style={styles.row2}>
              <Field
                style={{ flex: 1.2 }}
                label="Base price"
                prefix="₹"
                value={formData.price}
                onChangeText={(t) => set('price', t.replace(/[^0-9.]/g, ''))}
                placeholder="0"
                keyboardType="decimal-pad"
                error={errors.price}
              />
              <Field
                style={{ flex: 1 }}
                label="Unit"
                icon={Scale}
                value={formData.unit}
                onChangeText={(t) => set('unit', t)}
                placeholder="PLATE"
                autoCapitalize="characters"
              />
            </View>
            <View style={fieldStyles.chipWrap}>
              {UNIT_PRESETS.map((u) => (
                <Chip
                  key={u}
                  label={u.charAt(0) + u.slice(1).toLowerCase()}
                  active={formData.unit.trim().toUpperCase() === u}
                  onPress={() => set('unit', u)}
                />
              ))}
            </View>
          </FormSection>

          <RecipeSection
            editor={recipe}
            dish={{ name: formData.name, nameTelugu: formData.nameTelugu, description: formData.description }}
          />

          <FormSection title="Visibility" icon={Eye} style={{ marginBottom: 0 }}>
            <ToggleRow
              label="Active on menu"
              description="Hidden dishes can't be added to new orders"
              value={formData.isActive}
              onValueChange={(v) => set('isActive', v)}
              tint={Colors.success}
            />
            <ToggleRow
              label="Common item"
              description="Shows in the quick-pick list when building orders"
              value={formData.isCommon}
              onValueChange={(v) => set('isCommon', v)}
              last
            />
          </FormSection>
        </ScrollView>

        {/* Sticky save bar */}
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.barLabel} numberOfLines={1}>
              {formData.name.trim() || 'New dish'}
            </Text>
            <Text style={styles.barValue} numberOfLines={1}>
              {pricePreview || '₹0'}
              {!!formData.unit.trim() && <Text style={styles.barUnit}> / {formData.unit.trim().toLowerCase()}</Text>}
            </Text>
          </View>
          <Button
            title={isEditing ? 'Save changes' : 'Save dish'}
            icon={Check}
            onPress={() => handleSave()}
            loading={isCreating || isUpdating || recipe.isSaving}
            disabled={loading}
            style={{ minWidth: 150 }}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scrollContent: { padding: Spacing.screen, paddingBottom: 32 },
  deleteBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.errorLight,
  },
  row2: { flexDirection: 'row', gap: 12 },
  errorText: { fontSize: 12, fontWeight: '600', color: Colors.error, marginTop: 10 },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: Spacing.screen,
    paddingTop: 12,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    ...Shadows.large,
  },
  barLabel: { fontSize: 12, fontWeight: '600', color: Colors.textSecondary },
  barValue: { fontSize: 21, fontWeight: '800', color: Colors.text, letterSpacing: -0.5 },
  barUnit: { fontSize: 13, fontWeight: '600', color: Colors.textTertiary, letterSpacing: 0 },
});

export default MenuItemFormScreen;
