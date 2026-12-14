# Privacy policy

As of 2026-12-14. ThirstRadar (DurstRadar) is a free web app. It has no account server, no
advertising, no analytics and no tracking.

## What stays on your device
Everything below is kept in your browser's storage: the secret key, friend list, history (up to 500
entries), phone numbers, home, body data and your own drinks. It stays until you delete it, sign out or
clear the site's data. Browsers may also clear it on their own after long disuse, so save your key.
Home, body data and own drinks are removed individually in the app or by clearing the site's data.

## What is sent
Check-ins, answers, friend requests, your name, picture, badge and (unless switched off) your last 50
history entries are sent end-to-end encrypted to your friends through public Nostr relays
(relay.damus.io, nos.lol, relay.primal.net, plus any you add). Relays see IP address, time and recipient.

| Message | Kept on relays |
|---|---|
| Check-in | as long as you share it (up to 8 h) |
| Answer | 12 hours |
| Request, history, picture and others | 14 days |
| Backup of name, settings and friend list | 1 year, rewritten monthly while you use the app |
| Demo mode | at most 1 day |

These are expiry requests (NIP-40). Relays are run by others and may keep data longer.

## Notifications
If you allow notifications, your browser creates a push address, which is sent, encrypted, to your
friends. When one of them checks in or answers, their app hands that address to our forwarder (a
Cloudflare Worker), which rings it through Apple's, Google's or Mozilla's push service. The push is
empty. Forwarder and push service see the address, the time and an IP address, not who, where or what.
A removed friend keeps the address and could still ring it until you revoke the permission.

## Third parties
- Hosting: the app is served by GitHub Pages; GitHub sees your IP address when it loads.
- Push forwarder: Cloudflare.
- Map tiles: OpenStreetMap, OpenTopoMap, Esri. They see your IP address and the area shown.
- Navigation and WhatsApp buttons hand over to those services.

## Permissions
Location (to attach it to a check-in), camera (QR codes), notifications. All optional.

## Deleting your account
In the app: Profile, "Account and backup", "Delete account". This removes the data from the device and
removes you from your friends' lists. Encrypted messages on relays expire as listed above. There is no
account anywhere else to delete.

## Contact
https://github.com/Spider19996/ThirstRadar/issues. Age 16 and up.
