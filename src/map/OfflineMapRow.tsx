import { StyleSheet, Text, View } from 'react-native';
import { ListGroup, ListItem } from '../ui/components';
import { showDialog } from '../ui/Dialog';
import { colors, themed } from '../ui/theme';
import { useOfflineMap } from './offlineMaps';
import { t } from '../i18n';

const mb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1e6))} MB`;

/** "Download map" for a saved route, so its streets show without signal. */
export function OfflineMapRow({ routeId, points }: { routeId: number; points: { lat: number; lon: number }[] }) {
  const s = useS();
  const { state, download, remove } = useOfflineMap(routeId, points);
  const { phase, percent, parts, partsDone, bytes, error } = state;
  if (phase === 'loading') return null;

  const nextPart = t('{n} of {total}', { n: Math.min(partsDone + 1, parts), total: parts });
  const askRemove = () =>
    showDialog(phase === 'done' ? t('Map saved') : t('Map download'), t('The streets around this route are stored on this phone.'), [
      { text: phase === 'done' ? t('Remove map') : t('Cancel download'), style: 'destructive', onPress: () => remove().catch(() => {}) },
      { text: t('Keep'), style: 'cancel' },
    ]);

  return (
    <View style={s.root}>
      <ListGroup>
        {phase === 'done' ? (
          <ListItem icon="check-circle" label={t('Map saved')} value={mb(bytes)} onPress={askRemove} />
        ) : phase === 'downloading' ? (
          <ListItem icon="file-download" label={parts > 1 ? t('Saving {part}', { part: nextPart }) : t('Saving map')} value={`${percent}%`} onPress={askRemove} />
        ) : (
          <ListItem
            icon="file-download"
            label={phase === 'partial' ? t('Continue download') : t('Download map')}
            value={parts > 1 ? nextPart : undefined}
            onPress={() => download().catch(() => {})}
          />
        )}
      </ListGroup>
      {phase === 'downloading' ? (
        <View style={s.track}>
          <View style={[s.bar, { width: `${percent}%` }]} />
        </View>
      ) : null}
      {error ? (
        <Text style={s.hint}>{error === 'size' ? t('This area is too large to save.') : t('Waiting for internet…')}</Text>
      ) : null}
    </View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { gap: 8 },
    track: { height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
    bar: { height: 4, borderRadius: 2, backgroundColor: colors.primary },
    hint: { color: colors.text2, fontSize: 13 },
  })
);
