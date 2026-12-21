<div align="center">

<img src="assets/images/logo.png" width="140" alt="ThirstRadar logo">

# ThirstRadar

**Having a drink? Tell your friends, so they can join you.**

A free web app for your circle of friends. No sign-up, no ads, no tracking.
In German it is called **DurstRadar**.

[![Web app](https://github.com/Spider19996/ThirstRadar/actions/workflows/web.yml/badge.svg)](https://github.com/Spider19996/ThirstRadar/actions/workflows/web.yml)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue)](LICENSE)

### [🍻 Open the app](https://spider19996.github.io/ThirstRadar/)

</div>

> [!NOTE]
> Early development. German and English. Nobody has reviewed the encryption yet.
> For ages 16 and up (spirits are 18+ in Germany).

## 📱 Install

| Device | How |
|---|---|
| **Android** | Open the app in Chrome and choose "Install app", or take the APK from [Releases](https://github.com/Spider19996/ThirstRadar/releases) if there is one |
| **iPhone** | Open it in Safari, then "Share" → "Add to Home Screen" (notifications need iOS 16.4 or later) |
| **Desktop** | Just open it in your browser; sign in by scanning the code with your phone |

## ✨ What it does

### 🍺 Meet up
- Check in with drink, place and location; friends answer "I'm in" or "Cheers"
- Ask a friend to join theirs: "Do you always drink alone?"
- Notifications that say who, what, where and when
- Share your round with any other app
- Android app: a quick settings tile that announces a beer
- Your own places ask you to check in when you arrive (while the app is open)

### 👥 Friends
- Add them by QR code or invite link; nicknames and profile pictures
- Moods as an emoji next to your name
- Tell off a friend who has not logged their drink
- A swear word filter for names

### 🗺️ Map and history
- Street, satellite and terrain, one pin per friend, and navigation to them
- A history you can add to and edit, shared with friends unless you switch that off
- Your own drinks and glass sizes, and a private, rough blood alcohol estimate

### 🏅 Badges and rankings
- More than 500 badges, from first steps to odd occasions; wear one next to your name
- Counted so that spamming does not pay: repeats count once a day
- Rankings by company, and one of beers per month

## 🔐 Privacy
- **Your account is a key** in your browser. Back it up: nobody can reset it.
- Messages are **end-to-end encrypted** (NIP-44/NIP-59) and stored on public [Nostr](https://nostr.com) relays.
- There is no server of our own apart from a tiny forwarder for notifications, which cannot read them.
- Relays see IP address, time and recipient, not the content.

Details: [Privacy policy](PRIVACY.md) · Roadmap and limits: [PLAN.md](PLAN.md)

## 🛠️ Development

You need Node 24.

```bash
npm install
npm run web
npm run typecheck && npm run lint && npm test
```

To try two accounts against a local relay:

```bash
npm run testrelay   # terminal 1
npm run testmode    # terminal 2, then open http://localhost:8081 twice (one private window)
```

<details>
<summary><b>Host your own: web app and notifications</b></summary>

1. `node tools/vapid.mjs` prints a key pair. Never commit the private one.
2. In `worker/`: `npx wrangler deploy`, then `npx wrangler secret put VAPID_PRIVATE_JWK`,
   `npx wrangler secret put VAPID_PUBLIC_KEY` and `npx wrangler secret put VAPID_SUBJECT`
   (the URL of the web app). A free Cloudflare account is enough.
   For the reminder an hour before a plan, also create a store with `npx wrangler kv namespace create REMINDERS`,
   put its id into the commented `kv_namespaces` block of `worker/wrangler.toml` and deploy again. Without it,
   everything else works and reminders are simply not sent.
3. In the GitHub repository set the variables `PUSH_URL` (the worker) and `VAPID_PUBLIC_KEY`, enable
   Pages with "GitHub Actions" as source, and push to `main`; the "Web app" workflow then publishes it.

</details>

<details>
<summary><b>Build the Android APK</b></summary>

The APK is a shell around the published web app (a Trusted Web Activity), so it only has to be
rebuilt when the shell changes: icon, name, address or permissions.

1. Create a signing key once, and keep it outside the repository:
   `keytool -genkeypair -keystore thirstradar.jks -alias thirstradar -keyalg RSA -keysize 4096 -validity 10000`
2. Add the repository secrets `KEYSTORE_BASE64` (`base64 -w0 thirstradar.jks`), `KEYSTORE_PASSWORD`,
   `KEY_ALIAS` and `KEY_PASSWORD`.
3. Run **Actions → Android APK → Run workflow**. A signed build appears under Releases; without the
   secrets you only get a test build.
4. To hide the address bar, publish the `assetlinks.json` shown in the run's summary at
   `https://<user>.github.io/.well-known/assetlinks.json`.

The app checks the repository's latest release for a newer `android-N` tag every 12 hours, downloads
the APK and asks the user to install it (Android asks once to allow installs from this app). It starts
switched off when Obtainium, F-Droid or a store installed it; the switch is on the app's update screen
(Settings → About → App updates, or `durstradar-android://updates`).

A fork also needs its own package name and address in `twa/app/build.gradle`.

</details>

## 🤝 Contributing

Contributions are licensed under GPL-3.0-or-later with the additional permission in
[`STORE-EXCEPTION.md`](STORE-EXCEPTION.md); by opening a pull request you agree to both. Source files
start with an SPDX header. Never commit keys or tokens. Everything in this repository is written in
English.

## 📄 License

[GPL-3.0-or-later](LICENSE) with a [store exception](STORE-EXCEPTION.md).
