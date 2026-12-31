import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { muterXml, TILE } from '../explore/muter';
import { colors } from './theme';

type Props = {
  level: number;
  size: number;
  /** Not earned yet: a grey silhouette. */
  locked?: boolean;
  /** One short bounce when it appears (a new level). Otherwise it stays still, to save battery. */
  bounce?: boolean;
};

/** Si Muter in his tile. Decorative: the level is always written next to him. */
export function Muter({ level, size, locked, bounce }: Props) {
  const xml = useMemo(() => muterXml(level, locked ? '#7C858E' : undefined), [level, locked]);
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!bounce) return;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((reduce) => {
        if (cancelled || reduce) return;
        scale.setValue(0.6);
        Animated.spring(scale, { toValue: 1, friction: 3, tension: 90, useNativeDriver: true }).start();
      });
    return () => {
      cancelled = true;
      scale.stopAnimation();
    };
  }, [bounce, scale]);
  return (
    <View
      style={{ width: size, height: size, borderRadius: size * 0.22, overflow: 'hidden', backgroundColor: locked ? colors.border : TILE }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={{ transform: [{ scale }], opacity: locked ? 0.6 : 1 }}>
        <SvgXml xml={xml} width={size} height={size} />
      </Animated.View>
    </View>
  );
}
