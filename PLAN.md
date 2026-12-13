# DurstRadar: Gesamtplan

Stand 13.12.2026. Sag deinen Freunden, dass du gerade etwas trinkst, damit sie dazukommen.
(Deutsch „DurstRadar“, sonst „ThirstRadar“, Paket `org.durstradar.app`.)

## 1. Rahmen
- **Android zuerst.** Web als zweite Oberfläche, iOS erst mit Testgerät.
- **Ab 16.** Hinweis: in Deutschland gelten für Branntwein-Getränke 18.
- **Kein eigener Server.** Nachrichten sind Ende-zu-Ende verschlüsselt (NIP-44, verpackt nach NIP-59) und liegen auf öffentlichen Nostr-Relays („Briefkästen“). Ein eigenes Relay ist freiwillig.
- **Konto:** Schlüsselpaar auf dem Gerät. Sicherung als QR oder im Passwortmanager. Kein Reset möglich.
- **GPL-3.0-or-later** mit Store-Ausnahme. Expo/React Native, TypeScript.

## 2. Funktionen
✅ gebaut und getestet (automatisch oder auf dem Gerät) · 🟡 gebaut, noch nicht vollständig geprüft · ⬜ offen. Zahl = Etappe.

| Funktion | Etappe | Stand |
|---|---|---|
| Konto anlegen, sichern, wiederherstellen, löschen | 1 | 🟡 |
| Freunde per Einladungslink/QR, annehmen, entfernen, blockieren, Code erneuern | 1 | ✅ |
| QR-Scanner in der App | 1 | 🟡 |
| Check-in mit Getränk, Ort, Standort (4 h), „Bin dabei“, „Prost“ | 1 | ✅ |
| Standardgetränk mit einem Tipp | 1 | 🟡 |
| Karte in der App | 1 | ✅ |
| Umschalten auf Satellit und Gelände | 1 | 🟡 |
| Freunde lokal umbenennen (Spitzname) | 1 | ✅ |
| Demo-Modus zu zweit (Wegwerf-Konten, vom echten Konto getrennt) | 1 | 🟡 |
| Eigene Popups | 1 | ✅ |
| Eigener Briefkasten eintragbar | 1 | 🟡 |
| Push auf Android | 2 | ⬜ |
| Push im Browser | 2 | ⬜ |
| Stummschalten, Ruhezeiten | 2 | ⬜ |
| Gruppen, Check-in nur an Gruppen | 3 | ⬜ |
| WhatsApp-Knopf statt eigenem Chat (Nummer nur auf dem Gerät) | 1 | 🟡 |
| Treffen mit Zeit, Zusagen, Erinnerung | 4 | ⬜ |
| „Freund in deiner Nähe“ (freiwillig) | 4 | ⬜ |
| Profilbild (selbst gewählt, sonst Standardbild), ausblendbar | 5 | 🟡 |
| Verlauf für Freunde sichtbar, abschaltbar (Opt-out; DSGVO prüfen, Art. 25 spricht für Opt-in) | 6 | 🟡 |
| Eigene Getränke, Bewertungen, Fotos | 5 | ⬜ |
| Rangliste und Abzeichen (nie für Trinkmenge) | 6 | 🟡 |
| Verlauf mit Karte, Nachtragen und Löschen (nur auf dem Gerät) | 6 | 🟡 |
| Englisch, Offline-Anzeige | 7 | ⬜ |
| Veröffentlichung Android und Web | 7 | ⬜ |

## 3. Etappen
Fertig heißt: Typprüfung, Lint und Tests laufen, und das Abnahmekriterium ist auf dem Gerät durchgespielt.

1. **Kern (fast fertig).** Offen: QR-Scanner; Zwei-Personen-Ablauf auf dem Handy mit dem neuen Weg; Test mit öffentlichen Relays.
   *Abnahme:* zwei Geräte befreunden sich und sehen Check-in und Antwort; Neuinstallation stellt Freunde wieder her.
2. **Push.** Zuerst Prototyp: Absender schickt selbst über Expo (braucht Expo-Konto und Firebase). Push ohne Inhalt („Neues bei DurstRadar“), Inhalt kommt verschlüsselt über das Relay. Problem lösen, dass entfernte Freunde das Token behalten; gelingt das nicht, eine kleine Weckstelle oder UnifiedPush. Browser: Benachrichtigung bei offenem Tab, dann Web Push (VAPID), sofern die Push-Dienste den direkten Versand erlauben.
   *Abnahme:* Push kommt bei geschlossener App an; nach dem Entfernen nicht mehr.
3. **Gruppen** (kein eigener Chat). Gruppen als verschlüsselte Mitgliederliste beim Gründer; Check-ins einzeln an jedes Mitglied; höchstens 30 Mitglieder.
   *Abnahme:* Nichtmitglieder erhalten nichts.
4. **Treffen und Nähe.** Treffen als Nachrichten mit Zu-/Absagen, Erinnerung lokal auf dem Gerät. Nähe nur mit Zustimmung, grob, ohne Verlauf.
5. **Getränke und Bilder.** Bilder verkleinern, Metadaten entfernen, verschlüsselt ablegen; dafür braucht es einen Dateispeicher (z. B. Blossom-Server), vorher entscheiden.
6. **Statistik und Abzeichen.** Alles lokal berechnet; Sicherung mit dem Konto.
7. **Veröffentlichung.** Release-Build, CI, signierte APK auf GitHub, Web-Version auf GitHub/Codeberg Pages, Datenschutzerklärung; danach F-Droid und Play Store (Altersfreigabe laut Store-Fragebogen).

## 4. Testen
- `npm test`: Zwei-Personen-Ablauf gegen ein Relay im Testprozess, prüft auch, dass auf dem Relay nichts lesbar ist.
- `npm run testrelay` und `npm run testmode`: Handy (per USB, `adb reverse` für 8081 und 7777) und Browser nutzen ein lokales Relay. Nur in Entwickler-Builds.
- Die blaue Leiste in Entwickler-Builds ist der Nachlade-Hinweis; Release-Builds haben sie nicht.

## 5. Grenzen und Risiken
- Öffentliche Relays garantieren nichts und können drosseln oder löschen. Die App nutzt drei; die Freundesliste wird als verschlüsselte Sicherung abgelegt.
- Relays sehen IP-Adresse, Zeitpunkt und Empfänger, nicht den Inhalt.
- Keine Moderation möglich: Nutzer blockieren und blenden selbst aus. Für App Stores kann das ein Hindernis sein.
- Die Verschlüsselung ist noch von niemandem geprüft worden; das Protokoll hat keine Vorwärtsgeheimhaltung (wer den Schlüssel stiehlt, liest auch gespeicherte alte Pakete).
- Im Browser ist der Schlüssel schlechter geschützt als auf Android.
- Kartenkacheln kommen von OpenStreetMap, OpenTopoMap und Esri (Satellit); deren Nutzungsregeln gelten. Für die Esri-Bilder vor der Veröffentlichung die Bedingungen prüfen.
- Namensrechte sind nicht geprüft.
- Admin-Konten und Server-Verbund entfallen.
