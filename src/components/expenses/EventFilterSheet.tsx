import React, { useEffect, useMemo, useState } from 'react';
import { Text, StyleSheet } from 'react-native';
import { Globe, Layers } from 'lucide-react-native';
import { Colors, Typography } from '../../theme/colors';
import { SearchBar } from '../ui';
import { OptionRow, Sheet } from './FormControls';
import { getOrderLabel, getOrderSubtitle, orderMatchesQuery, sortOrdersByProximity } from './expenseMeta';

type Props = {
  visible: boolean;
  orders: any[];
  selectedOrderId: string; // 'all' = no event filter
  onSelect: (orderId: string) => void;
  onClose: () => void;
};

const EventFilterSheet = ({ visible, orders, selectedOrderId, onSelect, onClose }: Props) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (visible) setQuery('');
  }, [visible]);

  const matches = useMemo(
    () => sortOrdersByProximity(orders).filter((o) => orderMatchesQuery(o, query)),
    [orders, query]
  );

  return (
    <Sheet visible={visible} onClose={onClose} title="Filter by event" subtitle="Show expenses logged against one order">
      <SearchBar
        value={query}
        onChangeText={setQuery}
        placeholder="Search event, client or venue"
        style={styles.search}
      />
      <OptionRow
        icon={Globe}
        title="All expenses"
        subtitle="Every event and general expense"
        selected={selectedOrderId === 'all'}
        onPress={() => onSelect('all')}
      />
      {matches.map((o) => (
        <OptionRow
          key={o.id}
          icon={Layers}
          title={getOrderLabel(o)}
          subtitle={getOrderSubtitle(o)}
          selected={selectedOrderId === o.id}
          onPress={() => onSelect(o.id)}
        />
      ))}
      {matches.length === 0 && (
        <Text style={styles.hint}>{query.trim() ? `No events match “${query.trim()}”.` : 'No events yet.'}</Text>
      )}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  search: { marginBottom: 12, shadowOpacity: 0, elevation: 0 },
  hint: { ...Typography.caption, color: Colors.textSecondary, textAlign: 'center', paddingVertical: 16 },
});

export default EventFilterSheet;
