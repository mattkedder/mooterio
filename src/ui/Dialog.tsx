import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from './components';
import { colors, radius, space, themed } from './theme';
import { t } from '../i18n';

export type DialogButton = {
  text: string;
  onPress?: () => void;
  /** cancel: quiet button, also what Back does. destructive: red. */
  style?: 'default' | 'cancel' | 'destructive';
};

type DialogRequest = { title: string; message?: string; buttons: DialogButton[] };

let listener: ((d: DialogRequest) => void) | null = null;
const queue: DialogRequest[] = [];

/**
 * In-app confirmation dialog that follows the app theme.
 * Same arguments as React Native's Alert.alert; without buttons it shows a single OK.
 */
export function showDialog(title: string, message?: string, buttons?: DialogButton[]) {
  const req = { title, message, buttons: buttons?.length ? buttons : [{ text: t('OK') }] };
  if (listener) listener(req);
  else queue.push(req);
}

const iconFor = (b: DialogButton[]): { name: IconName; color: string } | null => {
  if (b.some((x) => x.style === 'destructive')) return { name: 'triangle-alert', color: colors.error };
  return null;
};

/** Renders dialogs requested with showDialog. Mount once, near the app root. */
export function DialogHost() {
  const s = useS();
  const [items, setItems] = useState<DialogRequest[]>(() => queue.splice(0));

  useEffect(() => {
    listener = (d) => setItems((list) => [...list, d]);
    return () => {
      listener = null;
    };
  }, []);

  const current = items[0];
  const close = (b?: DialogButton) => {
    setItems((list) => list.slice(1));
    // Run after the dialog is gone, so a follow-up dialog or navigation is not blocked.
    if (b?.onPress) setTimeout(b.onPress, 0);
  };

  if (!current) return null;
  const cancel = current.buttons.find((b) => b.style === 'cancel');
  const icon = iconFor(current.buttons);
  // Two short buttons sit side by side; more are stacked full width (easier to hit on a bike).
  const row = current.buttons.length <= 2;
  const ordered = row
    ? [...current.buttons].sort((a, b) => (a.style === 'cancel' ? -1 : b.style === 'cancel' ? 1 : 0))
    : [...current.buttons].sort((a, b) => (a.style === 'cancel' ? 1 : b.style === 'cancel' ? -1 : 0));

  return (
    <Modal transparent visible animationType="fade" statusBarTranslucent onRequestClose={() => close(cancel)}>
      <Pressable style={s.backdrop} onPress={cancel ? () => close(cancel) : undefined} accessible={false}>
        <Pressable style={s.card} onPress={() => {}} accessibilityViewIsModal accessibilityRole="alert">
          {icon ? (
            <View style={[s.iconBox, { backgroundColor: icon.color + '22' }]}>
              <Icon name={icon.name} size={28} color={icon.color} />
            </View>
          ) : null}
          <Text style={s.title}>{current.title}</Text>
          {current.message ? <Text style={s.message}>{current.message}</Text> : null}
          <View style={[s.buttons, row && s.buttonsRow]}>
            {ordered.map((b) => {
              const kind = b.style === 'cancel' ? 'cancel' : b.style === 'destructive' ? 'danger' : 'primary';
              return (
                <Pressable
                  key={b.text}
                  accessibilityRole="button"
                  accessibilityLabel={b.text}
                  onPress={() => close(b)}
                  style={({ pressed }) => [s.button, row && s.buttonFlex, s[kind], pressed && { opacity: 0.6 }]}
                >
                  <Text style={[s.buttonText, s[`${kind}Text`]]} numberOfLines={2}>
                    {b.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const useS = themed(() =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: space.xl },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      borderWidth: 1,
      borderColor: colors.border,
      padding: space.xl,
      gap: space.m,
    },
    iconBox: { alignSelf: 'flex-start', borderRadius: radius.m, padding: space.s },
    title: { color: colors.text, fontSize: 22, fontWeight: '800' },
    message: { color: colors.text2, fontSize: 16, lineHeight: 22 },
    buttons: { gap: space.s, marginTop: space.s },
    buttonsRow: { flexDirection: 'row' },
    button: { minHeight: 52, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.m },
    buttonFlex: { flex: 1 },
    primary: { backgroundColor: colors.fill },
    danger: { backgroundColor: colors.error },
    cancel: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border },
    buttonText: { fontSize: 17, fontWeight: '800', textAlign: 'center' },
    primaryText: { color: colors.onFill },
    dangerText: { color: colors.onError },
    cancelText: { color: colors.text },
  })
);
