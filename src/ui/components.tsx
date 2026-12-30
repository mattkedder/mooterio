import {
  ArchiveArrowUp,
  ArchiveRestore,
  ArrowLeft,
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  CornerUpLeft,
  Maximize2,
  SunMoon,
  Share2,
  ImageDown,
  Trophy,
  Sprout,
  CalendarDays,
  Repeat,
  HeartPulse,
  Mountain,
  Compass,
  Grid3x3,
  Minimize2,
  Minus,
  Scan,
  CornerUpRight,
  FileUp,
  MapPin,
  Navigation,
  Plus,
  Route,
  TriangleAlert,
  Undo2,
  Battery,
  BatteryFull,
  BatteryWarning,
  Bike,
  ChartColumn,
  Check,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Database,
  Download,
  EllipsisVertical,
  ExternalLink,
  Flag,
  Flame,
  Gauge,
  Info,
  Languages,
  Locate,
  LocateFixed,
  LocateOff,
  Lock,
  LockOpen,
  Pause,
  Play,
  Ruler,
  Scale,
  Settings,
  Timer,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { BrandLogo, type Brand } from './BrandLogo';
import { colors, radius, space, themed } from './theme';

/** App icon names → Lucide icons. Add new icons here. */
const ICONS = {
  'arrow-back': ArrowLeft,
  languages: Languages,
  'battery-std': Battery,
  'battery-full': BatteryFull,
  'battery-alert': BatteryWarning,
  'directions-bike': Bike,
  stats: ChartColumn,
  check: Check,
  'chevron-right': ChevronRight,
  'error-outline': CircleAlert,
  'check-circle': CircleCheck,
  storage: Database,
  backup: ArchiveArrowUp,
  restore: ArchiveRestore,
  'file-download': Download,
  'more-vert': EllipsisVertical,
  'open-in-new': ExternalLink,
  flag: Flag,
  'local-fire-department': Flame,
  speed: Gauge,
  'info-outline': Info,
  'gps-not-fixed': Locate,
  'gps-fixed': LocateFixed,
  'gps-off': LocateOff,
  lock: Lock,
  'lock-open': LockOpen,
  pause: Pause,
  'play-arrow': Play,
  straighten: Ruler,
  'monitor-weight': Scale,
  settings: Settings,
  timer: Timer,
  'delete-outline': Trash2,
  'trending-down': TrendingDown,
  'trending-up': TrendingUp,
  upload: Upload,
  close: X,
  'arrow-up': ArrowUp,
  'arrow-up-left': ArrowUpLeft,
  'arrow-up-right': ArrowUpRight,
  'corner-up-left': CornerUpLeft,
  'corner-up-right': CornerUpRight,
  'file-up': FileUp,
  'map-pin': MapPin,
  navigation: Navigation,
  plus: Plus,
  route: Route,
  'triangle-alert': TriangleAlert,
  'undo-2': Undo2,
  maximize: Maximize2,
  theme: SunMoon,
  share: Share2,
  'image-down': ImageDown,
  trophy: Trophy,
  sprout: Sprout,
  calendar: CalendarDays,
  repeat: Repeat,
  'heart-pulse': HeartPulse,
  mountain: Mountain,
  explore: Compass,
  grid: Grid3x3,
  minimize: Minimize2,
  minus: Minus,
  'fit-all': Scan,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

/** Icons drawn filled (play/pause read better solid on big buttons). */
const FILLED: ReadonlySet<IconName> = new Set<IconName>(['play-arrow', 'pause', 'flag']);
export type Tone = 'good' | 'warning' | 'error' | 'muted';

export const toneColor = (tone?: Tone) =>
  tone === 'good' ? colors.primary : tone === 'warning' ? colors.warning : tone === 'error' ? colors.error : colors.text2;

export function Icon({ name, size = 24, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  const Glyph = ICONS[name];
  return <Glyph size={size} color={color} strokeWidth={2.25} fill={FILLED.has(name) ? color : 'none'} />;
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'danger';
  size?: 'normal' | 'large';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, icon, variant = 'primary', size = 'normal', disabled, style }: ButtonProps) {
  const styles = useStyles();
  const fg = variant === 'primary' ? colors.onFill : variant === 'danger' ? colors.error : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        size === 'large' && styles.buttonLarge,
        variant === 'primary' ? styles.primary : variant === 'danger' ? styles.danger : styles.secondary,
        (pressed || disabled) && { opacity: 0.6 },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={size === 'large' ? 30 : 22} color={fg} /> : null}
      <Text style={[styles.buttonText, size === 'large' && styles.buttonTextLarge, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

/** Square icon-only button next to a large button (e.g. lock, finish). */
export function SquareButton({
  icon,
  label,
  onPress,
  onPressIn,
  onPressOut,
  color = colors.text,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  onPressIn?: () => void;
  onPressOut?: () => void;
  color?: string;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={({ pressed }) => [styles.square, pressed && { opacity: 0.6 }]}
    >
      <Icon name={icon} size={30} color={color} />
    </Pressable>
  );
}

/** Round icon-only button for headers. */
export function IconButton({
  icon,
  label,
  onPress,
  color = colors.text,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
}) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]}
    >
      <Icon name={icon} color={color} />
    </Pressable>
  );
}

export function Card({ children, tone, style }: { children: ReactNode; tone?: Tone; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return <View style={[styles.card, tone && tone !== 'good' && { borderColor: toneColor(tone) }, style]}>{children}</View>;
}

/** Dot + short text, e.g. "● GPS Ready". */
export function StatusPill({ tone, text, accessibilityLabel }: { tone: Tone; text: string; accessibilityLabel?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.pill} accessible accessibilityLabel={accessibilityLabel ?? text}>
      <View style={[styles.dot, { backgroundColor: toneColor(tone) }]} />
      <Text style={styles.pillText}>{text}</Text>
    </View>
  );
}

/** Boxed metric: big value first, small label underneath. */
export function Metric({ label, value, unit }: { label: string; value: string; unit?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.metric} accessible accessibilityLabel={`${label}: ${value} ${unit ?? ''}`}>
      <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
        {unit ? <Text style={styles.metricUnit}> {unit}</Text> : null}
      </Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

/** Unboxed metric for inline rows (summary). */
export function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value} ${unit ?? ''}`}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
        {unit ? <Text style={styles.statUnit}> {unit}</Text> : null}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/** One card holding several rows separated by dividers. */
export function ListGroup({ children, tone }: { children: ReactNode; tone?: Tone }) {
  const styles = useStyles();
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.group, tone && tone !== 'good' && { borderColor: toneColor(tone) }]}>
      {items.map((child, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={styles.divider} /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

/** Icon · label · value · ›  (chevron only when tappable). */
export function ListItem({
  icon,
  label,
  value,
  tone,
  valueTone,
  onPress,
  logo,
}: {
  icon: IconName;
  label: string;
  /** Shows a partner logo in place of the icon and label (label stays for screen readers). */
  logo?: Brand;
  value?: string;
  /** Colours the icon (and label for errors). */
  tone?: Tone;
  valueTone?: Tone;
  onPress?: () => void;
}) {
  const styles = useStyles();
  // Icon on a small rounded tile: soft green, or a tint of the tone colour.
  const iconColor = tone ? toneColor(tone) : colors.onSoft;
  const tileColor = tone ? toneColor(tone) + '22' : colors.soft;
  const content = (
    <>
      {logo ? (
        <View style={styles.itemLabel}>
          <BrandLogo brand={logo} height={22} />
        </View>
      ) : (
        <>
          <View style={[styles.itemIcon, { backgroundColor: tileColor }]}>
            <Icon name={icon} size={20} color={iconColor} />
          </View>
          <Text style={[styles.itemLabel, tone === 'error' && { color: colors.error }]} numberOfLines={1}>
            {label}
          </Text>
        </>
      )}
      {value ? (
        <Text style={[styles.itemValue, valueTone && { color: toneColor(valueTone) }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {onPress ? <Icon name="chevron-right" size={20} color={colors.text2} /> : null}
    </>
  );
  const label11y = value ? `${label}: ${value}` : label;
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label11y}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.border }]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={styles.item} accessible accessibilityLabel={label11y}>
      {content}
    </View>
  );
}

export function Title({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <Text style={styles.title}>{children}</Text>;
}

export function Body({ children, style }: { children: ReactNode; style?: object }) {
  const styles = useStyles();
  return <Text style={[styles.body, style]}>{children}</Text>;
}

export function SectionLabel({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <Text style={styles.section}>{children}</Text>;
}

const useStyles = themed(() =>
  StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: radius.m,
    paddingHorizontal: space.l,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
  },
  buttonLarge: { minHeight: 64, borderRadius: radius.l },
  primary: { backgroundColor: colors.fill },
  secondary: { borderWidth: 1.5, borderColor: colors.primary },
  danger: { borderWidth: 1.5, borderColor: colors.error },
  buttonText: { fontSize: 17, fontWeight: '700' },
  buttonTextLarge: { fontSize: 22, fontWeight: '800' },
  square: {
    width: 64,
    height: 64,
    borderRadius: radius.l,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButton: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  // Borderless surfaces; the border only shows when a tone (warning, error) colours it.
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.l,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: space.l,
    gap: space.m,
  },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  pillText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  metric: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.l,
    paddingVertical: space.m,
    paddingHorizontal: space.l,
  },
  metricValue: { color: colors.text, fontSize: 30, fontWeight: '800', fontStyle: 'italic', fontVariant: ['tabular-nums'] },
  metricUnit: { fontSize: 16, fontWeight: '700', fontStyle: 'normal' },
  metricLabel: { color: colors.text2, fontSize: 13, fontWeight: '600', marginTop: 2 },
  stat: { flex: 1 },
  statValue: { color: colors.text, fontSize: 22, fontWeight: '800', fontStyle: 'italic', fontVariant: ['tabular-nums'] },
  statUnit: { fontSize: 13, fontWeight: '700', fontStyle: 'normal' },
  statLabel: { color: colors.text2, fontSize: 13, fontWeight: '500', marginTop: 2 },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.l,
    borderWidth: 1,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 62 },
  itemIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 56, paddingHorizontal: space.l },
  itemLabel: { color: colors.text, fontSize: 16, fontWeight: '500', flex: 1 },
  itemValue: { color: colors.text2, fontSize: 14, fontWeight: '600', maxWidth: '50%' },
  title: { color: colors.text, fontSize: 28, fontWeight: '800' },
  body: { color: colors.text2, fontSize: 15, lineHeight: 22 },
  section: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: space.m },
})
);
