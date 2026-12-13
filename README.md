<img src="assets/images/logo.png" width="160" alt="Logo">

# ThirstRadar / DurstRadar

Sag deinen Freunden, dass du gerade etwas trinkst, damit sie dazukommen. Ohne eigenen Server, ohne Konto bei irgendwem.

**Stand:** frühe Entwicklung, Android zuerst. Die Verschlüsselung ist noch von niemandem geprüft.

## So funktioniert es
- Dein Konto ist ein Schlüssel auf dem Gerät. Sichere ihn, niemand kann ihn zurücksetzen.
- Nachrichten sind Ende-zu-Ende verschlüsselt (NIP-44/NIP-59) und liegen auf öffentlichen Nostr-Relays.
- Die Relays sehen IP-Adresse, Zeitpunkt und Empfänger, nicht den Inhalt.

Plan und Grenzen: [PLAN.md](PLAN.md). Ab 16 Jahren (Branntwein in Deutschland ab 18).

## Entwickeln
Node 24, Java 17, Android-SDK.

    npm install
    npx expo run:android
    npm run typecheck && npm run lint && npm test

## Testen mit zwei Personen
    npm run testrelay         # Terminal 1
    npm run testmode          # Terminal 2
    adb reverse tcp:8081 tcp:8081 && adb reverse tcp:7777 tcp:7777

Im Browser `http://localhost:8081` öffnen.

## Lizenz
GPL-3.0-or-later ([LICENSE](LICENSE)) mit [Store-Ausnahme](LICENSE-EXCEPTION).
