import { useEffect, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text } from 'react-native';
import { colors, themed, darkPalette } from './theme';

const LOGO = require('../../assets/logo.png');

/** The "mooterio." wordmark used in screen headers. */
export function Wordmark({ size = 30 }: { size?: number }) {
  const s = useS();
  return (
    <Text style={[s.word, { fontSize: size }]} accessibilityRole="header" accessibilityLabel="Mooterio">
      mooterio<Text style={{ color: colors.primary }}>.</Text>
    </Text>
  );
}

/** Infinity mark size: must match the native splash (app.json imageWidth) so nothing jumps. */
const MARK_W = 168;
const MARK_H = (MARK_W * 508) / 1024;
const LOGO_GREEN = '#94D206';

/**
 * Short branded intro right after the native splash. The infinity mark stays exactly where
 * the splash drew it, "mooterio." fades in below, then everything fades out. Total ≈ 1.2 s.
 */
export function Intro({ onDone }: { onDone: () => void }) {
  const s = useS();
  const [word] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  const [done, setDone] = useState(false);

  useEffect(() => {
    Animated.sequence([
      Animated.timing(word, { toValue: 1, duration: 380, delay: 80, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.delay(420),
      Animated.timing(fade, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start(() => {
      setDone(true);
      onDone();
    });
  }, [word, fade, onDone]);

  if (done) return null;
  const rise = word.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.intro, { opacity: fade }]} pointerEvents="none">
      <Image source={LOGO} style={s.logo} accessibilityLabel="Mooterio" />
      <Animated.View style={[s.wordWrap, { opacity: word, transform: [{ translateY: rise }] }]}>
        <Text style={s.introWord}>
          mooterio<Text style={{ color: LOGO_GREEN }}>.</Text>
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  word: { color: colors.text, fontWeight: '900', fontStyle: 'italic' },
  intro: { backgroundColor: darkPalette.bg, alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  logo: { width: MARK_W, height: MARK_H },
  wordWrap: { position: 'absolute', top: '50%', marginTop: MARK_H / 2 + 22, left: 0, right: 0, alignItems: 'center' },
  introWord: { color: darkPalette.text, fontSize: 40, fontWeight: '900', fontStyle: 'italic' },
})
);
