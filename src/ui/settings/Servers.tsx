// SPDX-License-Identifier: GPL-3.0-or-later
// What the pages about relays and picture servers share: a line, and swapping them for everybody.
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { adminKey, changeRelays, keepAdminKey } from '@/data/relayChoice';
import { MIN_RELAYS, type Change } from '@/data/relays';
import { t } from '@/lib/i18n';
import { Button, Chip, confirm, Group, Input, notice, T, useColors } from '@/ui';

export const RED = '#ef4444';
export const GREEN = '#22c55e';
export const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** What it is on the left, how it stands on the right. */
export function Line({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={{ color: c.dim, fontSize: 14, flexShrink: 1 }}>{label}</Text>
      <Text style={{ color: bad ? RED : c.text, fontSize: 14, fontWeight: '600', textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

/** One relay or picture server: whether it answers, and the details on tapping. */
export function Server({ name, about, down, asked, state, first, children }: { name: string; about: string; down: boolean; asked: boolean; state: string; first: boolean; children: ReactNode }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: c.bg }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: down ? RED : asked ? GREEN : c.dim }} />
        <View style={{ flex: 1 }}>
          <T>{name}</T>
          <Text style={{ color: c.dim, fontSize: 13 }}>{about}</Text>
        </View>
        <Text style={{ color: down ? RED : c.dim, fontSize: 14 }}>{state}</Text>
        <Text style={{ color: c.dim, fontSize: 16 }}>{open ? '▴' : '▾'}</Text>
      </Pressable>
      {open && <View style={{ gap: 6, paddingLeft: 20, paddingBottom: 12 }}>{children}</View>}
    </View>
  );
}

/** Those that are marked to step in, in their order. */
export const Next = ({ names }: { names: string[] }) => <Line label={t('Vorgemerkt als Ersatz')} value={names.length ? names.join(', ') : '–'} />;

type Chosen = { use: string[]; next: string[] };

/** Changes the servers for everybody who uses the app. Needs the operator's key, which stays on this device. */
export function Swap({ info, known, places, now, probe, change, add, example, onKey }: {
  info: string[];
  known: string[];
  places: Record<string, string>;
  now: Chosen;
  /** How long it takes to answer, or nothing. */
  probe: (name: string) => Promise<number | undefined>;
  change: (chosen: Chosen) => Change;
  /** Checks an address typed in and gives the name to list it by. */
  add: (typed: string) => Promise<string>;
  /** What to type there. */
  example: string;
  onKey: (has: boolean) => void;
}) {
  const c = useColors();
  const [key, setKey] = useState(() => adminKey());
  const [typed, setTyped] = useState('');
  const [use, setUse] = useState(now.use);
  const [next, setNext] = useState(now.next);
  const [own, setOwn] = useState<string[]>([]);
  const [ms, setMs] = useState<Record<string, number | undefined>>({});
  const all = [...new Set([...known, ...own])];
  const names = known.join();
  useEffect(() => {
    if (!key) return;
    let gone = false;
    // One after the other, so that they do not slow each other down.
    (async () => {
      for (const name of names.split(',')) {
        const n = await probe(name);
        if (gone) return;
        setMs((before) => ({ ...before, [name]: n }));
      }
    })();
    return () => { gone = true; };
  }, [key, names, probe]);
  if (!key)
    return (
      <Group title={t('Für alle austauschen')} info={info}>
        <Input value={typed} onChangeText={setTyped} placeholder={t('Admin-Schlüssel (nsec1…)')} secureTextEntry autoCapitalize="none" autoCorrect={false} />
        <Button title={t('Freischalten')} secondary onPress={() => {
          const good = adminKey(typed);
          if (!good) throw new Error(t('Das ist nicht der Admin-Schlüssel.'));
          keepAdminKey(typed);
          setTyped('');
          setKey(good);
          onKey(true);
        }} />
      </Group>
    );
  const added = use.filter((name) => !now.use.includes(name));
  const removed = now.use.filter((name) => !use.includes(name));
  const reserved = next.join() !== now.next.join();
  const changed = added.length + removed.length > 0 || reserved;
  const toggleUse = (name: string) => {
    if (!use.includes(name)) {
      setUse([...use, name]);
      setNext(next.filter((other) => other !== name));
    } else if (use.length > MIN_RELAYS) setUse(use.filter((other) => other !== name));
    else notice(t('Zwei müssen bleiben. Nimm erst ein anderes dazu.'));
  };
  const toggleNext = (name: string) => {
    if (next.includes(name)) return setNext(next.filter((other) => other !== name));
    if (use.includes(name) && use.length <= MIN_RELAYS) return notice(t('Zwei müssen bleiben. Nimm erst ein anderes dazu.'));
    setUse(use.filter((other) => other !== name));
    setNext([...next, name]);
  };
  const summary = [...added.map((name) => `＋ ${name}`), ...removed.map((name) => `− ${name}`), ...(reserved ? [`${t('Vorgemerkt als Ersatz')}: ${next.join(', ') || '–'}`] : [])];
  return (
    <Group title={t('Für alle austauschen')} info={info}>
      <View>
        {all.map((name, i) => {
          const asked = name in ms;
          const place = next.indexOf(name) + 1;
          return (
            <View key={name} style={{ gap: 8, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.bg }}>
              <View>
                <T dim={!use.includes(name) && !place}>{name}</T>
                <Text style={{ color: asked && ms[name] === undefined ? RED : c.dim, fontSize: 13 }}>
                  {`${t(places[name] ?? 'Standort unbekannt')} · ${!asked ? '…' : ms[name] === undefined ? t('Nicht erreichbar') : t('{n} ms', { n: ms[name]! })}`}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label={use.includes(name) ? t('In Benutzung') : t('Benutzen')} selected={use.includes(name)} onPress={() => toggleUse(name)} />
                <Chip label={place ? t('Vorgemerkt: {n}.', { n: place }) : t('Vormerken')} selected={!!place} onPress={() => toggleNext(name)} />
              </View>
            </View>
          );
        })}
      </View>
      <Input value={typed} onChangeText={setTyped} placeholder={example} autoCapitalize="none" autoCorrect={false} />
      <Button title={t('Prüfen und hinzufügen')} secondary onPress={async () => {
        const name = await add(typed);
        const n = await probe(name);
        setMs((before) => ({ ...before, [name]: n }));
        setOwn((before) => [...before, name]);
        setTyped('');
        notice(t('Es funktioniert. Wähle oben, ob es benutzt oder vorgemerkt wird.'));
      }} />
      {changed ? (
        <>
          {summary.map((line) => <T key={line}>{line}</T>)}
          <Button title={t('Für alle übernehmen')} onPress={() => {
            if (use.filter((name) => ms[name] !== undefined).length < MIN_RELAYS) throw new Error(t('Von deiner Auswahl sind gerade keine zwei erreichbar.'));
            confirm(t('Für alle ändern?'), [...summary, '', t('Das gilt für alle, die die App benutzen. Du kannst es jederzeit wieder ändern.')].join('\n'), t('Für alle übernehmen'), async () => {
              if (!(await changeRelays(change({ use, next }), key))) throw new Error(t('Kein Briefkasten erreichbar. Bist du online?'));
              location.reload();
            });
          }} />
          <Button title={t('Verwerfen')} secondary onPress={() => { setUse(now.use); setNext(now.next); }} />
        </>
      ) : (
        <Button title={t('Bei allen kopieren')} secondary onPress={() =>
          confirm(t('Bei allen kopieren?'), t('Jede App vergleicht beim nächsten Öffnen ihre Nachrichten auf allen Relays und ihre eigenen Bilder auf allen Bildservern und kopiert, was einem fehlt. Das geht im Hintergrund und braucht bei jedem etwas Datenvolumen.'), t('Bei allen kopieren'), async () => {
            if (!(await changeRelays({ copyAt: Date.now() }, key))) throw new Error(t('Kein Briefkasten erreichbar. Bist du online?'));
            notice(t('Abgeschickt. Jede App macht es, sobald sie geöffnet wird.'));
          })
        } />
      )}
      <Button title={t('Admin-Schlüssel von diesem Gerät entfernen')} secondary onPress={() => { keepAdminKey(); setKey(undefined); setUse(now.use); setNext(now.next); onKey(false); }} />
    </Group>
  );
}
