// SPDX-License-Identifier: GPL-3.0-or-later
// Choosing the square of a profile picture: drag to move, pinch, scroll or use the slider to zoom.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Modal, View } from 'react-native';

import { t } from '@/lib/i18n';
import { Button, T, useColors } from '.';

const VIEW = 280;
const OUTPUT = 400;
/** Longer pictures are refused by friends' apps and by the relays (some take only about 60 KB per message). */
const MAX_LENGTH = 28_000;
const MAX_ZOOM = 6;
/** Longest side of the copy drawn while choosing. */
const PREVIEW = 1600;
/** The large copy, for the enlarged view: sharp on any phone. */
const BIG = 1024;

/** `data`: small, in base64, travels in the message; `big`: the same square large, as a JPEG for a Blossom server. */
export type Cropped = { data: string; big?: { bytes: Uint8Array; w: number; h: number } };
type Job = { uri: string; done: (result: Cropped | null) => void };
let open: (job: Job) => void = () => {};

export const cropPicture = (uri: string) => new Promise<Cropped | null>((done) => open({ uri, done }));

/** Mounted once in the root layout, like the dialogs. */
export function CropHost() {
  const [job, setJob] = useState<Job | null>(null);
  useEffect(() => {
    open = setJob;
  }, []);
  if (!job) return null;
  const finish = (result: Cropped | null) => {
    job.done(result);
    setJob(null);
  };
  return <Crop key={job.uri} uri={job.uri} finish={finish} />;
}

function Crop({ uri, finish }: { uri: string; finish: Job['done'] }) {
  const colors = useColors();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement>();
  /** `x` and `y` are the middle of the square, in pixels of the picture. */
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  /** A smaller copy to draw while dragging: redrawing a whole camera photo on every move stutters. */
  const preview = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const picture = new window.Image();
    picture.onload = () => {
      const small = document.createElement('canvas');
      const shrink = Math.min(1, PREVIEW / Math.max(picture.width, picture.height));
      small.width = Math.round(picture.width * shrink);
      small.height = Math.round(picture.height * shrink);
      small.getContext('2d')!.drawImage(picture, 0, 0, small.width, small.height);
      preview.current = small;
      setImage(picture);
      setView({ zoom: 1, x: picture.width / 2, y: picture.height / 2 });
    };
    picture.src = uri;
  }, [uri]);

  /** Keeps the square inside the picture. */
  const clamp = (v: typeof view) => {
    if (!image) return v;
    const zoom = Math.min(Math.max(v.zoom, 1), MAX_ZOOM);
    const half = Math.min(image.width, image.height) / zoom / 2;
    const within = (n: number, max: number) => Math.min(Math.max(n, half), max - half);
    return { zoom, x: within(v.x, image.width), y: within(v.y, image.height) };
  };

  const draw = (target: HTMLCanvasElement, source: HTMLImageElement | HTMLCanvasElement | null | undefined = image) => {
    if (!image || !source) return;
    const side = Math.min(image.width, image.height) / view.zoom;
    const s = source.width / image.width;
    target.getContext('2d')!.drawImage(source, (view.x - side / 2) * s, (view.y - side / 2) * s, side * s, side * s, 0, 0, target.width, target.height);
  };
  useEffect(() => {
    if (canvas.current) draw(canvas.current, preview.current);
  });

  const move = (e: PointerEvent) => {
    const before = pointers.current.get(e.pointerId);
    if (!before || !image) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, now);
    setView((v) => {
      // Screen pixels to picture pixels; with two fingers each counts half.
      const scale = Math.min(image.width, image.height) / v.zoom / VIEW / (other ? 2 : 1);
      const zoom = other ? v.zoom * (Math.hypot(now.x - other.x, now.y - other.y) / (Math.hypot(before.x - other.x, before.y - other.y) || 1)) : v.zoom;
      return clamp({ zoom, x: v.x - (now.x - before.x) * scale, y: v.y - (now.y - before.y) * scale });
    });
  };
  const lift = (e: PointerEvent) => pointers.current.delete(e.pointerId);

  const save = async () => {
    const output = document.createElement('canvas');
    // Re-encoding also drops the metadata of the original.
    let big: Cropped['big'];
    if (image) {
      output.width = output.height = Math.round(Math.min(BIG, Math.min(image.width, image.height) / view.zoom));
      draw(output);
      const blob = await new Promise<Blob | null>((done) => output.toBlob(done, 'image/jpeg', 0.88));
      if (blob) big = { bytes: new Uint8Array(await blob.arrayBuffer()), w: output.width, h: output.height };
    }
    // Friends' relays refuse long messages, so the small one must fit: first less quality, then fewer pixels.
    for (const side of [OUTPUT, 320, 256, 192, 128]) {
      output.width = output.height = side;
      draw(output);
      for (let quality = 0.9; quality >= 0.3; quality -= 0.1) {
        const data = output.toDataURL('image/jpeg', quality).split(',')[1];
        if (data.length <= MAX_LENGTH) return finish({ data, big });
      }
    }
    finish(null);
  };

  return (
    <Modal visible transparent onRequestClose={() => finish(null)}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
        <View style={{ backgroundColor: colors.card, borderRadius: 24, padding: 16, gap: 12, alignItems: 'center' }}>
          <T>{t('Ausschnitt wählen')}</T>
          <canvas
            ref={canvas}
            width={VIEW * 2}
            height={VIEW * 2}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            }}
            onPointerMove={move}
            onPointerUp={lift}
            onPointerCancel={lift}
            onWheel={(e) => {
              const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
              setView((v) => clamp({ ...v, zoom: v.zoom * factor }));
            }}
            style={{ width: VIEW, height: VIEW, borderRadius: '50%', touchAction: 'none', cursor: 'grab' }}
          />
          <input
            type="range"
            aria-label={t('Vergrößern')}
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={view.zoom}
            onChange={(e) => {
              const zoom = Number(e.target.value);
              setView((v) => clamp({ ...v, zoom }));
            }}
            style={{ width: VIEW, accentColor: colors.accent }}
          />
          {image && <Button title={t('Übernehmen')} onPress={save} />}
          <Button title={t('Abbrechen')} secondary onPress={() => finish(null)} />
        </View>
      </View>
    </Modal>
  );
}
