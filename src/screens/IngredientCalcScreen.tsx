import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Calculator, Share2 } from 'lucide-react-native';
import { printAndSharePdf } from '../utils/pdfSharing';
import { Colors, Fonts, Radii, Spacing, TabularNums } from '../theme/colors';
import { Chip, ScreenHeader, formatINR } from '../components/ui';
import { useToast } from '../components/Toast';

type PresetKey = 'breakfast' | 'lunch' | 'dinner';

type IngredientSpec = {
  name: string;
  unit: string;
  per100: number;
  rate: number; // default ₹ per unit
};

const PRESETS: Record<PresetKey, { label: string; items: IngredientSpec[] }> = {
  breakfast: {
    label: 'Breakfast / Tiffin',
    items: [
      { name: 'Idli Rava / Dosa Rice', unit: 'kg', per100: 12, rate: 58 },
      { name: 'Urad Dal', unit: 'kg', per100: 5, rate: 135 },
      { name: 'Toor Dal (Sambar)', unit: 'kg', per100: 3, rate: 155 },
      { name: 'Coconut / Chana Chutney Mix', unit: 'kg', per100: 4.5, rate: 140 },
      { name: 'Ghee', unit: 'kg', per100: 1.5, rate: 640 },
      { name: 'Cooking Oil', unit: 'L', per100: 2.5, rate: 145 },
      { name: 'Milk (Tea / Coffee)', unit: 'L', per100: 8, rate: 62 },
      { name: 'Sugar', unit: 'kg', per100: 2.5, rate: 46 },
      { name: 'Sambar Vegetables', unit: 'kg', per100: 8, rate: 55 },
      { name: 'Water Bottles (500ml)', unit: 'pcs', per100: 100, rate: 7 },
    ],
  },
  lunch: {
    label: 'Muhurtham Lunch',
    items: [
      { name: 'Sona Masoori / Basmati Rice', unit: 'kg', per100: 16, rate: 72 },
      { name: 'Toor / Moong Dal', unit: 'kg', per100: 5.5, rate: 155 },
      { name: 'Mixed Seasonal Vegetables', unit: 'kg', per100: 22, rate: 60 },
      { name: 'Ghee', unit: 'kg', per100: 3, rate: 640 },
      { name: 'Cooking Oil', unit: 'L', per100: 6, rate: 145 },
      { name: 'Curd / Buttermilk', unit: 'L', per100: 14, rate: 68 },
      { name: 'Sweet Ingredients (Jaggery / Sugar)', unit: 'kg', per100: 6, rate: 65 },
      { name: 'Dry Fruits & Cashews', unit: 'kg', per100: 1.2, rate: 820 },
      { name: 'Spices, Salt & Tamarind', unit: 'pack', per100: 1, rate: 950 },
      { name: 'Banana Leaves / Plates', unit: 'pcs', per100: 110, rate: 6 },
      { name: 'Water Bottles (500ml)', unit: 'pcs', per100: 105, rate: 7 },
    ],
  },
  dinner: {
    label: 'Reception Dinner',
    items: [
      { name: 'Basmati Rice (Biryani / Pulao)', unit: 'kg', per100: 14, rate: 105 },
      { name: 'Wheat Flour / Maida (Roti / Naan)', unit: 'kg', per100: 10, rate: 48 },
      { name: 'Paneer', unit: 'kg', per100: 8, rate: 380 },
      { name: 'Mixed Vegetables & Starters', unit: 'kg', per100: 20, rate: 68 },
      { name: 'Ghee & Butter', unit: 'kg', per100: 3.5, rate: 620 },
      { name: 'Cooking Oil', unit: 'L', per100: 7, rate: 145 },
      { name: 'Curd / Raita', unit: 'L', per100: 12, rate: 68 },
      { name: 'Dessert / Milk Base', unit: 'L', per100: 14, rate: 62 },
      { name: 'Spices, Sauces & Masala', unit: 'pack', per100: 1, rate: 1250 },
      { name: 'Water Bottles (500ml)', unit: 'pcs', per100: 110, rate: 7 },
    ],
  },
};

const MARGINS = [25, 30, 35, 40];

const fmtQty = (val: number) => (val >= 10 ? Math.ceil(val).toString() : val.toFixed(1).replace(/\.0$/, ''));

const IngredientCalcScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const [preset, setPreset] = useState<PresetKey>('lunch');
  const [platesText, setPlatesText] = useState('200');
  const [marginPct, setMarginPct] = useState(35);
  const [extraText, setExtraText] = useState('20'); // labour, gas, transport overhead %
  const [sharing, setSharing] = useState(false);

  const parsedPlates = parseInt(platesText, 10);
  const plates = Number.isFinite(parsedPlates) && parsedPlates > 0 ? parsedPlates : 0;
  const parsedExtra = parseInt(extraText, 10);
  const extraPct = Number.isFinite(parsedExtra) ? Math.max(0, Math.min(80, parsedExtra)) : 0;
  const safePlates = Math.max(1, plates);
  const factor = plates / 100;

  const computed = useMemo(() => {
    const rows = PRESETS[preset].items.map((it) => {
      const rawQty = it.per100 * factor;
      const qty = rawQty >= 10 ? Math.ceil(rawQty) : Number(rawQty.toFixed(1));
      const cost = qty * it.rate;
      return { ...it, qty, cost };
    });
    const rawCost = rows.reduce((s, r) => s + r.cost, 0);
    const overhead = rawCost * (extraPct / 100);
    const totalCost = rawCost + overhead;
    const costPerPlate = plates > 0 ? totalCost / safePlates : 0;
    const suggestedQuotePerPlate = plates > 0 ? Math.ceil(costPerPlate / (1 - marginPct / 100)) : 0;
    const totalQuote = suggestedQuotePerPlate * plates;
    const expectedProfit = totalQuote - totalCost;
    return { rows, rawCost, overhead, totalCost, costPerPlate, suggestedQuotePerPlate, totalQuote, expectedProfit };
  }, [preset, factor, plates, safePlates, marginPct, extraPct]);

  const sharePdf = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const rowsHtml = computed.rows
        .map(
          (r, i) => `
          <tr>
            <td>${i + 1}</td>
            <td>${r.name}</td>
            <td style="text-align:right;font-weight:600;">${fmtQty(r.qty)} ${r.unit}</td>
            <td style="text-align:right;">₹${r.rate}</td>
            <td style="text-align:right;font-weight:700;">${formatINR(r.cost)}</td>
          </tr>`
        )
        .join('');
      const html = `
        <html><head><style>
          body { font-family: -apple-system, Arial, sans-serif; padding: 28px; color: #14171F; }
          .brand { font-size: 11px; letter-spacing: 1.4px; color: #8B0A1F; font-weight: 700; text-transform: uppercase; }
          h1 { margin: 4px 0 6px; font-size: 22px; }
          .meta { font-size: 12.5px; color: #555B67; margin-bottom: 16px; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          th, td { border-bottom: 1px solid #E5E7EB; padding: 8px 8px; font-size: 12.5px; text-align: left; }
          th { background: #F4F5F7; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.6px; color: #555B67; }
          .sum { margin-top: 18px; padding: 14px; background: #F9ECEF; border: 1px solid #ECCAD1; border-radius: 8px; font-size: 13px; }
          .sum div { display: flex; justify-content: space-between; margin: 4px 0; }
        </style></head><body>
          <div class="brand">Srivatsasa &amp; Koundinya Caterers · Shopping &amp; Cost Sheet</div>
          <h1>${PRESETS[preset].label} — ${plates} Guests</h1>
          <div class="meta">Raw cost estimate + ${extraPct}% labour/gas/transport overhead · Target ${marginPct}% margin</div>
          <table>
            <thead><tr><th>#</th><th>Material</th><th style="text-align:right;">Qty Needed</th><th style="text-align:right;">Est. Rate</th><th style="text-align:right;">Est. Cost</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div class="sum">
            <div><span>Estimated raw material cost</span><strong>${formatINR(computed.rawCost)}</strong></div>
            <div><span>Overhead (${extraPct}%)</span><strong>${formatINR(computed.overhead)}</strong></div>
            <div><span>Total estimated cost</span><strong>${formatINR(computed.totalCost)} (${formatINR(computed.costPerPlate)}/plate)</strong></div>
            <div style="border-top:1px solid #ECCAD1;padding-top:6px;margin-top:6px;color:#8B0A1F;"><span><strong>Suggested quote (${marginPct}% margin)</strong></span><strong>${formatINR(computed.suggestedQuotePerPlate)}/plate · ${formatINR(computed.totalQuote)} total</strong></div>
          </div>
        </body></html>
      `;
      await printAndSharePdf(html, {
        dialogTitle: 'Ingredient Shopping List',
        fileName: `shopping_list_${preset}_${plates}`,
      });
    } catch {
      showToast('Could not generate PDF', 'error');
    } finally {
      setSharing(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Cost & materials"
        subtitle="Ingredient estimator & profit quote guide"
        onBack={() => navigation.goBack()}
        right={
          <Pressable style={styles.shareBtn} onPress={sharePdf} disabled={sharing}>
            {sharing ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <>
                <Share2 size={14} color={Colors.text} strokeWidth={2} />
                <Text style={styles.shareText}>PDF</Text>
              </>
            )}
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.sectionLbl}>MEAL PROFILE</Text>
          <View style={styles.wrapRow}>
            {(Object.keys(PRESETS) as PresetKey[]).map((k) => (
              <Chip key={k} label={PRESETS[k].label} active={preset === k} onPress={() => setPreset(k)} />
            ))}
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionLbl}>GUESTS (PLATES)</Text>
              <TextInput
                style={[styles.input, TabularNums]}
                value={platesText}
                onChangeText={setPlatesText}
                keyboardType="numeric"
                placeholder="200"
                placeholderTextColor={Colors.textTertiary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionLbl}>OVERHEAD (%)</Text>
              <TextInput
                style={[styles.input, TabularNums]}
                value={extraText}
                onChangeText={(t) => setExtraText(t.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
                placeholder="20"
                placeholderTextColor={Colors.textTertiary}
              />
            </View>
          </View>

          <Text style={styles.sectionLbl}>TARGET PROFIT MARGIN</Text>
          <View style={styles.wrapRow}>
            {MARGINS.map((m) => (
              <Chip key={m} label={`${m}%`} active={marginPct === m} onPress={() => setMarginPct(m)} />
            ))}
          </View>
        </View>

        <View style={styles.quoteCard}>
          <View style={styles.quoteAccent} />
          <View style={{ padding: 14 }}>
            <Text style={styles.quoteOverline}>SUGGESTED QUOTE · {marginPct}% MARGIN</Text>
            <View style={styles.quoteRow}>
              <Text style={styles.quotePrice}>{formatINR(computed.suggestedQuotePerPlate)}<Text style={styles.quoteUnit}> / plate</Text></Text>
              <Text style={styles.quoteTotal}>{formatINR(computed.totalQuote)}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.kpiRow}>
              <View style={styles.kpiCell}>
                <Text style={styles.kpiLbl}>Raw food</Text>
                <Text style={styles.kpiVal}>{formatINR(computed.rawCost)}</Text>
              </View>
              <View style={styles.kpiCell}>
                <Text style={styles.kpiLbl}>Cost / plate</Text>
                <Text style={styles.kpiVal}>{formatINR(computed.costPerPlate)}</Text>
              </View>
              <View style={styles.kpiCell}>
                <Text style={styles.kpiLbl}>Est. profit</Text>
                <Text style={[styles.kpiVal, { color: Colors.success }]}>{formatINR(computed.expectedProfit)}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.tableHead}>
            <Text style={[styles.th, { flex: 1 }]}>RAW MATERIAL</Text>
            <Text style={[styles.th, { width: 72, textAlign: 'right' }]}>QTY</Text>
            <Text style={[styles.th, { width: 82, textAlign: 'right' }]}>EST. COST</Text>
          </View>
          {computed.rows.map((r, i) => (
            <View key={r.name} style={[styles.tr, i < computed.rows.length - 1 && styles.trBorder]}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.tdName}>{r.name}</Text>
                <Text style={styles.tdRate}>₹{r.rate} / {r.unit}</Text>
              </View>
              <Text style={[styles.tdQty, { width: 72 }]}>{fmtQty(r.qty)} {r.unit}</Text>
              <Text style={[styles.tdCost, { width: 82 }]}>{formatINR(r.cost)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.disclaimerRow}>
          <Calculator size={12} color={Colors.textTertiary} style={{ marginTop: 2 }} />
          <Text style={styles.disclaimer}>
            Quantities & rates are indicative benchmarks for South Indian vegetarian events. Adjust overhead % for venue distance and live stalls.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: Spacing.screen, paddingBottom: 36, gap: 10 },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 34, paddingHorizontal: 11, borderRadius: Radii.sm, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceSubtle },
  shareText: { fontFamily: Fonts.semiBold, fontSize: 12, color: Colors.text },

  card: { backgroundColor: Colors.surface, borderRadius: Radii.lg, borderWidth: 1, borderColor: Colors.border, padding: 14 },
  sectionLbl: { fontFamily: Fonts.bold, fontSize: 10, letterSpacing: 0.7, color: Colors.textTertiary, marginTop: 10, marginBottom: 6 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row2: { flexDirection: 'row', gap: 10 },
  input: { fontFamily: Fonts.semiBold, height: 40, borderRadius: Radii.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background, paddingHorizontal: 12, fontSize: 14, color: Colors.text },

  quoteCard: { backgroundColor: Colors.surface, borderRadius: Radii.lg, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' },
  quoteAccent: { height: 3, backgroundColor: Colors.primary },
  quoteOverline: { fontFamily: Fonts.bold, fontSize: 10, letterSpacing: 0.7, color: Colors.primary },
  quoteRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  quotePrice: { fontFamily: Fonts.bold, fontSize: 24, color: Colors.text, ...TabularNums },
  quoteUnit: { fontFamily: Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  quoteTotal: { fontFamily: Fonts.bold, fontSize: 15, color: Colors.textSecondary, ...TabularNums },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.border, marginVertical: 10 },
  kpiRow: { flexDirection: 'row' },
  kpiCell: { flex: 1, alignItems: 'center' },
  kpiLbl: { fontFamily: Fonts.medium, fontSize: 10.5, color: Colors.textTertiary },
  kpiVal: { fontFamily: Fonts.bold, fontSize: 14, color: Colors.text, marginTop: 2, ...TabularNums },

  tableHead: { flexDirection: 'row', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: Colors.border },
  th: { fontFamily: Fonts.bold, fontSize: 10, letterSpacing: 0.6, color: Colors.textTertiary },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  trBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.borderLight },
  tdName: { fontFamily: Fonts.semiBold, fontSize: 13, color: Colors.text },
  tdRate: { fontFamily: Fonts.regular, fontSize: 11, color: Colors.textTertiary, marginTop: 1, ...TabularNums },
  tdQty: { fontFamily: Fonts.semiBold, fontSize: 12.5, color: Colors.textSecondary, textAlign: 'right', ...TabularNums },
  tdCost: { fontFamily: Fonts.bold, fontSize: 13, color: Colors.text, textAlign: 'right', ...TabularNums },
  disclaimerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingHorizontal: 2 },
  disclaimer: { flex: 1, fontFamily: Fonts.regular, fontSize: 11.5, color: Colors.textTertiary, lineHeight: 16 },
});

export default IngredientCalcScreen;
