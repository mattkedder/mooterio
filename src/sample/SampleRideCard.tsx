import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { ListGroup, ListItem } from '../ui/components';
import { distanceUnit, distanceValue } from '../ui/format';
import { themed } from '../ui/theme';
import { SAMPLE_ID, SAMPLE_RIDE } from './sampleRide';
import { t } from '../i18n';

/** Opens the sample ride. Shown only while there are no real rides. */
export function SampleRideCard({ units }: { units: Parameters<typeof distanceUnit>[0] }) {
  const s = useS();
  return (
    <View style={s.root}>
      <ListGroup>
        <ListItem
          icon="directions-bike"
          label={t('Sample ride')}
          value={`${distanceValue(SAMPLE_RIDE.distanceM, units)} ${distanceUnit(units)}`}
          onPress={() => router.push(`/summary/${SAMPLE_ID}`)}
        />
      </ListGroup>
    </View>
  );
}

const useS = themed(() => StyleSheet.create({ root: { alignSelf: 'stretch' } }));
