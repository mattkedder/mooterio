import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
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

/**
 * Short branded intro shown over the app right after the native splash:
 * the wheel spins once, then everything fades out. Total ≈ 1.2 s.
 */
export function Intro({ onDone }: { onDone: () => void }) {
  const s = useS();
  const [spin] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  const [done, setDone] = useState(false);

  useEffect(() => {
    Animated.sequence([
      Animated.timing(spin, { toValue: 1, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(fade, { toValue: 0, duration: 350, useNativeDriver: true }),
    ]).start(() => {
      setDone(true);
      onDone();
    });
  }, [spin, fade, onDone]);

  if (done) return null;
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.intro, { opacity: fade }]} pointerEvents="none">
      <View style={s.center}>
        <Animated.Image source={LOGO} style={[s.logo, { transform: [{ rotate }] }]} />
        <Wordmark size={40} />
      </View>
    </Animated.View>
  );
}

const useS = themed(() =>
  StyleSheet.create({
  word: { color: colors.text, fontWeight: '900', fontStyle: 'italic' },
  intro: { backgroundColor: darkPalette.bg, alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  center: { alignItems: 'center', gap: 8 },
  logo: { width: 200, height: 200 },
})
);
