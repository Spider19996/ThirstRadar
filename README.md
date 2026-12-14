<img src="assets/images/logo.png" width="160" alt="Logo">

# ThirstRadar

Tell your friends you are having a drink, so they can join you. No server of its own, no account with anybody. On German devices the app is called DurstRadar.

**Status:** early development, Android first. The user interface is in German and English. The encryption has not been reviewed by anyone yet.

## Features
- Check-ins with drink, place and location, answered with "I'm in" or "Cheers"
- Friends by QR code or invite link, local nicknames, profile pictures
- Map inside the app (street, satellite, terrain)
- History you can add to and delete from, shared with friends unless you switch that off
- Ranking and badges that reward company and variety, never the amount
- Your own drinks, and a private, rough blood alcohol estimate
- [Privacy policy](PRIVACY.md) and [store checklist](docs/STORES.md)
- WhatsApp button instead of a chat of its own
- Demo mode with throwaway accounts
- Several accounts on one device

## How it works
- Your account is a key on your device. Back it up, nobody can reset it.
- Messages are end-to-end encrypted (NIP-44/NIP-59) and stored on public Nostr relays.
- Relays see IP address, time and recipient, not the content.

Roadmap and limits: [PLAN.md](PLAN.md). For ages 16 and up (spirits are 18+ in Germany).

## Development
Node 24, Java 17, Android SDK.

    npm install
    npx expo run:android
    npm run typecheck && npm run lint && npm test

## Testing with two people
    npm run testrelay         # terminal 1
    npm run testmode          # terminal 2
    adb reverse tcp:8081 tcp:8081 && adb reverse tcp:7777 tcp:7777

Then open `http://localhost:8081` in a browser.

## Web app and push notifications
The web app is the main version; iPhone users add it to the home screen (iOS 16.4 or later for push).

1. `node tools/vapid.mjs` prints a key pair. Never commit the private one.
2. In `worker/`: `npx wrangler deploy`, then `npx wrangler secret put VAPID_PRIVATE_JWK`,
   `npx wrangler secret put VAPID_PUBLIC_KEY` and `npx wrangler secret put VAPID_SUBJECT`
   (the URL of the web app). Free Cloudflare account.
3. In the GitHub repository set the variables `PUSH_URL` (the worker) and `VAPID_PUBLIC_KEY`, enable
   Pages with "GitHub Actions" as source, and run the "Web app" workflow by hand.

## License
GPL-3.0-or-later ([LICENSE](LICENSE)) with a [store exception](STORE-EXCEPTION.md).

## Contributing
Contributions are licensed under GPL-3.0-or-later with the additional permission in `STORE-EXCEPTION.md`; by opening a pull request you agree to both. Source files start with an SPDX header. Never commit keys, tokens or `google-services.json`. Everything in this repository is written in English.
