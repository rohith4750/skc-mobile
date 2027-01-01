import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { Check, Plus, Share2, Trash2, X } from 'lucide-react-native';
import { Colors } from '../../theme/colors';
import { PAPERS, PaperSize, buildStallBoardsHtml, getStallItemNames } from '../../utils/stall-boards-html';
import { getStallBoardLogoDataUri } from '../../utils/stallBoardLogo';
import { shareStallBoardsPdf } from '../../utils/pdfSharing';

type Row = { id: number; name: string; selected: boolean };

/**
 * Menu boards: check / correct the dish names, choose which boards to print,
 * pick A4 or Legal paper, preview the exact result and share it as a PDF.
 */
export const StallBoardsPreview = ({ visible, order, onClose }: { visible: boolean; order: any; onClose: () => void }) => {
  const insets = useSafeAreaInsets();
  const nextId = useRef(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [paper, setPaper] = useState<PaperSize>('a4');
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');
  const [logo, setLogo] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  // Fresh list only when opening (not on background order refetches while editing).
  const wasVisibleRef = useRef(false);
  useEffect(() => {
    if (visible && !wasVisibleRef.current) {
      setRows(getStallItemNames(order).map((name) => ({ id: nextId.current++, name, selected: true })));
      setTab('edit');
      getStallBoardLogoDataUri().then(setLogo);
    }
    wasVisibleRef.current = visible;
  }, [visible, order]);

  const englishOnly = (raw: string) =>
    raw
      .replace(/[^\u0020-\u007E\u00A0-\u024F]/g, '')
      .replace(/\(\s*\)/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const chosen = useMemo(() => rows.filter((r) => r.selected && englishOnly(r.name)).map((r) => englishOnly(r.name)), [rows]);
  const allSelected = rows.length > 0 && rows.every((r) => r.selected);
  const P = PAPERS[paper];
  const pages = Math.ceil(chosen.length / P.perPage);

  const html = useMemo(
    () => (tab === 'preview' ? buildStallBoardsHtml(chosen, { logoDataUri: logo, preview: true, paper }) : null),
    [tab, chosen, logo, paper]
  );

  const update = (id: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const share = async () => {
    setSharing(true);
    try {
      await shareStallBoardsPdf(chosen, paper);
    } finally {
      setSharing(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close" style={styles.iconBtn}>
            <X size={22} color={Colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Menu boards</Text>
            <Text style={styles.sub}>
              {chosen.length} selected · {pages} page{pages === 1 ? '' : 's'} on {P.label}
            </Text>
          </View>
          <Pressable
            onPress={share}
            disabled={sharing || chosen.length === 0}
            style={[styles.shareBtn, (sharing || chosen.length === 0) && { opacity: 0.5 }]}
            accessibilityLabel="Share PDF"
          >
            {sharing ? <ActivityIndicator size="small" color="#fff" /> : <Share2 size={16} color="#fff" />}
            <Text style={styles.shareText}>Share PDF</Text>
          </Pressable>
        </View>

        {/* Paper size */}
        <View style={styles.paperRow}>
          <Text style={styles.label}>Paper</Text>
          {(Object.keys(PAPERS) as PaperSize[]).map((k) => (
            <Pressable key={k} onPress={() => setPaper(k)} style={[styles.chip, paper === k && styles.chipOn]} accessibilityLabel={`${PAPERS[k].label} paper`}>
              <Text style={[styles.chipText, paper === k && styles.chipTextOn]}>
                {PAPERS[k].label} · {PAPERS[k].perPage}/page
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Tabs */}
        <View style={styles.tabs}>
          {(['edit', 'preview'] as const).map((t) => (
            <Pressable key={t} onPress={() => setTab(t)} style={[styles.tab, tab === t && styles.tabOn]}>
              <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>{t === 'edit' ? 'Edit & select' : 'Preview'}</Text>
            </Pressable>
          ))}
        </View>

        {tab === 'edit' ? (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}>
            <View style={styles.toolRow}>
              <Pressable onPress={() => setRows((rs) => rs.map((r) => ({ ...r, selected: !allSelected })))} hitSlop={8}>
                <Text style={styles.link}>{allSelected ? 'Clear all' : 'Select all'}</Text>
              </Pressable>
              <Text style={styles.hint}>Tap a name to correct the spelling</Text>
            </View>

            {rows.map((r) => (
              <View key={r.id} style={[styles.row, !r.selected && { opacity: 0.55 }]}>
                <Pressable
                  onPress={() => update(r.id, { selected: !r.selected })}
                  style={[styles.check, r.selected && styles.checkOn]}
                  hitSlop={8}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: r.selected }}
                >
                  {r.selected && <Check size={14} color="#fff" strokeWidth={3} />}
                </Pressable>
                <TextInput
                  value={r.name}
                  onChangeText={(t) => update(r.id, { name: t })}
                  style={styles.input}
                  autoCapitalize="words"
                  autoCorrect
                  spellCheck
                  placeholder="Dish name"
                  placeholderTextColor={Colors.textTertiary}
                />
                <Pressable onPress={() => setRows((rs) => rs.filter((x) => x.id !== r.id))} hitSlop={8} accessibilityLabel="Remove board">
                  <Trash2 size={18} color={Colors.error} />
                </Pressable>
              </View>
            ))}

            <Pressable
              onPress={() => setRows((rs) => [...rs, { id: nextId.current++, name: '', selected: true }])}
              style={styles.addBtn}
              accessibilityLabel="Add a board"
            >
              <Plus size={16} color={Colors.primary} strokeWidth={2.6} />
              <Text style={styles.addText}>Add a board</Text>
            </Pressable>
          </ScrollView>
        ) : chosen.length === 0 ? (
          <View style={styles.center}>
            <Text style={styles.hint}>Select at least one board to preview.</Text>
          </View>
        ) : html ? (
          <WebView
            originWhitelist={['*']}
            javaScriptEnabled={false}
            scalesPageToFit
            source={{ html }}
            style={{ flex: 1, backgroundColor: '#e9e4da' }}
          />
        ) : (
          <View style={styles.center}>
            <ActivityIndicator color={Colors.primary} />
          </View>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: Colors.text },
  sub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Colors.primary, paddingHorizontal: 14, height: 38, borderRadius: 19 },
  shareText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  paperRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  label: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary, marginRight: 2 },
  chip: { paddingHorizontal: 14, height: 34, borderRadius: 17, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 13, fontWeight: '600', color: Colors.text },
  chipTextOn: { color: '#fff' },
  tabs: { flexDirection: 'row', marginHorizontal: 16, borderBottomWidth: 1, borderBottomColor: Colors.border },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: Colors.primary },
  tabText: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },
  tabTextOn: { color: Colors.primary },
  toolRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  link: { color: Colors.primary, fontWeight: '700', fontSize: 14 },
  hint: { fontSize: 12, color: Colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  check: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  input: { flex: 1, height: 44, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, paddingHorizontal: 12, fontSize: 15, color: Colors.text, backgroundColor: '#fff' },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 44, borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: Colors.primary, marginTop: 6 },
  addText: { color: Colors.primary, fontWeight: '700', fontSize: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
