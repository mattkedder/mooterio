import { Image } from 'react-native';

const LOGOS = {
  strava: { src: require('../../assets/brands/strava-logo.webp'), ratio: 960 / 203, label: 'Strava' },
  komoot: { src: require('../../assets/brands/komoot-logo.webp'), ratio: 965 / 258, label: 'Komoot' },
} as const;

export type Brand = keyof typeof LOGOS;

/** Partner logo, shown unaltered at a given height. */
export function BrandLogo({ brand, height = 20 }: { brand: Brand; height?: number }) {
  const l = LOGOS[brand];
  return <Image source={l.src} style={{ height, width: height * l.ratio }} resizeMode="contain" accessibilityLabel={l.label} />;
}
