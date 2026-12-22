// SPDX-License-Identifier: GPL-3.0-or-later
// Pictures of friends and of you, newest first. A picture is uploaded in full size to Blossom servers
// (lib/blossom.ts); friends get its address and keep a copy on their device.
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/data';
import type { Post } from '@/data/types';
import { forgetPicture } from '@/lib/blossom';
import { t } from '@/lib/i18n';
import { dateTime } from '@/lib/dates';
import { useSession } from '@/lib/session';
import { discardUpload, queueUpload, retryUpload, uploadBytes, useUploads, type Upload } from '@/lib/uploads';
import { useData } from '@/lib/useData';
import { Avatar } from './Avatar';
import { Loading, useLooking } from './Loading';
import { Photo, savePicture } from './Photo';
import { Button, Card, Chip, confirm, Input, showError, T, useColors } from '.';

/** The longer side of a posted picture: as sharp as a phone screen can show, and still quick to load. */
const MAX_SIDE = 2048;
const load = () => api.feed();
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
  const looking = useLooking();
  const [draft, setDraft] = useState<Awaited<ReturnType<typeof shrink>>>();
  const [caption, setCaption] = useState('');
  const [width, setWidth] = useState(0);

  const choose = async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (picked.canceled) return;
    setDraft(await shrink(picked.assets[0].uri));
    setCaption('');
  };
  const owner = useSession()!.id;
  const waiting = useUploads().filter((u) => u.owner === owner);
  // One less on the way: it is a post now.
  useEffect(() => {
    void reload();
  }, [waiting.length, reload]);
  const send = async () => {
    if (!draft) return;
    await queueUpload(owner, draft.bytes, draft, caption);
    URL.revokeObjectURL(draft.preview);
    setDraft(undefined);
  };

  return (
    <View style={{ gap: 12 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <T big>{t('🖼️ Bilder')}</T>
        </View>
        {!draft && <Chip testID="tour-post" icon="＋" label={t('Bild posten')} onPress={() => choose().catch(showError)} />}
      </View>
      {draft && (
        <Card>
          <img src={draft.preview} alt="" style={{ width: '100%', borderRadius: 12 }} />
          <Input placeholder={t('Was gibt es zu sehen? (freiwillig)')} value={caption} onChangeText={setCaption} maxLength={300} />
          <Button title={t('📷 An alle Freunde posten')} onPress={send} />
          <Button title={t('Abbrechen')} secondary onPress={() => (URL.revokeObjectURL(draft.preview), setDraft(undefined))} />
        </Card>
      )}
      {posts.length === 0 && !draft && waiting.length === 0 && (looking ? <Loading text={t('Lädt …')} /> : <T dim>{t('Noch keine Bilder. Zeig deinen Freunden, wo du gerade bist!')}</T>)}
      {waiting.map((u) => <Waiting key={u.id} job={u} />)}
      {width > 0 && posts.map((p) => <Entry key={p.key} post={p} width={width - 28} reload={reload} />)}
    </View>
  );
}

/** A picture that is not out yet. */
function Waiting({ job }: { job: Upload }) {
  const colors = useColors();
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let made: string | undefined;
    let gone = false;
    uploadBytes(job.id).then((bytes) => {
      if (!bytes || gone) return;
      made = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/jpeg' }));
      setUrl(made);
    }, console.warn);
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [job.id]);
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {url && <img src={url} alt="" style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 10 }} />}
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: '700' }}>{job.failed ? t('⚠️ Noch nicht gesendet') : t('⏳ Wird hochgeladen …')}</Text>
          {!!job.caption && <Text numberOfLines={1} style={{ color: colors.dim, fontSize: 13 }}>{job.caption}</Text>}
          {job.failed && <Text style={{ color: colors.dim, fontSize: 13 }}>{t('Die App versucht es von selbst weiter, sobald du online bist.')}</Text>}
        </View>
      </View>
      {job.failed && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip wide label={t('Jetzt versuchen')} onPress={() => retryUpload(job.id)} />
          <Chip wide label={t('Verwerfen')} onPress={() => discardUpload(job.id)} />
        </View>
      )}
    </Card>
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
          <Text style={{ color: colors.dim, fontSize: 12 }}>{dateTime(post.at)}</Text>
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
