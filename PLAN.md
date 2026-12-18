# ThirstRadar roadmap

As of 2026-12-13. Package `org.durstradar.app`, called DurstRadar on German devices.

## 1. Frame
- **A web app for a circle of friends**, on Android, iPhone (added to the home screen) and desktop. No stores.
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
| Own relay | 1 | 🟡 |
| Push in the web app through a small forwarder (Cloudflare Worker), Android and iPhone | 2 | 🟡 |
| Mute, quiet hours | 2 | ⬜ |
| Groups, check-in to groups only | 3 | ⬜ |
| Plans with a time and yes/maybe/no answers | 4 | 🟡 |
| Reminder an hour before a plan (needs the forwarder's KV store), add a plan to the calendar (.ics) | 4 | 🟡 |
| "Friend nearby" (opt-in) | 4 | ⬜ |
| Profile picture (own choice, otherwise default), can be hidden | 5 | 🟡 |
| Drink ratings and photos | 5 | ⬜ |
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
| Several accounts on one device | 1 | 🟡 |

## 3. Next
- Try push on a real Android phone and iPhone.
- A new check-in should end the previous one.
- Offline indicator, quiet hours, meetups with a time.

## 4. Testing
`npm test`: two-person flows against an in-process relay (also checks that nothing on it is readable),
the push forwarder, badges and the estimate.

## 5. Limits and risks
- Public relays guarantee nothing and may throttle or delete. The app uses three; the friend list is stored as an encrypted backup.
- Relays see IP address, time and recipient, not the content.
- The encryption is unreviewed and has no forward secrecy (a stolen key can read stored old messages).
- The key lives in the browser's storage: clearing site data deletes it.
- Map tiles come from OpenStreetMap, OpenTopoMap and Esri; their usage policies apply.

## 6. Planned
- **Pictures through Blossom.** Pictures are shrunk (feed about 1600 px, profile about 512 px), encrypted with AES-GCM and uploaded to two or three public Blossom servers; only the address and the key travel in the encrypted Nostr message. Each device keeps every picture it has received, so a server that deletes it later does not matter; if it is gone before anyone got it, it is gone.
- **Feed** as a third view of Übersicht: friends post a picture with a caption. Posts stay as long as they exist on the device.
- **Sharper profile pictures** once they travel as a Blossom address instead of base64 in the message; old pictures keep working.
- **First:** show what a picture looks like at the reduced resolution, then decide whether it is worth it.
- **Remove "own relay"** completely if it is still in the code.
- **Active users in the last 30 days**, all users, not only friends, as one number at the bottom of the profile menu under the GPL notice. Counted by the push forwarder as anonymous hashes that expire after 30 days; needs a forwarder deploy (wrangler).
