import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { currentReport } from '../report/lastRun';
import { Body, Button, Card, Title } from '../ui/components';
import { showDialog } from '../ui/Dialog';
import { colors, space, themed } from '../ui/theme';
import { t } from '../i18n';

/** Shows exactly what a problem report contains; the user sends it themselves. */
export default function ReportScreen() {
  const s = useS();
  const [report] = useState(currentReport);
  return (
    <SafeAreaView style={s.root}>
      <ScrollView contentContainerStyle={s.scroll}>
        <Title>{t('Report a problem')}</Title>
        <Body>
          {t('Share this text with @dangkwe on Threads, and add what you were doing. It has no rides or locations, and nothing is sent until you share it.')}
        </Body>
        <Card>
          <Text style={s.report} selectable>
            {report}
          </Text>
        </Card>
      </ScrollView>
      <View style={s.footer}>
        <Button
          label={t('Share report')}
          icon="share"
          size="large"
          onPress={() => Share.share({ message: report }).catch((e) => showDialog(t('Could not share the report'), String(e)))}
        />
        <Button label={t('Close')} variant="secondary" onPress={() => router.back()} />
      </View>
    </SafeAreaView>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    scroll: { padding: space.l, gap: space.l, paddingTop: space.xl },
    report: { color: colors.text, fontSize: 12, lineHeight: 18, fontFamily: 'monospace' },
    footer: { padding: space.l, gap: space.m },
  })
);
