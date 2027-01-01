import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Image,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Share2, Sparkles, Phone } from 'lucide-react-native';
import { Colors, Fonts, Radii, Spacing } from '../theme/colors';
import { Button, Chip, ScreenHeader } from '../components/ui';
import { useToast } from '../components/Toast';
import { getStallBoardLogoDataUri } from '../utils/stallBoardLogo';
import { useGeneratePosterMutation } from '../services/agentApi';

const LOGO = require('../assets/skc-logo.png');

type ThemeKey = 'ivory' | 'maroon' | 'champagne';

type PosterTemplate = {
  id: string;
  label: string;
  eyebrow: string;
  headline: string;
  highlight: string;
  message: string;
  theme: ThemeKey;
};

const TEMPLATES: PosterTemplate[] = [
  {
    id: 'newyear',
    label: 'New Year',
    eyebrow: 'HAPPY',
    headline: 'New Year',
    highlight: '2027',
    message: 'May the new year bring good health, happiness, prosperity and many delightful gatherings to you and your family.',
    theme: 'ivory',
  },
  {
    id: 'ugadi',
    label: 'Ugadi',
    eyebrow: 'HAPPY',
    headline: 'Ugadi',
    highlight: 'Subhakankshalu',
    message: 'Wishing you and your family a joyful, prosperous new year filled with traditional flavours and blessings.',
    theme: 'ivory',
  },
  {
    id: 'sankranti',
    label: 'Sankranti',
    eyebrow: 'HAPPY',
    headline: 'Makara Sankranti',
    highlight: '2027',
    message: 'May this harvest festival bring warmth, abundance, sweetness, and cherished moments with loved ones.',
    theme: 'champagne',
  },
  {
    id: 'diwali',
    label: 'Diwali',
    eyebrow: 'SHUBH',
    headline: 'Deepavali',
    highlight: 'Wishes',
    message: 'May the festival of lights illuminate your home with peace, health, joy, and festive feasts.',
    theme: 'maroon',
  },
  {
    id: 'vinayaka',
    label: 'Ganesh Chaturthi',
    eyebrow: 'HAPPY',
    headline: 'Vinayaka Chavithi',
    highlight: 'Greetings',
    message: 'May Lord Ganesha remove all obstacles and bless your celebrations with harmony and prosperity.',
    theme: 'ivory',
  },
  {
    id: 'wedding',
    label: 'Bookings Open',
    eyebrow: 'NOW ACCEPTING',
    headline: 'Wedding & Event',
    highlight: 'Bookings',
    message: 'Authentic South Indian Pure Vegetarian catering crafted with devotion, hygiene, and timeless taste.',
    theme: 'maroon',
  },
];

const THEMES: Record<
  ThemeKey,
  {
    label: string;
    bg: readonly [string, string, string];
    frame: string;
    eyebrow: string;
    headline: string;
    highlight: string;
    body: string;
    footerBg: string;
    footerText: string;
    footerSub: string;
    badgeBorder: string;
  }
> = {
  ivory: {
    label: 'Royal Ivory',
    bg: ['#FCF7EE', '#FAF2E4', '#F3E7D2'],
    frame: '#C48D24',
    eyebrow: '#7A0518',
    headline: '#7A0518',
    highlight: '#B8841E',
    body: '#3D262A',
    footerBg: '#6A0415',
    footerText: '#FFFFFF',
    footerSub: '#F3DFB0',
    badgeBorder: 'rgba(196,141,36,0.45)',
  },
  maroon: {
    label: 'Royal Maroon',
    bg: ['#87071C', '#680415', '#44020D'],
    frame: '#DFB24D',
    eyebrow: '#F3DFB0',
    headline: '#FFFFFF',
    highlight: '#DFB24D',
    body: 'rgba(255,253,249,0.88)',
    footerBg: '#34010A',
    footerText: '#FFFFFF',
    footerSub: '#DFB24D',
    badgeBorder: 'rgba(223,178,77,0.5)',
  },
  champagne: {
    label: 'Champagne Gold',
    bg: ['#FDF6E6', '#F6E8C8', '#ECD8AD'],
    frame: '#9E6E14',
    eyebrow: '#6E0416',
    headline: '#5E0414',
    highlight: '#8E620F',
    body: '#3A2616',
    footerBg: '#580312',
    footerText: '#FFFFFF',
    footerSub: '#F3DFB0',
    badgeBorder: 'rgba(158,110,20,0.45)',
  },
};

const esc = (v: string) =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const PosterStudioScreen = ({ navigation }: any) => {
  const { showToast } = useToast();
  const [activeId, setActiveId] = useState(TEMPLATES[0].id);
  const [themeKey, setThemeKey] = useState<ThemeKey>(TEMPLATES[0].theme);
  const [eyebrow, setEyebrow] = useState(TEMPLATES[0].eyebrow);
  const [headline, setHeadline] = useState(TEMPLATES[0].headline);
  const [highlight, setHighlight] = useState(TEMPLATES[0].highlight);
  const [message, setMessage] = useState(TEMPLATES[0].message);
  const [proprietor, setProprietor] = useState('Telidevara Rajendra Prasad M.A.');
  const [phones, setPhones] = useState('9866525102, 9390015302, 9963691393');
  const [tagline, setTagline] = useState('PURE VEGETARIAN CATERING  |  ALL OVER TWIN CITIES');
  const [exporting, setExporting] = useState(false);
  const [promptText, setPromptText] = useState('');
  const [bgDataUri, setBgDataUri] = useState<string | null>(null);
  const [generatePoster, { isLoading: generating }] = useGeneratePosterMutation();

  const t = THEMES[themeKey];

  const applyTemplate = (tpl: PosterTemplate) => {
    setActiveId(tpl.id);
    setThemeKey(tpl.theme);
    setEyebrow(tpl.eyebrow);
    setHeadline(tpl.headline);
    setHighlight(tpl.highlight);
    setMessage(tpl.message);
    setBgDataUri(null);
  };

  const handleAiGenerate = async () => {
    const p = promptText.trim();
    if (!p || generating) {
      if (!p) showToast('Describe the poster you want first', 'info');
      return;
    }
    try {
      const res = await generatePoster({ prompt: p, theme: themeKey }).unwrap();
      if (res.eyebrow !== undefined) setEyebrow(res.eyebrow);
      if (res.headline) setHeadline(res.headline);
      if (res.highlight !== undefined) setHighlight(res.highlight);
      if (res.message) setMessage(res.message);
      if (res.theme && THEMES[res.theme]) setThemeKey(res.theme);
      if (res.backgroundDataUri && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(res.backgroundDataUri)) {
        setBgDataUri(res.backgroundDataUri);
      }
      showToast('AI poster updated with your SKC branding', 'success', { title: 'Generated' });
    } catch (err: any) {
      const status = err?.status;
      if (status === 404) {
        showToast('Deploy /api/agent/poster on Vercel to enable live AI generation', 'warning', {
          title: 'Backend route pending',
          duration: 4500,
        });
      } else {
        showToast(err?.data?.error || 'Could not generate poster. Try again.', 'error');
      }
    }
  };

  const exportPoster = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const logoUri = await getStallBoardLogoDataUri();
      const logoHtml = logoUri
        ? `<img src="${logoUri}" class="logo" alt="SKC" />`
        : `<div class="logo-fallback">SKC</div>`;

      const html = `
        <html>
          <head>
            <meta charset="utf-8" />
            <style>
              @page { size: 1080px 1080px; margin: 0; }
              * { box-sizing: border-box; margin: 0; padding: 0; }
              body {
                width: 1080px;
                height: 1080px;
                background: ${bgDataUri ? `url("${bgDataUri}") center/cover no-repeat` : `linear-gradient(145deg, ${t.bg[0]}, ${t.bg[1]}, ${t.bg[2]})`};
                font-family: Georgia, "Times New Roman", serif;
                display: flex;
                flex-direction: column;
                justify-content: space-between;
                overflow: hidden;
                position: relative;
              }
              .frame {
                position: absolute;
                top: 26px; left: 26px; right: 26px; bottom: 170px;
                border: 3px solid ${t.frame};
                border-radius: 26px;
                pointer-events: none;
              }
              .frame-inner {
                position: absolute;
                top: 38px; left: 38px; right: 38px; bottom: 182px;
                border: 1px solid ${t.badgeBorder};
                border-radius: 20px;
                pointer-events: none;
              }
              .main {
                flex: 1;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                padding: 58px 96px 28px;
                text-align: center;
                z-index: 2;
              }
              .logo {
                width: 245px;
                height: 245px;
                object-fit: contain;
                margin-bottom: 18px;
              }
              .logo-fallback {
                font-size: 56px;
                font-weight: bold;
                color: ${t.headline};
                margin-bottom: 18px;
              }
              .eyebrow {
                font-size: 38px;
                letter-spacing: 5px;
                color: ${t.eyebrow};
                font-weight: 700;
                margin-bottom: 6px;
              }
              .headline {
                font-size: 92px;
                font-weight: 700;
                font-style: italic;
                color: ${t.headline};
                line-height: 1.05;
              }
              .highlight {
                font-size: 74px;
                font-weight: 800;
                color: ${t.highlight};
                margin-top: 4px;
                letter-spacing: 2px;
              }
              .divider {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 14px;
                margin: 26px 0 22px;
                width: 420px;
              }
              .dline { flex: 1; height: 2px; background: ${t.frame}; opacity: 0.7; }
              .ddia { width: 10px; height: 10px; background: ${t.frame}; transform: rotate(45deg); }
              .msg {
                font-size: 27px;
                font-style: italic;
                line-height: 1.5;
                color: ${t.body};
                max-width: 780px;
              }
              .since {
                margin-top: 26px;
                padding: 8px 28px;
                border-top: 2px solid ${t.frame};
                border-bottom: 2px solid ${t.frame};
                font-family: -apple-system, Arial, sans-serif;
                font-size: 22px;
                font-weight: 800;
                letter-spacing: 4px;
                color: ${t.eyebrow};
              }
              .footer {
                background: ${t.footerBg};
                border-top: 4px solid ${t.frame};
                padding: 26px 48px 24px;
                color: ${t.footerText};
                font-family: -apple-system, Arial, sans-serif;
                z-index: 2;
              }
              .foot-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                border-bottom: 1px solid rgba(243,223,176,0.35);
                padding-bottom: 14px;
                margin-bottom: 12px;
              }
              .prop-lbl { font-size: 16px; color: ${t.footerSub}; letter-spacing: 1px; }
              .prop-name { font-size: 26px; font-weight: 700; margin-top: 2px; }
              .phones { font-size: 26px; font-weight: 700; letter-spacing: 0.5px; }
              .tagline {
                text-align: center;
                font-size: 17px;
                letter-spacing: 3.2px;
                font-weight: 600;
                color: ${t.footerSub};
              }
            </style>
          </head>
          <body>
            <div class="frame"></div>
            <div class="frame-inner"></div>
            <div class="main">
              ${logoHtml}
              ${eyebrow.trim() ? `<div class="eyebrow">${esc(eyebrow.toUpperCase())}</div>` : ''}
              <div class="headline">${esc(headline)}</div>
              ${highlight.trim() ? `<div class="highlight">${esc(highlight)}</div>` : ''}
              <div class="divider"><div class="dline"></div><div class="ddia"></div><div class="dline"></div></div>
              <div class="msg">${esc(message)}</div>
              <div class="since">SINCE 1989</div>
            </div>
            <div class="footer">
              <div class="foot-row">
                <div>
                  <div class="prop-lbl">Proprietor</div>
                  <div class="prop-name">${esc(proprietor)}</div>
                </div>
                <div class="phones">${esc(phones)}</div>
              </div>
              <div class="tagline">${esc(tagline)}</div>
            </div>
          </body>
        </html>
      `;

      const { uri } = await Print.printToFileAsync({ html, width: 1080, height: 1080 });
      if (!(await Sharing.isAvailableAsync())) {
        showToast('Sharing is not available on this device', 'error');
        return;
      }
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `${headline} Poster` });
      showToast('Poster ready to share', 'success', { title: 'SKC Poster Studio' });
    } catch (e) {
      showToast('Could not generate poster', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Poster studio"
        subtitle="Branded SKC greetings & promos — zero typos"
        onBack={() => navigation.goBack()}
        right={
          <Pressable style={styles.exportChip} onPress={exportPoster} disabled={exporting}>
            {exporting ? (
              <ActivityIndicator size="small" color={Colors.white} />
            ) : (
              <>
                <Share2 size={14} color={Colors.white} strokeWidth={2} />
                <Text style={styles.exportChipText}>Share</Text>
              </>
            )}
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* AI Prompt Generator */}
        <View style={styles.panel}>
          <View style={styles.panelHead}>
            <Sparkles size={14} color={Colors.primary} strokeWidth={2.1} />
            <Text style={styles.panelTitle}>GENERATE WITH GEMINI AI</Text>
          </View>
          <TextInput
            style={[styles.input, { minHeight: 58, textAlignVertical: 'top', paddingTop: 10 }]}
            value={promptText}
            onChangeText={setPromptText}
            multiline
            placeholder="e.g. Ugadi wishes with mango leaves, warm ivory & antique gold theme"
            placeholderTextColor={Colors.textTertiary}
          />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <Button
              title={generating ? 'Generating…' : 'Generate poster'}
              icon={Sparkles}
              loading={generating}
              onPress={handleAiGenerate}
              style={{ flex: 1, height: 42 }}
            />
            {bgDataUri && (
              <Button
                title="Reset BG"
                variant="secondary"
                onPress={() => setBgDataUri(null)}
                style={{ height: 42, paddingHorizontal: 14 }}
              />
            )}
          </View>
        </View>

        {/* Live Poster Preview */}
        <LinearGradient colors={t.bg} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.previewCard}>
          {bgDataUri && (
            <Image
              source={{ uri: bgDataUri }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
            />
          )}
          <View style={[styles.previewFrame, { borderColor: t.frame }]}>
            <Image source={LOGO} style={styles.previewLogo} resizeMode="contain" />
            {!!eyebrow.trim() && (
              <Text style={[styles.previewEyebrow, { color: t.eyebrow }]}>{eyebrow.toUpperCase()}</Text>
            )}
            <Text style={[styles.previewHeadline, { color: t.headline }]} numberOfLines={2}>
              {headline}
            </Text>
            {!!highlight.trim() && (
              <Text style={[styles.previewHighlight, { color: t.highlight }]} numberOfLines={1}>
                {highlight}
              </Text>
            )}
            <View style={styles.previewOrnament}>
              <View style={[styles.ornLine, { backgroundColor: t.frame }]} />
              <View style={[styles.ornDia, { backgroundColor: t.frame }]} />
              <View style={[styles.ornLine, { backgroundColor: t.frame }]} />
            </View>
            <Text style={[styles.previewMsg, { color: t.body }]} numberOfLines={4}>
              {message}
            </Text>
            <View style={[styles.sinceBadge, { borderColor: t.frame }]}>
              <Text style={[styles.sinceText, { color: t.eyebrow }]}>SINCE 1989</Text>
            </View>
          </View>

          <View style={[styles.previewFooter, { backgroundColor: t.footerBg, borderTopColor: t.frame }]}>
            <View style={styles.footRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.footLbl, { color: t.footerSub }]}>Proprietor</Text>
                <Text style={[styles.footVal, { color: t.footerText }]} numberOfLines={1}>{proprietor}</Text>
              </View>
              <View style={styles.footPhoneRow}>
                <Phone size={10} color={t.footerSub} />
                <Text style={[styles.footPhones, { color: t.footerText }]} numberOfLines={1}>{phones}</Text>
              </View>
            </View>
            <Text style={[styles.footTag, { color: t.footerSub }]} numberOfLines={1}>{tagline}</Text>
          </View>
        </LinearGradient>

        {/* Template Selector */}
        <View style={styles.panel}>
          <View style={styles.panelHead}>
            <Sparkles size={14} color={Colors.primary} strokeWidth={2.1} />
            <Text style={styles.panelTitle}>OCCASION TEMPLATE</Text>
          </View>
          <View style={styles.wrapRow}>
            {TEMPLATES.map((tpl) => (
              <Chip key={tpl.id} label={tpl.label} active={activeId === tpl.id} onPress={() => applyTemplate(tpl)} />
            ))}
          </View>

          <Text style={styles.label}>COLOR THEME</Text>
          <View style={styles.wrapRow}>
            {(Object.keys(THEMES) as ThemeKey[]).map((k) => (
              <Chip key={k} label={THEMES[k].label} active={themeKey === k} onPress={() => setThemeKey(k)} />
            ))}
          </View>
        </View>

        {/* Copy Controls */}
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>CUSTOMIZE TEXT</Text>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Eyebrow</Text>
              <TextInput style={styles.input} value={eyebrow} onChangeText={setEyebrow} placeholder="HAPPY" placeholderTextColor={Colors.textTertiary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Year / Highlight</Text>
              <TextInput style={styles.input} value={highlight} onChangeText={setHighlight} placeholder="2027" placeholderTextColor={Colors.textTertiary} />
            </View>
          </View>

          <Text style={styles.label}>Main headline</Text>
          <TextInput style={styles.input} value={headline} onChangeText={setHeadline} placeholder="New Year" placeholderTextColor={Colors.textTertiary} />

          <Text style={styles.label}>Greeting message</Text>
          <TextInput
            style={[styles.input, { minHeight: 72, textAlignVertical: 'top', paddingTop: 10 }]}
            value={message}
            onChangeText={setMessage}
            multiline
            placeholder="Your message…"
            placeholderTextColor={Colors.textTertiary}
          />

          <Text style={styles.label}>Proprietor</Text>
          <TextInput style={styles.input} value={proprietor} onChangeText={setProprietor} />

          <Text style={styles.label}>Phone numbers</Text>
          <TextInput style={styles.input} value={phones} onChangeText={setPhones} />

          <Text style={styles.label}>Footer tagline</Text>
          <TextInput style={styles.input} value={tagline} onChangeText={setTagline} />
        </View>

        <Button
          title={exporting ? 'Generating HD Poster…' : 'Export & Share HD Poster'}
          icon={Share2}
          loading={exporting}
          onPress={exportPoster}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: Spacing.screen, paddingBottom: 40, gap: 12 },
  exportChip: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 34, paddingHorizontal: 12, borderRadius: Radii.md, backgroundColor: Colors.primary },
  exportChipText: { fontFamily: Fonts.semiBold, fontSize: 12.5, color: Colors.white },

  previewCard: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderGold,
  },
  previewFrame: {
    margin: 10,
    marginBottom: 8,
    paddingVertical: 18,
    paddingHorizontal: 16,
    borderWidth: 1.25,
    borderRadius: 12,
    alignItems: 'center',
  },
  previewLogo: { width: 72, height: 72, marginBottom: 6 },
  previewEyebrow: { fontFamily: Fonts.bold, fontSize: 11, letterSpacing: 2.2 },
  previewHeadline: { fontFamily: Fonts.bold, fontSize: 26, textAlign: 'center', marginTop: 2, letterSpacing: -0.4 },
  previewHighlight: { fontFamily: Fonts.bold, fontSize: 22, letterSpacing: 1, marginTop: 1 },
  previewOrnament: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 10, width: 120 },
  ornLine: { flex: 1, height: 1, opacity: 0.7 },
  ornDia: { width: 5, height: 5, transform: [{ rotate: '45deg' }] },
  previewMsg: { fontFamily: Fonts.medium, fontSize: 11.5, textAlign: 'center', lineHeight: 16, maxWidth: 280 },
  sinceBadge: { marginTop: 10, paddingHorizontal: 14, paddingVertical: 3, borderTopWidth: 1, borderBottomWidth: 1 },
  sinceText: { fontFamily: Fonts.bold, fontSize: 9.5, letterSpacing: 2 },

  previewFooter: { paddingHorizontal: 12, paddingVertical: 9, borderTopWidth: 2 },
  footRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(243,223,176,0.35)', paddingBottom: 6, marginBottom: 5 },
  footLbl: { fontFamily: Fonts.regular, fontSize: 8.5 },
  footVal: { fontFamily: Fonts.semiBold, fontSize: 10 },
  footPhoneRow: { flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: '52%' },
  footPhones: { fontFamily: Fonts.semiBold, fontSize: 9.5 },
  footTag: { fontFamily: Fonts.semiBold, fontSize: 8, letterSpacing: 1.1, textAlign: 'center' },

  panel: { backgroundColor: Colors.surface, borderRadius: Radii.lg, borderWidth: 1, borderColor: Colors.border, padding: 14 },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  panelTitle: { fontFamily: Fonts.bold, fontSize: 10.5, letterSpacing: 0.8, color: Colors.textTertiary },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  label: { fontFamily: Fonts.semiBold, fontSize: 11.5, color: Colors.textSecondary, marginTop: 12, marginBottom: 5 },
  input: { fontFamily: Fonts.regular, height: 40, borderRadius: Radii.md, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background, paddingHorizontal: 12, fontSize: 13.5, color: Colors.text },
  row2: { flexDirection: 'row', gap: 10 },
});

export default PosterStudioScreen;
