import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react-native';
import { Button } from '../ui';
import { useToast } from '../Toast';
import { Field } from '../menu/FormField';
import { useUpdateStockPriceMutation } from '../../services/adminApi';
import BottomSheet from './BottomSheet';

type Props = {
  visible: boolean;
  onClose: () => void;
  material: { id: string; name: string; unit: string; price: number | null } | null;
};

/** Sets the price of one raw material, used for recipe costs and shopping lists. */
const PriceSheet = ({ visible, onClose, material }: Props) => {
  const { showToast } = useToast();
  const [text, setText] = useState('');
  const [updatePrice, { isLoading }] = useUpdateStockPriceMutation();

  useEffect(() => {
    if (visible) setText(material?.price ? String(material.price) : '');
  }, [visible, material?.id, material?.price]);

  const price = Number(text);
  const valid = text.trim() !== '' && Number.isFinite(price) && price > 0;

  const save = async () => {
    if (!material || !valid) return;
    try {
      await updatePrice({ id: material.id, price }).unwrap();
      showToast(`${material.name}: ₹${price} per ${material.unit}`, 'success');
      onClose();
    } catch (error: any) {
      showToast(error?.data?.error || "Couldn't save the price", 'error');
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={material?.name || 'Price'}
      subtitle="Used for dish costs and shopping lists"
      footer={<Button title="Save price" icon={Check} onPress={save} loading={isLoading} disabled={!valid} />}
    >
      <Field
        label={`Price per ${material?.unit || 'unit'}`}
        prefix="₹"
        value={text}
        onChangeText={(t) => setText(t.replace(/[^0-9.]/g, ''))}
        placeholder="0"
        keyboardType="decimal-pad"
        maxLength={10}
      />
    </BottomSheet>
  );
};

export default PriceSheet;
