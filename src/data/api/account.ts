// SPDX-License-Identifier: GPL-3.0-or-later
import * as nip19 from 'nostr-tools/nip19';
import { MAX_DEVICES, LINK, random, toHex } from '../core/consts.ts';
import type { Core } from '../core/context.ts';
import { noteWearing, every, picture, sameDevice, isToken, friendPubkeys, rude } from '../core/state.ts';
import type { Api } from '../types.ts';
import { wornIcons as icons } from '../../lib/badges.ts';
import { isRude } from '../../lib/badwords.ts';
import { checkPicture } from '../../lib/blossom.ts';
import { t } from '../../lib/i18n.ts';
import { generateSecretKey } from 'nostr-tools/pure';

export function accountApi(o: Core) {
  const { keyStore, data, extras, listeners, queued, secretKey, load, publishProfile, forget, send, toMyDevices, snapshot, backUp, tell, shareHistory, sync, startFresh, markLooked, act } = o;
  return {
    watchSession(cb) {
      listeners.add(cb);
      publishProfile().catch(() => cb(null));
      return () => void listeners.delete(cb);
    },
    createAccount: () =>
      queued(async () => {
        await data.set('');
        await keyStore.set(toHex(generateSecretKey()));
        startFresh();
        await publishProfile();
      }),
    restoreAccount: (key, keepData) =>
      queued(async () => {
        let sk: Uint8Array;
        try {
          const decoded = nip19.decode(key.trim());
          if (decoded.type !== 'nsec') throw new Error();
          sk = decoded.data;
        } catch {
          throw new Error(t('Das ist kein gültiger Sicherungsschlüssel (er beginnt mit „nsec1“).'));
        }
        // After a system backup was restored, the state on the device belongs to this key.
        if (!keepData) await data.set('');
        await keyStore.set(toHex(sk));
        await sync(sk);
        markLooked();
        await publishProfile();
      }),
    async backupKey() {
      const sk = await secretKey();
      return sk ? nip19.nsecEncode(sk) : null;
    },
    async signOut() {
      // Friends stop ringing this device; offline that has to wait for the service to drop it.
      await act(async (sk, s) => {
        const token = s.myToken;
        if (!token) return;
        s.myTokens = s.myTokens?.filter((known) => known !== token);
        await tell(sk, s, { t: 'push', token, off: true });
        await backUp(sk, s);
      }, true).catch(() => {});
      await forget();
    },
    signOutOthers: () =>
      act(async (sk, s) => {
        // Their push messages stop first, then they are told to sign out when they next look.
        const own = s.myToken;
        for (const token of (s.myTokens ?? []).filter((known) => !own || !sameDevice(known, own))) await tell(sk, s, { t: 'push', token, off: true });
        s.myTokens = own ? s.myTokens?.filter((known) => sameDevice(known, own)) : [];
        await backUp(sk, s);
        await toMyDevices(sk, s, { t: 'signout' }, 30 * 24 * 3600);
      }, true),
    linkDevice: (code, pin) =>
      act(async (sk, s) => {
        let to: string;
        try {
          const decoded = nip19.decode(code.trim().slice(LINK.length));
          if (!code.trim().startsWith(LINK) || decoded.type !== 'npub') throw new Error();
          to = decoded.data;
        } catch {
          throw new Error(t('Das ist kein Anmelde-Code.'));
        }
        await snapshot(sk, s);
        await backUp(sk, s);
        await send(sk, s, to, { t: 'link', key: nip19.nsecEncode(sk), pin }, 300);
      }, true),
    syncSettings: () =>
      act(async (sk, s) => {
        const own = await extras?.get();
        if (!own) return;
        s.extrasAt = Date.now();
        await toMyDevices(sk, s, { t: 'sync', extras: own });
      }),
    async deleteAccount() {
      await act(async (sk, s) => {
        for (const pk of friendPubkeys(s)) await send(sk, s, pk, { t: 'remove' });
      }, true);
      await forget();
    },
    async saveProfile(name) {
      if (isRude(name)) throw new Error(rude());
      await act(async (sk, s) => {
        s.name = name.trim().slice(0, 40);
        s.ageOk = true;
        await backUp(sk, s);
        await shareHistory(sk, s);
      });
      await publishProfile();
    },
    async renewCode() {
      await act(async (sk, s) => {
        s.secret = random(10);
        await backUp(sk, s);
      });
      await publishProfile();
    },
    async setKeepCode(keep) {
      await act(async (sk, s) => {
        s.keepCode = keep;
        await backUp(sk, s);
      });
      await publishProfile();
    },
    async setShareHistory(share) {
      await act(async (sk, s) => {
        s.hideHistory = !share;
        await backUp(sk, s);
        await shareHistory(sk, s);
      });
      await publishProfile();
    },
    async setUnlocked(chosen) {
      await act(async (sk, s) => {
        const next = every(chosen).sort();
        if (JSON.stringify(next) === JSON.stringify([...(s.unlocked ?? [])].sort())) return;
        s.unlocked = next;
        await tell(sk, s, { t: 'unlocked', icons: next });
      });
    },
    async setBadges(chosen) {
      await act(async (sk, s) => {
        s.badges = icons(chosen);
        noteWearing(s);
        await backUp(sk, s);
        await tell(sk, s, { t: 'badges', icons: s.badges });
      });
      await publishProfile();
    },
    async setAvatar(data, big) {
      if (data && !picture(data)) throw new Error(t('Das Bild ist zu groß.'));
      await act(async (sk, s) => {
        s.avatar = data ?? undefined;
        s.avatarBig = data ? checkPicture(big) : undefined;
        await backUp(sk, s);
        await tell(sk, s, { t: 'avatar', data, big: s.avatarBig });
      });
      await publishProfile();
    },
    async registerPushToken(token) {
      const known = await load();
      if (!isToken(token) || (known.myToken === token && known.myTokens?.includes(token))) return;
      await act(async (sk, s) => {
        s.myToken = token;
        s.myTokens = [...(s.myTokens ?? []).filter((other) => !sameDevice(other, token)), token].slice(-MAX_DEVICES);
        await backUp(sk, s);
        await tell(sk, s, { t: 'push', token });
      });
    },
  } satisfies Partial<Api>;
}
