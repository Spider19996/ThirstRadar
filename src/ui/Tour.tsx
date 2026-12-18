// SPDX-License-Identifier: GPL-3.0-or-later
// A guided tour through the whole app, page by page; each page's part starts the first time it is open. It points at a control and waits
// until the user taps it, so people learn by doing. Progress stays on this device (see lib/tour.ts).
import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Text, View, useWindowDimensions } from 'react-native';

import { t } from '@/lib/i18n';
import { closeTourMenus, finishPage, setTourOff, useSubpage, useTour } from '@/lib/tour';
import { setView } from '@/lib/views';
import { Button, useColors } from '.';
import { useWide } from './layout';

/** A step with a `target` marks it; with `look` it only points at it, and tapping it does not move on. */
type Step = { text: string; target?: string; look?: boolean };

// Keep this in step with the app: every new page or feature needs its steps here (and in lib/en.ts),
// and a changed control needs its step reworded. A key is the page, plus `#view` for a view of its own.
/** The tour runs through the app in this order; when a page is done it opens the next one that is not. */
const ORDER = ['/', '/#plans', '/map', '/friends', '/friends#add', '/history', '/history#Karte', '/history#Rangliste', '/history#Abzeichen', '/profile'];
const VIEW_PAGE: Record<string, [page: string, first: string]> = { '/': ['now', 'now'], '/friends': ['friends', 'list'], '/history': ['history', 'Verlauf'] };
const open = (key: string) => {
  const [path, sub] = key.split('#');
  router.navigate(path as Href);
  const view = VIEW_PAGE[path];
  if (view) setView(view[0], sub ?? view[1]);
};

const PAGES: Record<string, Step[]> = {
  '/': [
    { text: 'Willkommen bei DurstRadar! Hier siehst du, welche Freunde gerade etwas trinken und wo. Wenn du selbst etwas trinkst, sagst du ganz unten Bescheid.' },
    { text: 'Der breite Knopf unten sagt deinen Freunden Bescheid. Sie sehen dann ein paar Stunden lang dein Getränk und deinen Ort.', target: 'tour-checkin', look: true },
    { text: 'Tippe auf den Pfeil: Dort wählst du ein anderes Getränk, die Größe und den Ort.', target: 'tour-more' },
    { text: 'Tippe auf das Gesicht: Du zeigst deinen Freunden, wie es dir gerade geht.', target: 'tour-mood' },
    { text: 'Sind Freunde unterwegs, erscheinen sie hier als Karten. Du kannst „Prost“ sagen oder fragen, ob du mitkommen darfst.', target: 'tour-tab-now-now', look: true },
    { text: 'Tippe auf „Verabredungen“: Dort planst du etwas mit Uhrzeit.', target: 'tour-tab-now-plans' },
  ],
  '/#plans': [
    { text: 'Hier planst du etwas mit Uhrzeit, zum Beispiel Grillen. Deine Freunde bekommen eine Benachrichtigung.', target: 'tour-tab-now-plans', look: true },
    { text: 'Bei jeder Verabredung antwortest du mit „Ich komme“, „Vielleicht“ oder „Nein“. Eine Stunde vorher bekommst du eine Erinnerung, wenn du zugesagt hast.', target: 'tour-rsvp', look: true },
    { text: 'Mit „In Kalender eintragen“ übernimmst du eine Verabredung in deinen Kalender.', target: 'tour-cal', look: true },
    { text: 'Tippe auf das ➕, um die erste Verabredung anzulegen.', target: 'tour-plan-add', look: true },
  ],
  '/map': [
    { text: 'Auf der Karte siehst du, wo deine Freunde gerade sind. Tippe auf einen Pin, um dich hinführen zu lassen.' },
    { text: 'Nur wer beim Bescheidsagen einen Ort mitschickt, erscheint hier. Mit den Schaltern oben rechts wechselst du zwischen Karte, Satellit und Gelände.' },
  ],
  '/friends': [
    { text: 'Das ist deine Freundesliste. Hier siehst du auch Anfragen, die du annehmen musst, bevor ihr euch seht.', target: 'tour-tab-friends-list', look: true },
    { text: 'Bei jedem Freund kannst du „Tadeln“, wenn er sein Getränk vergessen hat. Unter ⋯ gibst du ihm einen Spitznamen, hinterlegst seine Handynummer für WhatsApp oder entfernst ihn.', target: 'tour-scold', look: true },
    { text: 'Tippe auf „Freund hinzufügen“, um jemanden einzuladen.', target: 'tour-tab-friends-add' },
  ],
  '/friends#add': [
    { text: 'So werdet ihr Freunde: Du zeigst deinen QR-Code oder schickst den Link, oder du scannst den Code deines Freundes. Er muss die Anfrage dann noch annehmen.', target: 'tour-qr', look: true },
    { text: 'Du brauchst dafür keine Telefonnummer und kein Konto bei uns. Wenn der Code nicht mehr gelten soll, erzeugst du mit „Neuer Code“ einen neuen.', target: 'tour-newcode', look: true },
  ],
  '/history': [
    { text: 'Das Logbuch ist dein Tagebuch: Jeder Check-in wird mit Zeit und Ort gespeichert. Vergessenes trägst du mit „Nachtragen“ nach.', target: 'tour-entry', look: true },
    { text: 'Dein Verlauf wird verschlüsselt gesichert. Deine Freunde sehen ihn nur, wenn du es unter Profil → Privatsphäre erlaubst.' },
    { text: 'Tippe auf 📍 Karte: Dort siehst du alle Einträge mit Ort auf der Karte.', target: 'tour-tab-history-Karte' },
  ],
  '/history#Karte': [
    { text: 'Hier siehst du alle Einträge mit Ort auf der Karte. Tippe auf einen Pin, um dich hinführen zu lassen.' },
  ],
  '/history#Rangliste': [
    { text: 'Die Rangliste zeigt, mit wem du wie oft unterwegs warst. Gezählt wird das Zusammensein, nicht die Menge.', target: 'tour-tab-history-Rangliste', look: true },
    { text: 'Tippe auf den Trichter: Dort wechselst du die Rangliste und den Zeitraum.', target: 'tour-filter' },
  ],
  '/history#Abzeichen': [
    { text: 'Abzeichen gibt es fürs Zusammensein und für Abwechslung, nicht für die Menge. Eines kannst du am Namen tragen.', target: 'tour-tab-history-Abzeichen', look: true },
    { text: 'Die Farbe zeigt, wie schwer ein Abzeichen ist. Mit 📌 pinnst du eines an, das du erreichen willst.' },
    { text: 'Tippe in die Suche: Du findest jedes Abzeichen nach Name oder Ziel.', target: 'tour-badge-search', look: true },
  ],
  '/profile': [
    { text: 'Hier stellst du alles ein: Name und Bild, Farben, Benachrichtigungen und mehr.', target: 'tour-profile-card', look: true },
    { text: 'Sichere unter „Konto und Sicherung“ deinen Schlüssel. Ohne ihn ist dein Konto bei einem neuen Handy weg.', target: 'tour-menu-account', look: true },
    { text: 'Unter „Privatsphäre“ bestimmst du, wie lange Freunde deinen Check-in sehen und ob sie deinen Verlauf sehen dürfen.', target: 'tour-menu-privacy', look: true },
    { text: 'Unter „Körperdaten“ kannst du eine Promille-Schätzung einschalten. Sie bleibt privat und ist nur grob.', target: 'tour-menu-body', look: true },
    { text: 'Das Tutorial kannst du unter „Darstellung“ ausschalten oder neu starten. Es erscheint einmal pro Konto, auf allen deinen Geräten.', target: 'tour-menu-look', look: true },
  ],
};

/** A red frame that slowly fades in and out. */
function Blink({ rect }: { rect: DOMRect }) {
  const [fade] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(fade, { toValue: 0.15, duration: 900, useNativeDriver: false }),
      Animated.timing(fade, { toValue: 1, duration: 900, useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [fade]);
  return (
    <Animated.View pointerEvents="none" style={{ opacity: fade, position: 'absolute', left: rect.x - 6, top: rect.y - 6, width: rect.width + 12, height: rect.height + 12, borderRadius: 16, borderWidth: 4, borderColor: '#ef4444' }} />
  );
}

export function Tour() {
  const path = usePathname();
  const sub = useSubpage();
  const page = sub ? `${path}#${sub}` : path;
  const tour = useTour();
  const colors = useColors();
  const { height } = useWindowDimensions();
  // Wide screens have the page list on the left; the note stays over the content.
  const wide = useWide();
  // The step belongs to the page it was reached on, so a new page starts at its first.
  const [at, setAt] = useState({ page, index: 0 });
  const index = at.page === page ? at.index : 0;
  const setIndex = (i: number) => setAt({ page, index: i });
  const [found, setRect] = useState<DOMRect | null>(null);
  const [boxH, setBoxH] = useState(180);
  const steps = PAGES[page];
  const active = !!tour && !tour.off && !!steps && !tour.done.includes(page);
  const step = active ? steps[Math.min(index, steps.length - 1)] : undefined;

  const next = () => {
    if (!steps) return;
    if (index + 1 < steps.length) return setIndex(index + 1);
    finishPage(page);
    const to = ORDER.slice(ORDER.indexOf(page) + 1).find((k) => !tour?.done.includes(k));
    if (to) open(to);
  };

  // Follows the control, which may appear late or move.
  useEffect(() => {
    if (!step?.target) return;
    const find = () => document.querySelector(`[data-testid="${step.target}"]`)?.getBoundingClientRect() ?? null;
    const measure = () => setRect((old) => {
      const now = find();
      return old && now && old.x === now.x && old.y === now.y && old.width === now.width && old.height === now.height ? old : now;
    });
    // A control outside the screen is scrolled into view first.
    const first = setTimeout(() => {
      const el = document.querySelector(`[data-testid="${step.target}"]`);
      const r = el?.getBoundingClientRect();
      if (el && r && (r.top < 60 || r.bottom > window.innerHeight - 60)) el.scrollIntoView({ block: 'center' });
      measure();
    }, 0);
    const timer = setInterval(measure, 250);
    // A tap on the control, which still does what it normally does, moves on.
    const tapped = (e: Event) => {
      const el = document.querySelector(`[data-testid="${step.target}"]`);
      if (!step.look && el && e.target instanceof Node && el.contains(e.target)) setTimeout(next, 0);
    };
    document.addEventListener('click', tapped, true);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener('click', tapped, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step?.target, index, page]);

  if (!step) return null;
  const rect = step.target ? found : null;
  // The box goes on the side of the control with more room, so that it never covers what blinks.
  const roomBelow = rect ? height - (rect.y + rect.height) : 0;
  const roomAbove = rect ? rect.y : 0;
  const below = rect ? roomBelow >= roomAbove : false;
  const place = !rect
    ? { top: 70 }
    : below
      ? { top: Math.min(rect.y + rect.height + 18, Math.max(0, height - boxH - 8)) }
      : { top: Math.max(8, rect.y - boxH - 18) };
  const last = index + 1 >= steps.length;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', inset: 0, zIndex: 9000 }}>
      {rect && <Blink rect={rect} />}
      <View
        accessibilityRole="alert"
        onLayout={(e) => setBoxH(e.nativeEvent.layout.height)}
        style={[{ position: 'absolute', left: wide ? 236 : 12, right: 12, maxWidth: 480, gap: 10, borderRadius: 20, padding: 16, backgroundColor: colors.card, borderWidth: 2, borderColor: colors.accent, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12 }, place]}>
        <Text style={{ color: colors.dim, fontSize: 12, fontWeight: '700' }}>{`${t('Tutorial')} · ${index + 1}/${steps.length}`}</Text>
        <Text style={{ color: colors.text, fontSize: 16 }}>{t(step.text)}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button small title={t('Tutorial beenden')} secondary onPress={() => (closeTourMenus(), setTourOff(true))} />
          </View>
          {/* Always there: if the control cannot be found, or somebody prefers to skip it, the tour goes on. */}
          <View style={{ flex: 1 }}>
            <Button small title={last ? t('Fertig') : step.target && !step.look ? t('Überspringen') : t('Weiter')} onPress={() => (closeTourMenus(), next())} />
          </View>
        </View>
      </View>
    </View>
  );
}
