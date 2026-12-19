// SPDX-License-Identifier: GPL-3.0-or-later
// Pictures of friends and of you, newest first. A picture is uploaded in full size to Blossom servers
// (lib/blossom.ts); friends get its address and keep a copy on their device.
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/data';
import type { Post } from '@/data/types';
import { forgetPicture, keepPicture, upload } from '@/lib/blossom';
import { locale, t } from '@/lib/i18n';
import { useData } from '@/lib/useData';
import { Avatar } from './Avatar';
import { Photo, savePicture } from './Photo';
import { Button, Card, Chip, confirm, Input, showError, T, useColors } from '.';

/** The longer side of a posted picture: as sharp as a phone screen can show, and still quick to load. */
const MAX_SIDE = 2048;
const load = () => api.feed();
const when = (at: number) => new Date(at).toLocaleString(locale(), { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** A picture from the device, made smaller if it is larger than needed and re-encoded, which drops its metadata. */
async function shrink(uri: string) {
  const image = await new Promise<HTMLImageElement>((done, fail) => {
    const img = new window.Image();
    img.onload = () => done(img);
    img.onerror = () => fail(new Error(t('Das Bild konnte nicht gelesen werden.')));
    img.src = uri;
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
  if (!blob) throw new Error(t('Das Bild konnte nicht gelesen werden.'));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height, preview: URL.createObjectURL(blob) };
}

export function Feed() {
  const [posts, reload] = useData<Post[]>(load, []);
  const [draft, setDraft] = useState<Awaited<ReturnType<typeof shrink>>>();
  const [caption, setCaption] = useState('');
  const [width, setWidth] = useState(0);

  const choose = async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (picked.canceled) return;
    setDraft(await shrink(picked.assets[0].uri));
    setCaption('');
  };
  const send = async () => {
    if (!draft) return;
    const picture = await upload(draft.bytes, draft).catch(() => {
      throw new Error(t('Das Bild konnte nicht hochgeladen werden. Bist du online?'));
    });
    await keepPicture(picture, draft.bytes);
    await api.post(picture, caption);
    URL.revokeObjectURL(draft.preview);
    setDraft(undefined);
    await reload();
  };

  return (
    <View style={{ gap: 12 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <T big>{t('🖼️ Bilder')}</T>
        </View>
        {!draft && <Chip testID="tour-post" icon="📷＋" label={t('Bild posten')} onPress={() => choose().catch(showError)} />}
      </View>
      {draft && (
        <Card>
          <img src={draft.preview} alt="" style={{ width: '100%', borderRadius: 12 }} />
          <Input placeholder={t('Was gibt es zu sehen? (freiwillig)')} value={caption} onChangeText={setCaption} maxLength={300} />
          <Button title={t('📷 An alle Freunde posten')} onPress={send} />
          <Button title={t('Abbrechen')} secondary onPress={() => (URL.revokeObjectURL(draft.preview), setDraft(undefined))} />
        </Card>
      )}
      {posts.length === 0 && !draft && <T dim>{t('Noch keine Bilder. Zeig deinen Freunden, wo du gerade bist!')}</T>}
      {width > 0 && posts.map((p) => <Entry key={p.key} post={p} width={width - 28} reload={reload} />)}
    </View>
  );
}

function Entry({ post, width, reload }: { post: Post; width: number; reload: () => unknown }) {
  const colors = useColors();
  const [big, setBig] = useState(false);
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar data={post.avatar} size={32} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: '700' }}>{post.mine ? t('Du') : post.name}</Text>
          <Text style={{ color: colors.dim, fontSize: 12 }}>{when(post.at)}</Text>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Bild vergrößern')} onPress={() => setBig(!big)}>
        {/* Tall pictures are cut down to a square until tapped. */}
        <View style={{ maxHeight: big ? undefined : width * 1.25, overflow: 'hidden', borderRadius: 12 }}>
          <Photo picture={post.picture} width={width} />
        </View>
      </Pressable>
      {post.caption && <Text style={{ color: colors.text, fontSize: 16 }}>{post.caption}</Text>}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip icon="⬇️" label={t('Speichern')} onPress={() => savePicture(post.picture, `durstradar-${post.id}`).catch(showError)} />
        {post.mine && (
          <Chip
            icon="🗑️"
            label={t('Löschen')}
            onPress={() =>
              confirm(t('Bild löschen?'), t('Es verschwindet auch bei deinen Freunden.'), t('Löschen'), async () => {
                await api.deletePost(post.key);
                await forgetPicture(post.picture.x);
                await reload();
              })
            }
          />
        )}
      </View>
    </Card>
  );
}
