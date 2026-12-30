import { File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';
import { getRide } from '../../db/rides';
import { useTrack } from '../../map/useTrack';
import { elevationOf } from '../../metrics/elevation';
import { useUnits } from '../../settings/store';
import { ShareCard, type CardRef, type CardStyle } from '../../share/ShareCard';
import { imageFileName, safeUri } from '../../share/imageName';
import { Button, IconButton } from '../../ui/components';
import { showDialog } from '../../ui/Dialog';
import { colors, radius, space, themed } from '../../ui/theme';
import { t, type TextKey } from '../../i18n';

const LOOKS: { id: CardStyle; label: TextKey }[] = [
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  { id: 'clear', label: 'Clear' },
];

/** Preview and share a Strava-style image of a ride. */
export default function ShareRide() {
  const s = useS();
  const { id } = useLocalSearchParams<{ id: string }>();
  const ride = useMemo(() => getRide(Number(id)), [id]);
  const segments = useTrack(ride?.id);
  const elev = useMemo(() => elevationOf(segments, 'gps'), [segments]);
  const [units] = useUnits();
  const [look, setLook] = useState<CardStyle>('dark');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<CardStyle | null>(null);
  const card = useRef<CardRef>(null);
  const { width } = useWindowDimensions();
  const size = Math.min(width - 2 * space.l, 520);

  if (!ride) return <Redirect href="/stats" />;

  // PNG keeps the "Clear" style's transparent background.
  // The gallery and other apps show the file's name, so it gets the ride's title.
  const capture = async () => {
    const image = new File(await captureRef(card, { format: 'png', result: 'tmpfile', width: 1080, height: 1080 }));
    const named = new File(Paths.cache, imageFileName(ride.title));
    image.moveSync(named, { overwrite: true });
    return safeUri(named.uri);
  };

  const onSave = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) {
        showDialog(t('No access to photos'), t('Allow Mooterio to add photos in Android settings to save images.'));
        return;
      }
      await MediaLibrary.Asset.create(await capture());
      setSaved(look);
      showDialog(
        t('Saved to gallery'),
        look === 'clear'
          ? t('Transparent PNG saved. In an Instagram story, add it with the photo sticker to place it over your picture.')
          : t('The image is in your photos.')
      );
    } catch (e) {
      showDialog(t('Could not save image'), String(e));
    } finally {
      setBusy(false);
    }
  };

  const onShare = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const uri = await capture();
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: t('Share ride') });
    } catch (e) {
      showDialog(t('Could not share image'), String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={s.root}>
      <View style={s.top}>
        <IconButton icon="arrow-back" label={t('Back')} onPress={() => router.back()} />
        <Text style={s.heading}>{t('Share ride')}</Text>
      </View>
      <ScrollView contentContainerStyle={s.scroll}>
        {/* Checkerboard-ish backdrop so the transparent "Clear" card is visible in the preview. */}
        <View style={[s.preview, look === 'clear' && s.previewClear]}>
          <ShareCard
            ref={card}
            ride={{ ...ride, climbM: elev ? elev.summary.gainM : null }}
            segments={segments}
            units={units}
            look={look}
            size={size}
          />
        </View>
        <View style={s.chips}>
          {LOOKS.map((l) => (
            <Pressable
              key={l.id}
              accessibilityRole="button"
              accessibilityState={{ selected: look === l.id }}
              onPress={() => setLook(l.id)}
              style={[s.chip, look === l.id && s.chipOn]}
            >
              <Text style={[s.chipText, look === l.id && s.chipTextOn]}>{t(l.label)}</Text>
            </Pressable>
          ))}
        </View>
        {look === 'clear' ? <Text style={s.hint}>{t('Transparent background, to place over a photo or story.')}</Text> : null}
      </ScrollView>
      <View style={s.footer}>
        <View style={s.buttons}>
          <Button
            label={saved === look ? t('Saved') : t('Save')}
            icon={saved === look ? 'check' : 'image-down'}
            variant="secondary"
            size="large"
            disabled={busy}
            onPress={onSave}
            style={s.save}
          />
          <Button label={busy ? t('Preparing…') : t('Share')} icon="share" size="large" disabled={busy} onPress={onShare} style={s.share} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    top: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs, paddingTop: space.s },
    heading: { color: colors.text, fontSize: 22, fontWeight: '800' },
    scroll: { padding: space.l, gap: space.l, alignItems: 'center' },
    preview: { borderRadius: radius.l, overflow: 'hidden' },
    previewClear: { backgroundColor: '#5B6670' },
    chips: { flexDirection: 'row', gap: space.s },
    chip: {
      minHeight: 48,
      paddingHorizontal: space.l,
      borderRadius: 999,
      backgroundColor: colors.surface,
      justifyContent: 'center',
    },
    chipOn: { backgroundColor: colors.fill },
    chipText: { color: colors.text, fontSize: 16, fontWeight: '700' },
    chipTextOn: { color: colors.onFill },
    hint: { color: colors.text2, fontSize: 14, textAlign: 'center' },
    footer: { padding: space.l },
    buttons: { flexDirection: 'row', gap: space.m },
    save: { flex: 1 },
    share: { flex: 1.4 },
  })
);
