// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import { note } from '@/lib/errorLog';
import { useEffectsOff } from '@/lib/effects';
import { useTheme } from '@/lib/theme';
import { randomToast } from '@/lib/toasts';
import { useContentWidth, useWide } from './layout';
import { Shine } from './Shine';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps,
} from 'react-native';


export const useColors = () => useTheme().colors;

type Dialog = { title: string; message: string; confirmLabel?: string; action?: () => unknown; copyable?: boolean };
let openDialog: (d: Dialog) => void = () => {};

export function showError(e: unknown) {
  note('warning', `Shown: ${e instanceof Error ? e.message : String(e)}`, e instanceof Error ? e.stack : undefined);
  openDialog({
    title: t('Hoppla'), message: e instanceof Error ? e.message : String(e), copyable: true,
  });
}

let showNotice: (text: string) => void = () => {};
/** A short note that vanishes by itself: no button, nothing to copy. */
export const notice = (text: string) => showNotice(text);

let showCheer: (icon: string, word?: string) => void = () => {};
/** Says that something was saved: the drink pops up and the phone buzzes. Below it a toast from somewhere in the world, or with `text` a note that says what happened. */
export function celebrate(icon: string, text?: string) {
  navigator.vibrate?.(40);
  showCheer(icon, text ? undefined : randomToast());
  if (text) notice(text);
}

/** A big emoji that pops up in the middle and floats away; nothing with effects switched off. */
function Cheer() {
  const off = useEffectsOff();
  const c = useColors();
  const [shown, setShown] = useState<{ icon: string; word?: string; n: number }>();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    showCheer = (icon, word) => setShown((last) => ({ icon, word, n: (last?.n ?? 0) + 1 }));
  }, []);
  useEffect(() => {
    if (!shown) return;
    progress.setValue(0);
    Animated.timing(progress, { toValue: 1, duration: shown.word ? 2200 : 1200, useNativeDriver: false }).start(({ finished }) => finished && setShown(undefined));
  }, [shown, progress]);
  if (!shown || off) return null;
  return (
    <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', zIndex: 10000, pointerEvents: 'none' }}>
      <Animated.View
        style={{
          alignItems: 'center',
          paddingHorizontal: 16,
          opacity: progress.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 0.3, 1], outputRange: [40, 0, -120] }) },
            { scale: progress.interpolate({ inputRange: [0, 0.2, 0.35, 1], outputRange: [0.3, 1.25, 1, 1] }) },
            { rotate: progress.interpolate({ inputRange: [0, 0.25, 0.4, 0.55, 1], outputRange: ['0deg', '-12deg', '10deg', '0deg', '0deg'] }) },
          ],
        }}>
        <Text style={{ fontSize: 110 }}>{shown.icon}</Text>
        {!!shown.word && (
          <Text style={{ color: c.text, fontSize: 34, fontWeight: '800', textAlign: 'center', textShadowColor: c.bg, textShadowRadius: 12 }}>{shown.word}</Text>
        )}
      </Animated.View>
    </View>
  );
}

/** `label` names what the confirming button does. */
export function confirm(title: string, message: string, label: string, action: () => unknown) {
  openDialog({ title, message, confirmLabel: label, action });
}

/** Something to read and close again. */
export function explain(title: string, message: string) {
  openDialog({ title, message });
}

/** Our own popups instead of the system dialogs; mounted once in the root layout. */
export function DialogHost() {
  const c = useColors();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [note, setNote] = useState<string>();
  useEffect(() => {
    openDialog = setDialog;
    showNotice = setNote;
  }, []);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(undefined), 6000);
    return () => clearTimeout(timer);
  }, [note]);
  const close = () => setDialog(null);
  return (
    <>
    <Cheer />
    {!!note && (
      <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: 100, alignItems: 'center', zIndex: 10000 }}>
        <Text style={{ backgroundColor: c.text, color: c.bg, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, fontSize: 15, overflow: 'hidden', textAlign: 'center' }}>{note}</Text>
      </View>
    )}
    <Modal visible={!!dialog} transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        {/* Swallows taps, so that only the area around the box closes it. */}
        <Pressable style={[styles.dialog, { backgroundColor: c.card }]}>
          <T big>{dialog?.title}</T>
          <Text selectable style={{ color: c.dim, fontSize: 16 }}>{dialog?.message}</Text>
          {dialog?.copyable && <Button title={t('📋 Fehlermeldung kopieren')} secondary onPress={() => Clipboard.setStringAsync(dialog.message)} />}
          {dialog?.action ? (
            <>
              <Button
                title={dialog.confirmLabel!}
                onPress={async () => {
                  const run = dialog.action!;
                  close();
                  await Promise.resolve(run()).catch(showError);
                }}
              />
              <Button title={t('Abbrechen')} secondary onPress={close} />
            </>
          ) : (
            <Button title={t('Alles klar')} onPress={close} />
          )}
        </Pressable>
      </Pressable>
    </Modal>
    </>
  );
}

export function Screen({ children, tight }: { children: ReactNode; /** Closer to the edges, for lists of cards. */ tight?: boolean }) {
  const c = useColors();
  const maxWidth = useContentWidth();
  const wide = useWide();
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.screen, tight && styles.tightScreen, { maxWidth }, wide && { paddingTop: 32 }]} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function T({ children, dim, big }: { children: ReactNode; dim?: boolean; big?: boolean }) {
  const c = useColors();
  return <Text style={[{ color: dim ? c.dim : c.text, fontSize: 16 }, big && styles.big]}>{children}</Text>;
}

export function Card({ children, effect, fill, tight, outline }: { children: ReactNode; tight?: boolean; /** A thin line around it, for a heading to sit on. */ outline?: boolean; effect?: { rarity: number; color: string; scene?: number }; /** Takes the room that is left in a column. */ fill?: boolean }) {
  const { card, dim } = useColors();
  const off = useEffectsOff();
  if (!effect || off) return <View style={[styles.card, tight && styles.tightCard, { backgroundColor: card }, outline && { borderWidth: 1, borderColor: `${dim}66` }, fill && { flex: 1 }]}>{children}</View>;
  return (
    <Shine rarity={effect.rarity} scene={effect.scene} color={effect.color}>
      {/* The colour as a thin wash over the card, so that text stays readable in every theme. */}
      <View style={[styles.card, tight && styles.tightCard, { backgroundColor: card, borderWidth: 2, borderColor: effect.color }]}>
        <View style={{ position: 'absolute', inset: 0, borderRadius: 14, backgroundColor: effect.color, opacity: 0.14, pointerEvents: 'none' }} />
        {children}
      </View>
    </Shine>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

/** One line that scrolls sideways, for long rows of choices. */
export function Strip({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

/** The plus sign, drawn as chunky as an emoji but in the colour of the text, so that it shows on every theme. */
export function Plus({ size = 18, color }: { size?: number; color: string }) {
  const thick = Math.round(size * 0.26);
  const bar = { position: 'absolute' as const, backgroundColor: color, borderRadius: thick };
  return (
    <View style={{ width: size, height: size }}>
      <View style={[bar, { left: 0, right: 0, top: (size - thick) / 2, height: thick }]} />
      <View style={[bar, { top: 0, bottom: 0, left: (size - thick) / 2, width: thick }]} />
    </View>
  );
}

/** Disables itself while the action runs and reports its errors. */
export function Button({ title, onPress, onLongPress, secondary, selected, small, danger, grow }: {
  /** Takes the height of its row, so that buttons side by side are equally tall. */
  grow?: boolean;
  /** Red, for what cannot be undone. */
  danger?: boolean;
  title: string; onPress: () => unknown; onLongPress?: () => unknown; secondary?: boolean; selected?: boolean;
  /** Narrower, for two side by side. */
  small?: boolean;
}) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const filled = !secondary || selected;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: busy, selected }}
      disabled={busy}
      onPress={async () => {
        setBusy(true);
        try {
          await onPress();
        } catch (e) {
          showError(e);
        } finally {
          setBusy(false);
        }
      }}
      onLongPress={onLongPress}
      // A long press on a phone would otherwise select the text.
      {...(onLongPress && { onContextMenu: (e: { preventDefault(): void }) => e.preventDefault() })}
      style={({ pressed }) => [
        styles.button,
        small && { paddingHorizontal: 6 },
        grow && { flexGrow: 1, justifyContent: 'center' },
        { borderColor: danger ? '#dc2626' : c.accent, backgroundColor: danger ? '#dc2626' : filled ? c.accent : 'transparent', opacity: busy || pressed ? 0.6 : 1 },
      ]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {title.startsWith('＋ ') && <Plus size={14} color={danger ? '#fff' : filled ? c.onAccent : c.text} />}
        <Text selectable={!onLongPress} style={{ flexShrink: 1, color: danger ? '#fff' : filled ? c.onAccent : c.text, fontWeight: '600', fontSize: small ? 14 : 16, textAlign: 'center' }}>{title.replace(/^＋ /, '')}</Text>
      </View>
    </Pressable>
  );
}

/** Small action inside a card. With only an icon, `label` is what screen readers say. */
export function Chip({ icon, label, onPress, selected, wide, narrow, color, dim, raised, testID }: {
  testID?: string; icon?: string; label: string; onPress: () => unknown; selected?: boolean; wide?: boolean;
  /** Only as wide as a small sign needs. */
  narrow?: boolean;
  /** A filled button in this colour. */
  color?: string;
  /** Greyed out, though a tap still says why. */
  dim?: boolean;
  /** In the card's colour, to show on the page itself. */
  raised?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={() => Promise.resolve(onPress()).catch(showError)}
      style={({ pressed }) => ({
        flexGrow: wide ? 1 : undefined, flexShrink: wide ? 1 : undefined, flexBasis: wide ? 'auto' : undefined, minWidth: narrow ? 30 : 40, paddingHorizontal: wide ? 2 : narrow ? 4 : 10, minHeight: 36, paddingVertical: 4, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
        backgroundColor: color ?? (selected ? c.accent : raised ? c.card : c.bg), opacity: dim ? 0.3 : pressed ? 0.6 : 1,
      })}>
      {icon === '＋' ? (
        <Plus color={color ? '#fff' : selected ? c.onAccent : c.text} />
      ) : (
        <Text numberOfLines={1} style={{ color: color ? '#fff' : selected ? c.onAccent : c.text, fontSize: 15, fontWeight: '600', textAlign: 'center' }}>{icon ?? label}</Text>
      )}
    </Pressable>
  );
}

export function Input(props: TextInputProps) {
  const c = useColors();
  return (
    <TextInput
      placeholderTextColor={c.dim}
      accessibilityLabel={props.placeholder}
      {...props}
      style={[styles.input, { color: c.text, backgroundColor: c.card, borderWidth: 1, borderColor: `${c.dim}55` }]}
    />
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 12, width: '100%', alignSelf: 'center' },
  tightScreen: { padding: 8, gap: 6 },
  tightCard: { padding: 6, gap: 6 },
  big: { fontSize: 24, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { borderRadius: 24, padding: 22, gap: 14, width: '100%', maxWidth: 420 },
  card: { borderRadius: 16, padding: 14, gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  button: { borderRadius: 999, borderWidth: 2, paddingHorizontal: 18, paddingVertical: 10, alignItems: 'center' },
  input: { borderRadius: 12, padding: 12, fontSize: 16 },
});

/** Explanations hide behind ⓘ at the top right; `beside` shares its line. */
export function Info({ beside, children }: { beside?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>{beside}</View>
        <Chip icon="ⓘ" label={t('Erklärung')} selected={open} onPress={() => setOpen(!open)} />
      </View>
      {open && children}
    </View>
  );
}

/** One block of a settings page: a card with its heading, the explanation behind ⓘ. */
export function Group({ title, info, children }: { title: string; /** One text, or one per paragraph. Required, so that no block goes without. */ info: string | string[]; children: ReactNode }) {
  return (
    <Card>
      <Info beside={<T big>{title}</T>}>{[info].flat().map((text) => <T key={text} dim>{text}</T>)}</Info>
      {children}
    </Card>
  );
}

/** One of a few answers. */
export function Choices<V extends string | number>({ value, options, onChange }: { value: V; options: (readonly [V, string] | (V | string)[])[]; onChange: (value: V) => unknown }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((option) => {
        const [key, label] = option as [V, string];
        return <Chip key={key} label={label} selected={value === key} onPress={() => onChange(key)} />;
      })}
    </View>
  );
}

/** Something that is on or off. */
export function Toggle({ label, on, onPress }: { label: string; on: boolean; onPress: () => unknown }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <T>{label}</T>
      </View>
      <Chip label={on ? t('An') : t('Aus')} selected={on} onPress={onPress} />
    </View>
  );
}

/** Choices side by side in rows of four, all of them in sight. */
export function Grid({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3, rowGap: 6 }}>{children}</View>;
}

/** One choice of a grid: an emoji over its name, drawn like the other chips. */
export function Tile({ icon, label, selected, dim, onPress, onLongPress }: { icon?: string; label: string; selected?: boolean; dim?: boolean; onPress: () => unknown; onLongPress?: () => unknown }) {
  const c = useColors();
  return (
    <View style={{ width: '25%', paddingHorizontal: 3 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={() => Promise.resolve(onPress()).catch(showError)}
        onLongPress={onLongPress}
        // A long press on a phone would otherwise select the text instead of opening the kinds.
        {...{ onContextMenu: (e: { preventDefault(): void }) => e.preventDefault() }}
        style={{ flexGrow: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingVertical: 6, paddingHorizontal: 2, backgroundColor: selected ? c.accent : c.bg, opacity: dim ? 0.4 : 1 }}>
        {icon === '＋' ? (
          // As tall as the emojis beside it.
          <View style={{ height: 27, justifyContent: 'center' }}><Plus color={selected ? c.onAccent : c.text} /></View>
        ) : (
          !!icon && <Text selectable={false} style={{ fontSize: 20 }}>{icon}</Text>
        )}
        <Text selectable={false} numberOfLines={1} style={{ maxWidth: '100%', fontSize: 12, fontWeight: '600', color: selected ? c.onAccent : c.text }}>{label}</Text>
      </Pressable>
    </View>
  );
}

