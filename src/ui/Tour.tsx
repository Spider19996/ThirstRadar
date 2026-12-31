// SPDX-License-Identifier: GPL-3.0-or-later
// A guided tour through the whole app, page by page; each page's part starts the first time it is open. It points at a control and waits
// until the user taps it, so people learn by doing. Progress stays on this device (see lib/tour.ts).
import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Text, View, useWindowDimensions } from 'react-native';

import { t } from '@/lib/i18n';
import { closeTourMenus, finishPage, setTourOff, useSubpage, useTour, useTourEpoch } from '@/lib/tour';
import { Button, useColors } from '.';
import { useWide } from './layout';

/** A step with a `target` marks it; with `look` it only points at it, and tapping it does not move on. */
type Step = { text: string; target?: string; look?: boolean };

// Keep this in step with the app: every new page or feature needs its steps here (and in lib/en.ts),
// and a changed control needs its step reworded. A key is the page, plus `#view` for a view of its own.
const PAGES: Record<string, Step[]> = {
  '/': [
    { text: 'Willkommen bei DurstRadar! Hier siehst du, welche Freunde gerade etwas trinken und wo. Wenn du selbst etwas trinkst, sagst du ganz unten Bescheid.' },
    { text: 'Der breite Knopf unten sagt deinen Freunden Bescheid. Sie sehen dann ein paar Stunden lang dein Getränk und deinen Ort. Zur Bestätigung springt dein Getränk kurz auf.', target: 'tour-checkin', look: true },
    { text: 'Tippe auf den Pfeil: Dort wählst du ein anderes Getränk, die Größe und den Ort.', target: 'tour-more' },
    { text: 'Oben wählst du Getränk und Größe, darunter den Ort. Mit „Weiter“ geht die Auswahl wieder zu.' },
    { text: 'Tippe auf das Gesicht: Du zeigst deinen Freunden, wie es dir gerade geht.', target: 'tour-mood' },
    { text: 'Sind Freunde unterwegs, erscheinen sie hier als Karten. Du kannst „Prost“ sagen (mit dem Pfeil daneben auch mit einem anderen Emoji) oder fragen, ob du mitkommen darfst. Deine eigene Runde schickst du mit „Status teilen“ weiter. Wer zusammen unterwegs ist, hat dafür gemeinsame Buttons für alle. Für die Abzeichen zählt ihr erst als zusammen, wenn beide am selben Ort ein Getränk eingetragen haben.', target: 'tour-tab-now-now', look: true },
    { text: 'Tippe auf „Verabredungen“: Dort planst du etwas mit Uhrzeit.', target: 'tour-tab-now-plans' },
  ],
  '/#plans': [
    { text: 'Hier planst du etwas mit Uhrzeit, zum Beispiel Grillen. Deine Freunde bekommen eine Benachrichtigung.', target: 'tour-tab-now-plans', look: true },
    { text: 'Bei jeder Verabredung antwortest du mit „Komme“, „Vielleicht“ oder „Nein“. Eine Stunde vorher bekommst du eine Erinnerung, wenn du zugesagt hast, und eine Nachricht, falls abgesagt wird.', target: 'tour-rsvp', look: true },
    { text: 'Mit „In Kalender eintragen“ übernimmst du eine Verabredung in deinen Kalender. Deine eigenen kannst du ändern oder absagen.', target: 'tour-cal', look: true },
    { text: 'Tippe auf das ＋, um die erste Verabredung anzulegen.', target: 'tour-plan-add', look: true },
    { text: 'Tippe auf „Bilder“: Dort teilst du Fotos mit deinen Freunden.', target: 'tour-tab-now-feed' },
  ],
  '/#feed': [
    { text: 'Hier siehst du die Bilder deiner Freunde, das neueste oben. Jedes Bild bleibt auf deinem Handy, mit ⬇️ speicherst du es in deine Fotos.', target: 'tour-tab-now-feed', look: true },
    { text: 'Mit dem ＋ teilst du ein Foto in voller Größe mit allen Freunden. Es wird im Hintergrund hochgeladen. Deine eigenen Bilder kannst du wieder löschen.', target: 'tour-post', look: true },
    { text: 'Tippe auf „Karte“: Dort siehst du, wo deine Freunde gerade sind.', target: 'tour-page-map' },
  ],
  '/map': [
    { text: 'Auf der Karte siehst du, wo deine Freunde gerade sind. Tippe auf einen Pin, um dich hinführen zu lassen. Ist niemand unterwegs, siehst du deine eigenen Orte.' },
    { text: 'Nur wer beim Bescheidsagen einen Ort mitschickt, erscheint hier. Mit den Schaltern oben rechts wechselst du zwischen Karte, Satellit und Gelände.' },
    { text: 'Der Knopf 📍 oben links blendet dein Zuhause und deine eigenen Orte ein oder aus, nur du siehst sie. Im Menü oben rechts schaltest du alles einzeln: wer unterwegs ist, Namen, deinen Standort und deine Orte.' },
    { text: 'Tippe auf „Freunde“: Dort verwaltest du deine Freunde.', target: 'tour-page-friends' },
  ],
  '/friends': [
    { text: 'Das ist deine Freundesliste. Hier siehst du auch Anfragen, die du annehmen musst, bevor ihr euch seht.', target: 'tour-tab-friends-list', look: true },
    { text: 'Bei jedem Freund kannst du „Tadeln“ und einen Grund wählen, etwa weil er zu spät ist oder sein Getränk vergessen hat. Unter ⋯ siehst du seinen Verlauf und mit wem er unterwegs war, gibst ihm einen Spitznamen, hinterlegst seine Handynummer für WhatsApp oder entfernst ihn. Ist er ohne ein Wort abgehauen, meldest du das dort mit „Zimmermann gemacht“: Alle sehen es unter „Gerade unterwegs“.', target: 'tour-scold', look: true },
    { text: 'Tippe auf „Freund hinzufügen“, um jemanden einzuladen.', target: 'tour-tab-friends-add' },
  ],
  '/friends#add': [
    { text: 'So werdet ihr Freunde: Du zeigst deinen QR-Code oder schickst den Link, oder du scannst den Code deines Freundes. Er muss die Anfrage dann noch annehmen.', target: 'tour-qr', look: true },
    { text: 'Du brauchst dafür keine Telefonnummer und kein Konto bei uns. Wenn der Code nicht mehr gelten soll, erzeugst du mit „Neuer Code“ einen neuen.', target: 'tour-newcode', look: true },
    { text: 'Tippe auf „Logbuch“: Dort steht, was du erlebt hast.', target: 'tour-page-history' },
  ],
  '/history': [
    { text: 'Das Logbuch ist dein Tagebuch: Jeder Check-in wird mit Zeit und Ort gespeichert. Vergessenes trägst du mit dem ＋ nach.', target: 'tour-entry', look: true },
    { text: 'Dein Verlauf wird verschlüsselt gesichert. Deine Freunde sehen ihn nur, wenn du es unter Profil → Privatsphäre erlaubst.' },
    { text: 'Tippe auf 📍 Karte: Dort siehst du alle Einträge mit Ort auf der Karte.', target: 'tour-tab-history-Karte' },
  ],
  '/history#Karte': [
    { text: 'Hier siehst du alle Einträge mit Ort auf der Karte. Tippe auf einen Pin, um zu sehen, was du dort hattest, oder dich hinführen zu lassen. Oben wählst du den Zeitraum.' },
    { text: 'Tippe auf 🏆 Rangliste: Dort siehst du, mit wem du wie oft unterwegs warst.', target: 'tour-tab-history-Rangliste' },
  ],
  '/history#Rangliste': [
    { text: 'Die Rangliste zeigt, mit wem du wie oft unterwegs warst. Gezählt wird das Zusammensein, nicht die Menge.', target: 'tour-tab-history-Rangliste', look: true },
    { text: 'Tippe oben auf den Knopf: Dort wechselst du die Rangliste. Darunter wählst du den Zeitraum.', target: 'tour-filter', look: true },
    { text: 'Tippe auf 🏅 Abzeichen: Dort sammelst du Abzeichen.', target: 'tour-tab-history-Abzeichen' },
  ],
  '/history#Abzeichen': [
    { text: 'Abzeichen gibt es fürs Zusammensein und für Abwechslung, nicht für die Menge. Eines kannst du am Namen tragen. Auch den Namen einer früheren Stufe; Farbe und Animation wählst du getrennt aus allem, was du bei diesem Abzeichen erreicht hast.', target: 'tour-tab-history-Abzeichen', look: true },
    { text: 'Die Farbe zeigt, wie schwer ein Abzeichen ist. Mit 📌 pinnst du eines an, das du erreichen willst. Gleichartige teilen sich eine Karte mit dem nächsten, das du erreichen kannst.' },
    { text: 'Mit 💎 Punkten veredelst du das getragene Abzeichen bis Orange. Punkte gibt jedes erspielte Abzeichen, seltene geben mehr. Mit der Zeit ⏳ kommen die Farben auch von allein, beim getragenen Abzeichen dreimal so schnell.' },
    { text: 'Tippe in die Suche: Du findest jedes Abzeichen nach Name oder Ziel.', target: 'tour-badge-search', look: true },
    { text: 'Tippe auf den Trichter: Dort blendest du alle Abzeichen aus, die du noch nicht hast, oder sortierst die erhaltenen. Die Taste daneben zeigt sie als Liste. Ein Tipp auf den Zähler zeigt alle deine Abzeichen.', target: 'tour-badge-filter', look: true },
    { text: 'Tippe auf „Profil“: Dort stellst du alles ein.', target: 'tour-page-profile' },
  ],
  '/profile': [
    { text: 'Hier stellst du alles ein: Name und Bild, Farben, Benachrichtigungen und mehr.', target: 'tour-profile-card', look: true },
    { text: 'Sichere unter „Sicherung“ deinen Schlüssel. Ohne ihn ist dein Konto bei einem neuen Handy weg.', target: 'tour-menu-backup', look: true },
    { text: 'Unter „Privatsphäre“ bestimmst du, wie lange Freunde deinen Check-in sehen und ob sie deinen Verlauf sehen dürfen.', target: 'tour-menu-privacy', look: true },
    { text: 'Unter „Benachrichtigungen“ schaltest du jede einzeln ein oder aus, für alle oder nur für einen Freund.', target: 'tour-menu-notify', look: true },
    { text: 'Unter „Körperdaten“ kannst du eine Promille-Schätzung einschalten. Sie bleibt privat und ist nur grob. Auf der Übersicht steht der Wert unten im Tab „Promille“, dort siehst du auch den Verlauf als Kurve.', target: 'tour-menu-body', look: true },
    { text: 'Das Tutorial kannst du unter „Sprache und Tutorial“ ausschalten oder neu starten. Es erscheint einmal pro Konto, auf allen deinen Geräten.', target: 'tour-menu-lang', look: true },
  ],
};

/** The control with this test ID that can be seen: pages left behind stay mounted, hidden, with the same IDs. */
const visible = (id: string) =>
  [...document.querySelectorAll(`[data-testid="${id}"]`)].find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }) ?? null;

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
  const epoch = useTourEpoch();
  const [at, setAt] = useState({ page, index: 0, epoch });
  const index = at.page === page && at.epoch === epoch ? at.index : 0;
  const setIndex = (i: number) => setAt({ page, index: i, epoch });
  const [found, setRect] = useState<DOMRect | null>(null);
  // The control to tap has not been there for a while: then the note's own button leads on, or nobody could.
  const [missing, setMissing] = useState(false);
  const [boxH, setBoxH] = useState(180);
  // The note goes where nothing is: the middle of a gap between the texts and buttons, if one is big enough.
  const [gap, setGap] = useState<number | null>(null);
  const steps = PAGES[page];
  const active = !!tour && !tour.off && !!steps && !tour.done.includes(page);
  const step = active ? steps[Math.min(index, steps.length - 1)] : undefined;

  const next = () => {
    if (!steps) return;
    if (index + 1 >= steps.length) finishPage(page);
    else setIndex(index + 1);
  };

  useEffect(() => {
    if (!step) return;
    const find = () => {
      const spans: [number, number][] = [];
      document.querySelectorAll('div, span, svg, img, input, textarea').forEach((el) => {
        if (el.closest('[role="alert"]')) return;
        const leaf = !el.firstElementChild && (el.textContent ?? '').trim() !== '';
        if (!leaf && !['svg', 'img', 'input', 'textarea'].includes(el.tagName.toLowerCase())) return;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight) spans.push([Math.max(0, r.top), Math.min(window.innerHeight, r.bottom)]);
      });
      spans.sort((a, b) => a[0] - b[0]);
      const gaps: { top: number; size: number }[] = [];
      let edge = 56;
      for (const [top, bottom] of [...spans, [window.innerHeight - 56, window.innerHeight] as [number, number]]) {
        if (top - edge >= boxH + 24) gaps.push({ top: edge, size: top - edge });
        edge = Math.max(edge, bottom);
      }
      // Without a control the widest gap; with one, the gap closest to it.
      const aim = step.target && found ? found.y + found.height / 2 : null;
      const best = gaps.sort((x, y) => (aim === null ? y.size - x.size : Math.abs(x.top + x.size / 2 - aim) - Math.abs(y.top + y.size / 2 - aim)))[0];
      setGap(best ? best.top + (best.size - boxH) / 2 : null);
    };
    const timers = [setTimeout(find, 300), setTimeout(find, 1200)];
    return () => timers.forEach(clearTimeout);
  }, [step, page, boxH, found]);

  // While the tour talks, only the note and the marked control react: nobody gets lost in another tab.
  // A step that only points at something (`look`) has nothing to tap but the note.
  useEffect(() => {
    if (!step) return;
    const guard = (e: Event) => {
      const el = e.target;
      if (!(el instanceof Element)) return;
      const target = !step.look && step.target ? visible(step.target) : null;
      if (el.closest('[role="alert"], [role="dialog"], [aria-modal="true"]') || (target && target.contains(el))) return;
      e.stopPropagation();
      e.preventDefault();
    };
    // Only the click: every button acts on it. Holding back touches too kept iPhones from making a click
    // out of a tap at all, even on the note's own buttons, and the tour could not be left.
    const kinds = ['click'];
    kinds.forEach((k) => document.addEventListener(k, guard, true));
    return () => kinds.forEach((k) => document.removeEventListener(k, guard, true));
  }, [step]);

  // Follows the control, which may appear late or move.
  useEffect(() => {
    if (!step?.target) return;
    const find = () => visible(step.target ?? '')?.getBoundingClientRect() ?? null;
    let misses = 0;
    const measure = () => {
      const now = find();
      misses = now ? 0 : misses + 1;
      setMissing(misses >= 8);
      setRect((old) => (old && now && old.x === now.x && old.y === now.y && old.width === now.width && old.height === now.height ? old : now));
    };
    // A control outside the screen is scrolled into view first.
    const first = setTimeout(() => {
      const el = visible(step.target ?? '');
      const r = el?.getBoundingClientRect();
      if (el && r && (r.top < 60 || r.bottom > window.innerHeight - 60)) el.scrollIntoView({ block: 'center' });
      measure();
    }, 0);
    const timer = setInterval(measure, 250);
    // A tap on the control, which still does what it normally does, moves on.
    const tapped = (e: Event) => {
      const el = visible(step.target ?? '');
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
  const place = gap !== null
    ? { top: gap }
    : !rect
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
          {/* A step that asks for a tap cannot be skipped as long as the control is there: it has to be tapped, or the tour ended. */}
          {/* The other half stays empty then, so that "end" is always the same size. */}
          <View style={{ flex: 1 }}>
            {(!step.target || step.look || missing) && <Button small title={last ? t('Fertig') : t('Weiter')} onPress={() => (closeTourMenus(), next())} />}
          </View>
        </View>
      </View>
    </View>
  );
}
