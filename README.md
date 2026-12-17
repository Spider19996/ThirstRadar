<img src="assets/images/logo.png" width="160" alt="Logo">

# ThirstRadar

Tell your friends you are having a drink, so they can join you. A web app for a circle of friends, no
account with anybody. In German it is called DurstRadar.

**Status:** early development. German and English. The encryption has not been reviewed by anyone yet.

## Features
- Check-ins with drink, place and location, answered with "I'm in" or "Cheers"
- Push notifications that say who, what, where and when, encrypted for the receiving browser
- Your own places, which ask you to check in when you arrive (while the app is open)
- Friends by QR code or invite link, local nicknames, profile pictures
- Map inside the app (street, satellite, terrain) with one pin per friend, navigation to a friend
- History you can add to and delete from, shared with friends unless you switch that off
- Badges that reward company and variety, never the amount (plus streaks of days with alcohol); rankings by company, plus one of beers per month
- Your own drinks, and a private, rough blood alcohol estimate
- Several accounts on one device, and one account on several devices; sign a PC in by scanning its code
- [Privacy policy](PRIVACY.md)

## How it works
- Your account is a key in your browser. Back it up, nobody can reset it.
- Messages are end-to-end encrypted (NIP-44/NIP-59) and stored on public Nostr relays.
- Relays see IP address, time and recipient, not the content.

Roadmap and limits: [PLAN.md](PLAN.md). For ages 16 and up (spirits are 18+ in Germany).

## Development
Node 24.

    npm install
    npm run web
    npm run typecheck && npm run lint && npm test

To try two accounts against a local relay:

    npm run testrelay         # terminal 1
    npm run testmode          # terminal 2, then open http://localhost:8081 twice (one private window)

## Web app and push notifications
The web app is the main version; iPhone users add it to the home screen (iOS 16.4 or later for push).

1. `node tools/vapid.mjs` prints a key pair. Never commit the private one.
2. In `worker/`: `npx wrangler deploy`, then `npx wrangler secret put VAPID_PRIVATE_JWK`,
   `npx wrangler secret put VAPID_PUBLIC_KEY` and `npx wrangler secret put VAPID_SUBJECT`
   (the URL of the web app). Free Cloudflare account.
3. In the GitHub repository set the variables `PUSH_URL` (the worker) and `VAPID_PUBLIC_KEY`, enable
   Pages with "GitHub Actions" as source, and push to `main`; the "Web app" workflow then publishes it.

## License
GPL-3.0-or-later ([LICENSE](LICENSE)) with a [store exception](STORE-EXCEPTION.md).

## Contributing
Contributions are licensed under GPL-3.0-or-later with the additional permission in `STORE-EXCEPTION.md`; by opening a pull request you agree to both. Source files start with an SPDX header. Never commit keys or tokens. Everything in this repository is written in English.
