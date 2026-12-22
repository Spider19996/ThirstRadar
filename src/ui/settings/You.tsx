// SPDX-License-Identifier: GPL-3.0-or-later
// Your name and picture, body data, drinks and places.
import { t } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api } from '@/data';
import { type Position } from '@/data/types';
import { currentPosition } from '@/lib/device';
import { mapHtml } from '@/lib/mapHtml';
import { BASE_DRINKS } from '@/lib/drinks';
import { getBody, getDrinks, setAbv, getHome, setBody, setHome as storeHome } from '@/lib/prefs';
import { validBody, type Body } from '@/lib/promille';
import { pickAvatar } from '@/lib/pickAvatar';
import { keepPicture, upload } from '@/lib/blossom';
import { useSession } from '@/lib/session';
import { Button, Choices, confirm, Group, Input, T, useColors } from '@/ui';
import { Address, Spots } from '@/ui/Spots';
import { Avatar } from '@/ui/Avatar';
import { Map } from '@/ui/Map';

export function Me() {
  const me = useSession()!;
  const [name, setName] = useState(me.name);
  return (
    <>
      <Group title={t('Profilbild')} info={t('Deine Freunde sehen es neben deinem Namen.')}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Avatar data={me.avatar} big={me.avatarBig} size={96} />
        </View>
        <Button
          title={t('Profilbild wählen')}
          secondary
          onPress={async () => {
            const picture = await pickAvatar();
            if (!picture) return;
            // The large copy is a bonus: without a server that takes it, the small one still goes out.
            const big = picture.big && (await upload(picture.big.bytes, picture.big).catch(() => undefined));
            if (big && picture.big) await keepPicture(big, picture.big.bytes);
            await api.setAvatar(picture.data, big);
          }}
        />
        {me.avatar && <Button title={t('Entfernen')} secondary onPress={() => api.setAvatar(null)} />}
      </Group>
      <Group title={t('Dein Name')} info={t('So heißt du bei deinen Freunden. Sie können dir für sich auch einen Nickname geben.')}>
        <Input placeholder={t('Dein Name')} value={name} onChangeText={setName} maxLength={40} />
        <Button
          title={t('Name speichern')}
          onPress={() => {
            if (!name.trim()) throw new Error(t('Bitte einen Namen eingeben.'));
            return api.saveProfile(name);
          }}
        />
      </Group>
    </>
  );
}

/** Kept on this device only; used for the home badges. */
/** Home is one of your places, only with its own name and a use for the badges. */
export function SpotsAndHome() {
  return (
    <>
      <Home />
      <Spots />
    </>
  );
}

function Home() {
  const [home, setHome] = useState<Position | null>(null);
  const [page, setPage] = useState<string>();
  const save = async (p: Position | null) => {
    await storeHome(p);
    await api.syncSettings();
    setHome(p);
    setPage(undefined);
  };
  useEffect(() => {
    getHome().then(setHome);
  }, []);
  return (
    <Group title={t('Zuhause')} info={home ? t('Gespeichert. Nur deine eigenen Geräte bekommen es.') : t('Noch nicht festgelegt. Nötig für die Zuhause-Abzeichen.')}>
      {home && <Address at={home} />}
      <Button title={t('🏠 Hier ist mein Zuhause')} secondary onPress={async () => save(await currentPosition())} />
      <Button
        title={page ? t('Karte schließen') : t('Auf der Karte wählen')}
        secondary
        onPress={() => setPage(page ? undefined : mapHtml([], home ? { ...home, label: '' } : undefined, { pick: true }))}
      />
      {page && (
        <View style={{ height: 300, borderRadius: 16, overflow: 'hidden' }}>
          <Map html={page} onPick={(p) => confirm(t('Zuhause'), t('Diese Stelle als Zuhause speichern?'), t('Speichern'), () => save(p))} />
        </View>
      )}
      {home && <Button title={t('Zuhause vergessen')} secondary onPress={() => save(null)} />}
    </Group>
  );
}

export function BodyData() {
  const colors = useColors();
  const [form, setForm] = useState<{ sex: Body['sex']; weight: string; height: string; age: string }>({ sex: 'x', weight: '', height: '', age: '' });
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    getBody().then((b) => {
      if (b) setForm({ sex: b.sex, weight: String(Math.round(b.weight)), height: String(Math.round(b.height)), age: String(Math.round(b.age)) });
      setSaved(!!b);
    });
  }, []);
  // A native list to pick from; phones show it as a wheel or a popup.
  const field = (key: 'weight' | 'height' | 'age', label: string, from: number, to: number) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <T>{label}</T>
      </View>
      <select
        aria-label={label}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        style={{ width: 100, fontSize: 16, padding: 12, borderRadius: 12, border: 0, background: colors.bg, color: colors.text }}>
        <option value="">–</option>
        {Array.from({ length: to - from + 1 }, (_, i) => (
          <option key={i} value={from + i}>{from + i}</option>
        ))}
      </select>
    </View>
  );
  return (
    <>
      <Group title={t('Deine Angaben')} info={t('Nur für die Promille-Schätzung. Nur deine eigenen Geräte bekommen die Angaben, verschlüsselt.')}>
      <Choices value={form.sex} options={[['m', t('Männlich')], ['f', t('Weiblich')], ['x', t('Keine Angabe')]]} onChange={(sex) => setForm({ ...form, sex })} />
      {field('weight', t('Gewicht in kg'), 30, 300)}
      {field('height', t('Größe in cm'), 120, 230)}
      {field('age', t('Alter in Jahren'), 16, 110)}
      <Button
        title={t('Speichern')}
        onPress={async () => {
          const num = (v: string) => Number(v.replace(',', '.'));
          const body = { sex: form.sex, weight: num(form.weight), height: num(form.height), age: num(form.age) };
          if (!validBody(body)) throw new Error(t('Bitte Gewicht (30–300 kg), Größe (120–230 cm) und Alter (ab 16) prüfen.'));
          await setBody(body);
          await api.syncSettings();
          setSaved(true);
        }}
      />
      {saved && (
        <Button
          title={t('Angaben löschen')}
          secondary
          onPress={async () => {
            await setBody(null);
            await api.syncSettings();
            setForm({ sex: 'x', weight: '', height: '', age: '' });
            setSaved(false);
          }}
        />
      )}
      </Group>
    </>
  );
}

/** The alcohol content of each drink, for the blood alcohol estimate. */
export function DrinkStrength() {
  const colors = useColors();
  const [abvs, setAbvs] = useState<Record<string, string>>({});
  useEffect(() => {
    getDrinks().then((all) => setAbvs(Object.fromEntries(all.filter((d) => d.abv > 0 || BASE_DRINKS.some((b) => b.name === d.name && b.abv > 0)).map((d) => [d.name, String(d.abv)]))));
  }, []);
  return (
    <Group title={t('Alkoholgehalt')} info={t('Wie viel Alkohol in % steckt in deinen Getränken? Nur für die Promille-Schätzung.')}>
      {Object.entries(abvs).map(([name, value]) => (
        <View key={name} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T>{t(name)}</T>
          </View>
          <select
            aria-label={t(name)}
            value={value}
            onChange={async (e) => {
              setAbvs({ ...abvs, [name]: e.target.value });
              await setAbv(name, Number(e.target.value));
              api.syncSettings().catch(console.warn);
            }}
            style={{ width: 110, fontSize: 16, padding: 12, borderRadius: 12, border: 0, background: colors.bg, color: colors.text }}>
            {[...new Set([...Array.from({ length: 96 }, (_, i) => (i + 1) / 2).concat(Array.from({ length: 48 }, (_, i) => 49 + i)), Number(value)])]
              .sort((a, b) => a - b)
              .map((v) => (
                <option key={v} value={v}>{`${v.toLocaleString()} %`}</option>
              ))}
          </select>
        </View>
      ))}
    </Group>
  );
}
