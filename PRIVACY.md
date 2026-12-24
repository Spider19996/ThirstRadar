# Privacy policy

As of 2026-12-24. ThirstRadar (DurstRadar) is a free web app. It has no account server, no
advertising, no analytics and no tracking.

## What is kept on your device
Everything below is kept in your browser's storage: the secret key, friend list, history (up to 4000
entries), the badges you reached and when, when you wore which, phone numbers, home, your places, body data,
your own drinks and glass sizes. It stays until you delete it, sign out or clear the site's data. Browsers may
also clear it on their own after long disuse, so save your key.
Home, body data and own drinks are removed individually in the app or by clearing the site's data.

## Your own devices
Your history, your badges and when you reached them, the phone numbers you added, your home, your places, body data, your own drinks and glass sizes are also sent, encrypted to
yourself, over the relays, so that your other devices and a restored account have them. Full copies and
deletions are kept up to 1 year, other changes 60 days. The counted drinks and the blood alcohol estimate stay on the device.
Signing in another device by QR code sends your secret key, encrypted for that device only, over the
relays; it expires after 5 minutes.

## What is sent
Check-ins, answers (to the person who checked in and to your other friends), friend requests, your name, picture, badge and (unless switched off) your last 50
history entries with the number of beers you logged this month are sent end-to-end encrypted to your friends through public Nostr relays
(relay.damus.io, nos.lol, relay.primal.net). Relays see IP address, time and recipient.
A history entry also says who was with you, but only for friends who share their own history, and not by name: it
carries the first 12 characters of their public key, so your friends' apps show only people they are friends with too.
Friends can save the history entries you share as a file. Switching the sharing off empties the list in their app, but
not a file they saved before.

Somebody you add as a friend later also gets what is still there from before: your pictures, your
upcoming plans and answers to plans, your mood and, while it runs, your check-in.

| Message | Kept on relays |
|---|---|
| Check-in | as long as you share it (up to 8 h) |
| Answer | 12 hours |
| Request, history, picture and others | 14 days |
| Your invite code, readable with its short form | 14 days |
| Backup of name, settings and friend list | 1 year, rewritten monthly while you use the app |
| Picture in the feed | 30 days |

These are expiry requests (NIP-40). Relays are run by others and may keep data longer.

## Pictures
Pictures you post to the feed, and the large copy of your profile picture, are too big for a message.
They are re-encoded on your device, which removes their metadata (place, time, camera), and uploaded
**unencrypted** to three public Blossom servers (blossom.primal.net, cdn.nostrcheck.me,
files.sovbit.host), because these servers only take real pictures. Only the address (a long hash of the
picture) travels to your friends, end-to-end encrypted. Whoever knows that address, and the servers'
operators, can see the picture. The upload is signed with a key made for it alone, so the servers do not
learn which account it belongs to; they do see your IP address. Deleting a post removes it from your
friends' apps, not from the servers, which may keep it or delete it whenever they like. A picture your
device has received is kept on the device until the post is deleted.

## Notifications
If you allow notifications, your browser creates a push address and two keys, which are sent,
encrypted, to your friends. When one of them checks in or answers, their app encrypts for your browser
who, what, where (the place name, if given) and when, and hands that to our forwarder (a Cloudflare
Worker), which passes it on through Apple's, Google's or Mozilla's push service. Forwarder and push
service see the address, the time and an IP address; they cannot read the content.
What you switch off under "Notifications" is told to your friends' apps, because they decide whether to ring.
If you say yes to a plan, your app asks the forwarder to hold a reminder for your own browser until an hour
before it starts. What it keeps is your push address, the time and text that only your browser can read,
and it deletes it when delivered or withdrawn.
A removed friend keeps the address and could still ring it until you revoke the permission.

## Active users
Once a day the app tells the forwarder that it is in use, as a hash of your account that cannot be turned
back into it. The forwarder keeps that hash 30 days and only ever answers with the number of active users,
which the app shows in the profile. It sees your IP address while doing so.

## Limits
- Public relays guarantee nothing and may throttle or delete. The app uses three; the friend list is also
  stored as an encrypted backup.
- Relays see IP address, time and recipient, not the content.
- The encryption is unreviewed and has no forward secrecy: a stolen key can read stored old messages.
- The key lives in the browser's storage: clearing site data deletes it, so save it (key file or password manager).
- The estimate of blood alcohol is rough and can be far off. Never use it to decide whether you may drive.
- Pictures from the feed are kept in the browser's cache. Safari outside the home screen may clear it after a
  week without use; the servers then still have them for a while.
- A page security policy limits where the app may send data (relays, the picture servers, the place search,
  the forwarder); it cannot stop everything if the app's own code were tampered with.

## Third parties
- Hosting: the app is served by GitHub Pages; GitHub sees your IP address when it loads.
- Push forwarder and count of active users: Cloudflare.
- Pictures: blossom.primal.net, cdn.nostrcheck.me, files.sovbit.host.
- Place search on the map: what you type is sent to OpenStreetMap Nominatim, only when you search.
- Map tiles: OpenStreetMap, OpenTopoMap, Esri. They see your IP address and the area shown.
- Navigation and WhatsApp buttons hand over to those services.

## Permissions
Location (to attach it to a check-in, and, while the app is open, to notice that you arrived at one of
your places), camera (to sign in another device), notifications. All optional, except that a check-in always
carries your location.

## Deleting your account
In the app: Profile, "Account and backup", "Delete account". This removes the data from the device and
removes you from your friends' lists. Encrypted messages on relays expire as listed above. There is no
account anywhere else to delete.

## Contact
https://github.com/Spider19996/ThirstRadar/issues. Age 16 and up.
