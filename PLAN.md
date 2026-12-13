# ThirstRadar roadmap

As of 2026-12-13. Package `org.durstradar.app`, called DurstRadar on German devices.

## 1. Frame
- **Android first.** Web as a second interface, iOS once there is a test device.
- **Ages 16+.** In Germany spirits are 18+.
- **No server of its own.** Messages are end-to-end encrypted (NIP-44, wrapped as in NIP-59) and stored on public Nostr relays. An own relay is optional.
- **Account:** a key pair on the device, backed up as QR code or in a password manager. No reset.
- **GPL-3.0-or-later** with a store exception. Expo/React Native, TypeScript.

## 2. Features
✅ built and tested (automatically or on a device) · 🟡 built, not fully verified · ⬜ open. The number is the stage.

| Feature | Stage | State |
|---|---|---|
| Create, back up, restore, delete account | 1 | 🟡 |
| Friends by link/QR, accept, remove, block, renew code | 1 | ✅ |
| QR scanner | 1 | 🟡 |
| Check-in with drink, place, location (4 h), "I'm in", "Cheers" | 1 | ✅ |
| Usual drink with one tap | 1 | 🟡 |
| In-app map | 1 | ✅ |
| Satellite and terrain layers | 1 | 🟡 |
| Local nicknames for friends | 1 | ✅ |
| WhatsApp button instead of own chat (number stays on the device) | 1 | 🟡 |
| Demo mode (throwaway accounts, separate from the real one) | 1 | 🟡 |
| Own popups | 1 | ✅ |
| Own relay | 1 | 🟡 |
| Push on Android | 2 | ⬜ |
| Push in the browser | 2 | ⬜ |
| Mute, quiet hours | 2 | ⬜ |
| Groups, check-in to groups only | 3 | ⬜ |
| Meetups with time, RSVP, reminder | 4 | ⬜ |
| "Friend nearby" (opt-in) | 4 | ⬜ |
| Profile picture (own choice, otherwise default), can be hidden | 5 | 🟡 |
| Own drinks, ratings, photos | 5 | ⬜ |
| History with map, add and delete entries | 6 | 🟡 |
| History visible to friends, can be switched off (opt-out; GDPR Art. 25 suggests opt-in, review) | 6 | 🟡 |
| Ranking and badges (never for amount), up to three worn next to the name | 6 | 🟡 |
| Selectable sharing time (1 to 8 h), duration in the history | 1 | 🟡 |
| End check-in automatically when leaving the place, except at home | 2 | 🟡 |
| English and other languages, offline indicator | 7 | ⬜ |
| Release on Android and web | 7 | ⬜ |

## 3. Stages
Done means: type check, lint and tests pass, and the acceptance criterion was run on a device.

1. **Core (almost done).** Open: two-person flow on a phone, test with public relays.
   *Accept:* two devices become friends and see check-in and answer; a reinstall restores the friends.
2. **Push.** Prototype first: the sender pushes through Expo (needs an Expo account and Firebase). Push without content, the content arrives encrypted over the relay. Solve that removed friends keep the token; otherwise a small wake-up service or UnifiedPush. Browser: notification while the tab is open, then Web Push (VAPID) if the push services allow sending directly.
   *Accept:* push arrives with the app closed, and no longer after removal.
3. **Groups** (no chat of its own). Encrypted member list kept by the founder; check-ins sent to each member; at most 30 members.
   *Accept:* non-members receive nothing.
4. **Meetups and nearby.** Meetups as messages with RSVP, local reminder. Nearby only with consent, coarse, without history.
5. **Drinks and pictures.** Larger photos need a file store (for example a Blossom server), to be decided first.
6. **Statistics and badges.** Computed locally.
7. **Release.** CI, signed APK on GitHub, web version on GitHub/Codeberg Pages, privacy policy; then F-Droid and Play Store.

## 4. Testing
- `npm test`: two-person flows against an in-process relay, also checks that nothing on the relay is readable.
- `npm run testrelay` and `npm run testmode`: phone (USB, `adb reverse` for 8081 and 7777) and browser share a local relay. Development builds only.

## 5. Limits and risks
- Public relays guarantee nothing and may throttle or delete. The app uses three; the friend list is stored as an encrypted backup.
- Relays see IP address, time and recipient, not the content.
- Automatic ending needs background location; Play Store reviews that permission separately.
- No moderation possible: users block and hide on their own. App stores may object.
- The encryption is unreviewed and has no forward secrecy (a stolen key can read stored old messages).
- In the browser the key is less protected than on Android.
- Map tiles come from OpenStreetMap, OpenTopoMap and Esri (satellite); their usage policies apply. Check Esri's terms before release.
- Name rights have not been checked.
