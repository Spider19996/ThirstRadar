// SPDX-License-Identifier: GPL-3.0-or-later
import { t } from '@/lib/i18n';
import * as Linking from 'expo-linking';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Share, Text, View, useWindowDimensions } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { api } from '@/data';
import { useSession } from '@/lib/session';
import { Button, Card, Chip, confirm, Input, showError, T, useColors } from '.';
import { useWide } from './layout';
import { Scanner } from './Scanner';

/** Everything for connecting with somebody: scan or type their code, or show your own. */
/** With `fill` the page does not scroll: everything else keeps its size and the code takes what is left. */
export function Invite({ onSent, fill }: { onSent: () => unknown; fill?: boolean }) {
  const me = useSession()!;
  const colors = useColors();
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [short, setShort] = useState('');
  const [info, setInfo] = useState(false);
  // As large as the screen allows without scrolling: what is around the code takes about 350 px, and on a phone
  // the header and the page bar another 160.
  const { width, height } = useWindowDimensions();
  const wide = useWide();
  const [slot, setSlot] = useState<{ w: number; h: number }>();
  const qr = fill && slot ? Math.round(Math.max(96, Math.min(300, slot.w - 20, slot.h - 20))) : Math.round(Math.max(96, Math.min(240, height - (wide ? 350 : 510), width - 120)));
  // A new code after each request, or a new one asked for, has to be published again.
  useEffect(() => {
    api.shareCode().then(setShort).catch(showError);
  }, [me.friendCode]);
  // With a published web app every link goes there, so iPhones can use it too.
  const web = process.env.EXPO_PUBLIC_WEB_URL;
  const link = web ? `${web}/add/${me.friendCode}` : Linking.createURL(`add/${me.friendCode}`);
  const message = () =>
    [
      t('Werde mein Freund bei DurstRadar!'),
      t('In der App: Freunde → Freund hinzufügen → Code {code}', { code: short }),
      web ? t('Noch keine App? {url}', { url: web }) : '',
    ].filter(Boolean).join('\n');
  const send = async (value: string) => {
    await api.requestFriend(value);
    setCode('');
    await onSent();
  };

  return (
    <>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button small grow title={scanning ? t('Abbrechen') : t('📷 Code scannen')} onPress={() => setScanning(!scanning)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button small grow title={t('Einfügen und senden')} secondary onPress={async () => send(await Clipboard.getStringAsync())} />
        </View>
      </View>
      {scanning && (
        <Scanner
          onCode={(value) => {
            setScanning(false);
            send(value).catch(showError);
          }}
        />
      )}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Input placeholder={t('Code deines Freundes')} value={code} onChangeText={setCode} autoCapitalize="none" />
        </View>
        <View style={{ flexShrink: 0 }}>
          <Button small title={t('Anfrage senden')} secondary onPress={() => send(code)} />
        </View>
      </View>

      <Card fill={fill}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flexShrink: 1 }}>
            <T big>{t('Dein Einladungscode')}</T>
          </View>
          <Chip icon="ⓘ" label={t('Erklärung')} selected={info} onPress={() => setInfo(!info)} />
        </View>
        {info && (
          <T dim>
            {t('So werdet ihr Freunde: Dein Freund öffnet in der App „Freunde“, dann „Freund hinzufügen“, und tippt deinen Code ein oder scannt den QR-Code. Du bekommst eine Anfrage und nimmst sie unter „Freunde“ an. Erst dann seht ihr euch gegenseitig. Über „Einladung teilen“ schickst du Code und Link zum Beispiel per WhatsApp.')}
            {` ${me.keepCode ? t('Dein Code bleibt gültig, bis du einen neuen erzeugst.') : t('Er gilt für eine Anfrage, danach entsteht ein neuer.')}`}
          </T>
        )}
        <Text selectable style={{ color: colors.text, fontSize: 28, fontWeight: '700', letterSpacing: 3, textAlign: 'center' }}>{short || '…'}</Text>
        <View
          testID="tour-qr"
          style={fill ? { flex: 1, minHeight: 116 } : undefined}
          onLayout={fill ? (e) => setSlot({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }) : undefined}>
          {/* Placed on top of the slot, so that the code's own size does not decide how big the slot is. */}
          <View style={fill ? { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' } : { alignSelf: 'center' }}>
            <View style={{ backgroundColor: '#fff', padding: 10 }}>
              <QRCode value={link} size={qr} />
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {!!short && (
            <View style={{ flex: 1 }}>
              <Button small grow title={t('Einladung teilen')} onPress={() => ('share' in navigator ? Share.share({ message: message() }) : Clipboard.setStringAsync(message()))} />
            </View>
          )}
          {!!short && (
            <View style={{ flex: 1 }}>
              <Button small grow title={t('Code kopieren')} secondary onPress={() => Clipboard.setStringAsync(short)} />
            </View>
          )}
          <View testID="tour-newcode" style={{ flex: 1 }}>
            <Button
              small
              grow
              title={t('Neuer Code')}
              secondary
              onPress={() => confirm(t('Neuer Code?'), t('Der alte Einladungscode gilt dann nicht mehr.'), t('Neuen Code erzeugen'), () => api.renewCode())}
            />
          </View>
        </View>
      </Card>
    </>
  );
}
