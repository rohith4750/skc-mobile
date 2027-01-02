import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Camera, Copy, ImageIcon, RotateCcw, StickyNote, X } from 'lucide-react-native';
import { Colors, Radii, Shadows } from '../../theme/colors';
import { useReadHandwritingMutation } from '../../services/agentApi';
import { Button } from '../ui';
import { useToast } from '../Toast';

/** Sharp enough for thin pen strokes, yet only a few hundred KB to upload. */
const MAX_PHOTO_SIDE = 2400;
const PHOTO_QUALITY = 0.8;

type Source = 'camera' | 'gallery';

const errorMessage = (err: any): string => {
  // Non-JSON replies (e.g. a 404 page) arrive as PARSING_ERROR with the real code in originalStatus.
  const status = err?.originalStatus ?? err?.status;
  if (status === 404) return 'Photo reading is not available on the server yet.';
  if (status === 403) return 'Your account is not allowed to read photos.';
  if (status === 'FETCH_ERROR') return 'No internet connection. Check it and try again.';
  if (status === 'TIMEOUT_ERROR') return 'This is taking too long. Please try again.';
  return err?.data?.error || 'Could not read the photo. Please try again.';
};

/**
 * State for reading a handwritten Telugu note into English letters.
 * Lives in the screen (not the card) so the result survives moving between order steps.
 */
export const useHandwritingScan = () => {
  const [readHandwriting] = useReadHandwritingMutation();
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped whenever the photo changes, so a slow reply for an old photo is ignored.
  const jobRef = useRef(0);
  const pickingRef = useRef(false);

  const read = useCallback(
    async (uri: string) => {
      const job = ++jobRef.current;
      setPhotoUri(uri);
      setText('');
      setError(null);
      setReading(true);
      try {
        const rendered = await ImageManipulator.manipulate(uri, {
          maxWidth: MAX_PHOTO_SIDE,
          maxHeight: MAX_PHOTO_SIDE,
        }).renderAsync();
        const photo = await rendered.saveAsync({ base64: true, compress: PHOTO_QUALITY, format: SaveFormat.JPEG });
        if (job !== jobRef.current) return;
        if (!photo.base64) throw new Error('No image data');

        const res = await readHandwriting({ imageBase64: photo.base64 }).unwrap();
        if (job !== jobRef.current) return;
        const result = String(res?.text ?? '').trim();
        if (result) setText(result);
        else setError('No menu items found. Take the photo closer, in good light.');
      } catch (err) {
        if (job === jobRef.current) setError(errorMessage(err));
      } finally {
        if (job === jobRef.current) setReading(false);
      }
    },
    [readHandwriting]
  );

  const pick = useCallback(
    async (source: Source) => {
      if (pickingRef.current) return;
      pickingRef.current = true;
      try {
        if (source === 'camera') {
          const permission = await ImagePicker.requestCameraPermissionsAsync();
          if (!permission.granted) {
            Alert.alert('Camera permission needed', 'Allow camera access to photograph handwritten notes.', [
              { text: 'Not now', style: 'cancel' },
              { text: 'Open settings', onPress: () => Linking.openSettings() },
            ]);
            return;
          }
        }
        const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
        const result =
          source === 'camera'
            ? await ImagePicker.launchCameraAsync(options)
            : await ImagePicker.launchImageLibraryAsync(options);
        const uri = result.canceled ? undefined : result.assets?.[0]?.uri;
        if (uri) read(uri);
      } catch {
        Alert.alert('Could not open', source === 'camera' ? 'The camera could not be opened.' : 'The gallery could not be opened.');
      } finally {
        pickingRef.current = false;
      }
    },
    [read]
  );

  /** Clears everything, or puts back text saved in an order draft. */
  const reset = useCallback((savedText = '') => {
    jobRef.current += 1;
    setPhotoUri(null);
    setText(savedText);
    setError(null);
    setReading(false);
  }, []);

  const retry = useCallback(() => {
    if (photoUri) read(photoUri);
  }, [photoUri, read]);

  return { photoUri, text, setText, reading, error, pick, retry, reset };
};

type Props = {
  scan: ReturnType<typeof useHandwritingScan>;
  /** Saves the text with the order. */
  onAddToNote: (text: string) => void;
};

export const HandwritingCard = ({ scan, onAddToNote }: Props) => {
  const { photoUri, text, setText, reading, error, pick, retry, reset } = scan;
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const [zoomed, setZoomed] = useState(false);
  // `text` may be edited down to nothing; keep the box open while its photo is still showing.
  const showText = !reading && !error && (!!photoUri || !!text);
  const started = !!photoUri || !!text;

  /** Ask first when text the user may have corrected would be lost. */
  const confirmLoss = (title: string, action: () => void) => {
    if (!text.trim()) return action();
    Alert.alert(title, 'The English text shown here will be cleared.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', style: 'destructive', onPress: action },
    ]);
  };

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(text.trim());
      showToast('Text copied', 'success');
    } catch {
      showToast('Could not copy the text', 'error');
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Handwritten menu</Text>
          <Text style={styles.subtitle}>Take a photo of the menu sheet to get only the items, in English letters.</Text>
        </View>
        {started && (
          <Pressable onPress={() => confirmLoss('Remove this note?', () => reset())} hitSlop={10} accessibilityRole="button" accessibilityLabel="Remove handwritten note">
            <X size={20} color={Colors.textSecondary} />
          </Pressable>
        )}
      </View>

      {!!photoUri && (
        <Pressable onPress={() => setZoomed(true)} style={styles.photoBox} accessibilityRole="imagebutton" accessibilityLabel="View photo full screen">
          <Image source={{ uri: photoUri }} style={styles.photo} resizeMode="contain" />
        </Pressable>
      )}

      {reading && (
        <View style={styles.statusRow} accessibilityLiveRegion="polite">
          <ActivityIndicator color={Colors.primary} />
          <Text style={styles.statusText}>Reading the items…</Text>
        </View>
      )}

      {!!error && (
        <View style={styles.errorBox} accessibilityLiveRegion="polite">
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={retry} hitSlop={10} style={styles.retry} accessibilityRole="button">
            <RotateCcw size={14} color={Colors.error} />
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      )}

      {showText && (
        <>
          <TextInput
            style={styles.textBox}
            value={text}
            onChangeText={setText}
            multiline
            scrollEnabled={false}
            autoCorrect={false}
            spellCheck={false}
            placeholder="English text"
            placeholderTextColor={Colors.textTertiary}
            accessibilityLabel="Note in English letters"
          />
          <Text style={styles.hint}>Check the items, and any word marked (?), against the photo.</Text>
          <View style={styles.row}>
            <Button title="Copy" icon={Copy} variant="secondary" onPress={copy} disabled={!text.trim()} style={styles.flex} />
            <Button title="Add to note" icon={StickyNote} onPress={() => onAddToNote(text.trim())} disabled={!text.trim()} style={styles.flex} />
          </View>
        </>
      )}

      {!reading && (
        <View style={styles.row}>
          <Button
            title={started ? 'New photo' : 'Camera'}
            icon={Camera}
            variant="ghost"
            onPress={() => confirmLoss('Replace this note?', () => pick('camera'))}
            style={styles.flex}
          />
          <Button
            title="Gallery"
            icon={ImageIcon}
            variant="ghost"
            onPress={() => confirmLoss('Replace this note?', () => pick('gallery'))}
            style={styles.flex}
          />
        </View>
      )}

      <Modal visible={zoomed && !!photoUri} transparent animationType="fade" onRequestClose={() => setZoomed(false)} statusBarTranslucent>
        <View style={styles.viewer}>
          {!!photoUri && <Image source={{ uri: photoUri }} style={styles.viewerImage} resizeMode="contain" />}
          <Pressable onPress={() => setZoomed(false)} style={[styles.viewerClose, { top: insets.top + 12 }]} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close photo">
            <X size={22} color={Colors.white} />
          </Pressable>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  card: { backgroundColor: Colors.surface, borderRadius: Radii.xl, padding: 16, marginTop: 24, gap: 14, ...Shadows.small },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title: { fontSize: 16, fontWeight: '800', color: Colors.text, letterSpacing: -0.2 },
  subtitle: { fontSize: 12.5, color: Colors.textSecondary, marginTop: 4, lineHeight: 18 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },

  photoBox: { height: 220, borderRadius: Radii.md, overflow: 'hidden', backgroundColor: Colors.surfaceSubtle },
  photo: { width: '100%', height: '100%' },

  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 8 },
  statusText: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },

  errorBox: { backgroundColor: Colors.errorLight, borderRadius: Radii.md, padding: 12, gap: 10 },
  errorText: { fontSize: 13.5, color: Colors.error, lineHeight: 19 },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  retryText: { fontSize: 13.5, fontWeight: '800', color: Colors.error },

  textBox: {
    minHeight: 110,
    padding: 14,
    borderRadius: Radii.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
    fontSize: 15.5,
    lineHeight: 24,
    color: Colors.text,
    textAlignVertical: 'top',
  },
  hint: { fontSize: 12.5, color: Colors.textSecondary, lineHeight: 18, marginTop: -6 },

  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)' },
  viewerImage: { flex: 1 },
  viewerClose: {
    position: 'absolute',
    right: 16,
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
});
