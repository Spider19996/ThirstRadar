# ThirstRadar roadmap

As of 2026-12-21. Called DurstRadar on German devices.

## 1. Frame
- **A web app for a circle of friends**, on Android and iPhone (added to the home screen) and on desktop. **Web app only, no stores and no APK**: the Android shell was dropped on 2026-12-21. A native Android app (own notifications and location) is not planned.
- **No server of its own**, apart from a tiny push forwarder that sees no content. Messages are end-to-end encrypted (NIP-44, wrapped as in NIP-59) and stored on public Nostr relays.
- **Account:** a key pair on the device, backed up as a key file or in a password manager. No reset.
- **GPL-3.0-or-later.** Expo/React Native for web, TypeScript.

## 2. Features
✅ built and tested (automatically or on a device) · 🟡 built, not fully verified · ⬜ open. The number is the stage.

| Feature | Stage | State |
|---|---|---|
| Create, back up, restore, delete account | 1 | 🟡 |
| Friends by link/QR, accept, remove, renew code | 1 | ✅ |
| Check-in with drink, place, location (4 h), "I'm in", "Cheers" | 1 | ✅ |
| Usual drink with one tap | 1 | 🟡 |
| In-app map | 1 | ✅ |
| Satellite and terrain layers | 1 | 🟡 |
| Local nicknames for friends | 1 | ✅ |
| WhatsApp button instead of own chat (number stays on the device) | 1 | 🟡 |
| Own popups | 1 | ✅ |
| Push in the web app through a small forwarder (Cloudflare Worker), Android and iPhone | 2 | 🟡 |
| Mute, quiet hours | 2 | ⬜ |
| Groups, check-in to groups only | 3 | ⬜ |
| Plans with a time and yes/maybe/no answers | 4 | 🟡 |
| Reminder an hour before a plan (needs the forwarder's KV store), add a plan to the calendar (.ics) | 4 | 🟡 |
| "Friend nearby" (opt-in) | 4 | ⬜ |
| Profile picture (own choice, otherwise default), can be hidden | 5 | 🟡 |
| Drink ratings | 5 | ⬜ |
| Feed with pictures in full size (Blossom servers), saving a picture, sharper profile pictures | 5 | 🟡 |
| Badge filter: only badges you have | 6 | 🟡 |
| Active users in the last 30 days, in the profile | 7 | 🟡 |
| iPhone (iOS 17): taps that get no click, missing `requestIdleCallback` | 1 | 🟡 |
| History with map, add and delete entries | 6 | 🟡 |
| History visible to friends, can be switched off (opt-out; GDPR Art. 25 suggests opt-in, review) | 6 | 🟡 |
| Ranking (incl. beers per month) and badges in categories (badges never for amount), one worn next to the name | 6 | 🟡 |
| Own drinks | 5 | 🟡 |
| Private blood alcohol estimate | 6 | 🟡 |
| Grouped map markers, navigation from the map | 1 | 🟡 |
| Selectable sharing time (1 to 8 h), duration in the history | 1 | 🟡 |
| German and English | 7 | 🟡 |
| Home, key file backup | 1 | 🟡 |
| Offline indicator, more languages | 7 | ⬜ |
| Several accounts on one device, sign out all other devices | 1 | 🟡 |
| Guided tutorial that points at the controls, per account | 7 | 🟡 |
| Notifications per friend and per kind, limit per kind | 2 | 🟡 |
| Cheers with any emoji, share your round with other apps | 1 | 🟡 |
| "Pulled a Zimmermann" (left without a word): red notice for everybody for one hour, can be taken back, badges in four levels | 6 | 🟡 |
| Own sound played when you tell your friends (stays on the device) | 5 | 🟡 |
| Test friend and test mode (developer menu) | 7 | ✅ |

## 3. Next
- Try push on a real Android phone and iPhone (installed from Chrome or the home screen).
- Check the new app icon (glasses on a full navy square) on a real Android launcher and an iPhone.
- A new check-in should end the previous one.
- Offline indicator, quiet hours.

## 4. Testing
`npm test`: two-person flows against an in-process relay (also checks that nothing on it is readable),
the push forwarder, badges and the estimate.

## 5. Limits and risks
- Public relays guarantee nothing and may throttle or delete. The app uses three; the friend list is stored as an encrypted backup.
- Relays see IP address, time and recipient, not the content.
- The encryption is unreviewed and has no forward secrecy (a stolen key can read stored old messages).
- The key lives in the browser's storage: clearing site data deletes it.
- Map tiles come from OpenStreetMap, OpenTopoMap and Esri; their usage policies apply.
- Pictures from the feed are kept in the browser's cache. Safari outside the home screen may clear it after a week without use; the servers then still have them for a while.

## 6. Planned
- Pictures in the feed and the large profile pictures are stored unencrypted on public Blossom servers, which take only real pictures (see PRIVACY.md). If that should change: a server of our own that takes encrypted files.
