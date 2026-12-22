// SPDX-License-Identifier: GPL-3.0-or-later
// A sound of your own, played when you tell your friends. It is a file from this device, kept on this device only.
// Playing must start right in the tap: browsers only allow sound that begins with a touch.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'checkinSound';
/** The browser keeps about 5 MB per site, and the file is stored as text. */
const MAX_BYTES = 1_000_000;
const VOLUME_KEY = 'checkinVolume';
let audio: HTMLAudioElement | undefined;
const DEFAULT_VOLUME = 0.5;
let volume = DEFAULT_VOLUME;

/** Gets the chosen sound ready, so that `playSound` can start at once. */
async function loadSound() {
  const data = await AsyncStorage.getItem(KEY);
  volume = Number((await AsyncStorage.getItem(VOLUME_KEY)) ?? DEFAULT_VOLUME);
  audio = data ? new Audio(data) : undefined;
  if (audio) audio.volume = volume;
  audio?.load();
  return !!data;
}

// Ready from the start, silently: loading it only at the first tap left that tap without a sound.
void loadSound().catch(() => {});

export const hasSound = () => AsyncStorage.getItem(KEY).then((d) => !!d);

export const getVolume = () => AsyncStorage.getItem(VOLUME_KEY).then((v) => Number(v ?? DEFAULT_VOLUME));

/** From 0 to 1. */
export async function setVolume(value: number) {
  volume = value;
  if (audio) audio.volume = value;
  await AsyncStorage.setItem(VOLUME_KEY, String(value));
}

/** iPhones and iPads leave the loudness to their buttons and ignore what a page asks for. */
export function canSetVolume() {
  const probe = new Audio();
  probe.volume = 0.5;
  return probe.volume === 0.5;
}

/** Plays it, if there is one. Never gets in the way of what the tap is for. */
export function playSound() {
  if (!audio) return;
  try {
    audio.currentTime = 0;
    void audio.play().catch(() => {});
  } catch {
    // No sound is no problem.
  }
}

export async function removeSound() {
  await AsyncStorage.removeItem(KEY);
  await loadSound();
}

/** Lets you choose an audio file; resolves to false when nothing was chosen. */
export function chooseSound(tooBig: string, notAudio: string) {
  return new Promise<boolean>((done, fail) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'audio/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return done(false);
      if (!file.type.startsWith('audio/')) return fail(new Error(notAudio));
      if (file.size > MAX_BYTES) return fail(new Error(tooBig));
      const reader = new FileReader();
      reader.onerror = () => fail(reader.error);
      reader.onload = async () => {
        try {
          await AsyncStorage.setItem(KEY, String(reader.result));
          await loadSound();
          done(true);
        } catch (e) {
          fail(e);
        }
      };
      reader.readAsDataURL(file);
    };
    input.oncancel = () => done(false);
    input.click();
  });
}
