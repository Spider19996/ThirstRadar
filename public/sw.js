// SPDX-License-Identifier: GPL-3.0-or-later
// Turns a push into a notification: who is drinking what, where and since when. The browser has
// already decrypted it. A push without content (from an older app) gets a general text.
self.addEventListener('install', () => self.skipWaiting());

// The app's own files carry their content's fingerprint in the name, so a stored one is never stale.
self.addEventListener('fetch', (event) => {
  // The page itself is always asked for anew, or a phone keeps showing the old version for a while.
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request.url, { cache: 'no-cache', credentials: 'same-origin' }).catch(() => fetch(event.request)));
    return;
  }
  if (event.request.method !== 'GET' || !event.request.url.includes('/_expo/static/')) return;
  event.respondWith(
    caches.open('app').then(async (cache) => {
      const stored = await cache.match(event.request);
      if (stored) return stored;
      const fresh = await fetch(event.request);
      if (fresh.ok) {
        await cache.put(event.request, fresh.clone());
        // Old versions go, oldest first.
        for (const old of (await cache.keys()).slice(0, -60)) await cache.delete(old);
      }
      return fresh;
    }),
  );
});

/** The app leaves the nicknames here; a notification may show them instead of the real name. */
async function nameFor(note) {
  try {
    const cached = await (await caches.open('notify')).match('names.json');
    const { mode, names, own } = cached ? await cached.json() : {};
    const known = (mode === 'username' ? own : names)?.[note.from];
    if (known) return known;
  } catch {}
  return note.name;
}

function words(note, german) {
  const time = new Date(note.at).toLocaleTimeString(german ? 'de-DE' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  const drinks = { 'Bier': 'Beer', 'Radler': 'Shandy', 'Wein': 'Wine', 'Alkoholfrei': 'Alcohol-free', 'Kaffee': 'Coffee', 'Sekt': 'Sparkling wine', 'Longdrink': 'Long drink', 'Likör': 'Liqueur', 'Schnaps': 'Schnapps', 'Pils': 'Pilsner', 'Helles': 'Lager', 'Weizen': 'Wheat beer', 'Kölsch / Alt': 'Kölsch / Alt', 'Weißwein': 'White wine', 'Rotwein': 'Red wine', 'Rosé': 'Rosé', 'Weinschorle': 'Wine spritzer', 'Glühwein': 'Mulled wine', 'Prosecco': 'Prosecco', 'Champagner': 'Champagne', 'Mojito': 'Mojito', 'Caipirinha': 'Caipirinha', 'Aperol Spritz': 'Aperol Spritz', 'Gin Tonic': 'Gin tonic', 'Wodka Energy': 'Vodka energy', 'Cola-Rum': 'Rum and coke', 'Kräuterlikör': 'Herbal liqueur', 'Wodka': 'Vodka', 'Korn': 'Korn', 'Tequila': 'Tequila', 'Obstler': 'Fruit schnapps', 'Wasser': 'Water', 'Limo / Cola': 'Soda / cola', 'Saft': 'Juice', 'Energy': 'Energy drink', 'Tee': 'Tea', 'Alkoholfreies Bier': 'Alcohol-free beer' };
  const drink = german ? note.drink : (drinks[note.drink] ?? note.drink);
  const name = note.name || (german ? 'Jemand' : 'Somebody');
  const place = note.place || (note.spot ? (german ? 'Standort auf der Karte' : 'location on the map') : '');
  if (note.kind === 'checkin')
    return {
      title: german ? `🍻 ${name} trinkt ${drink}` : `🍻 ${name} is having ${drink}`,
      body: [place && `📍 ${place}`, german ? `seit ${time} Uhr` : `since ${time}`].filter(Boolean).join(' · '),
    };
  if (note.kind === 'retract')
    return { title: german ? `↩ ${name} hat es zurückgenommen` : `↩ ${name} took it back`, body: drink };
  if (note.kind === 'meetup') {
    const when = new Date(note.at).toLocaleString(german ? 'de-DE' : 'en-GB', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return { title: german ? `📅 ${name} lädt ein: ${note.drink}` : `📅 ${name} invites you: ${note.drink}`, body: [when, place].filter(Boolean).join(' · ') };
  }
  if (note.kind === 'meetupEdit') {
    const when = new Date(note.at).toLocaleString(german ? 'de-DE' : 'en-GB', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return { title: german ? `✏️ ${name} hat geändert: ${note.drink}` : `✏️ ${name} changed: ${note.drink}`, body: [when, place].filter(Boolean).join(' · ') };
  }
  if (note.kind === 'meetupEnd') {
    const when = new Date(note.at).toLocaleString(german ? 'de-DE' : 'en-GB', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return { title: german ? `❌ ${name} sagt ab: ${note.drink}` : `❌ ${name} called off: ${note.drink}`, body: [when, place].filter(Boolean).join(' · ') };
  }
  if (note.kind === 'reminder')
    return { title: german ? `⏰ ${note.drink} beginnt um ${time} Uhr` : `⏰ ${note.drink} starts at ${time}`, body: [german ? `von ${name}` : `by ${name}`, place].filter(Boolean).join(' · ') };
  if (note.kind === 'rsvp') {
    const says = { yes: german ? 'kommt' : 'is coming', maybe: german ? 'kommt vielleicht' : 'might come', no: german ? 'kommt nicht' : 'is not coming' }[note.drink] ?? '';
    return { title: `📅 ${name} ${says}`, body: note.place || '' };
  }
  if (note.kind === 'post')
    return { title: german ? `📷 ${name} hat ein Bild gepostet` : `📷 ${name} posted a picture`, body: note.drink || '' };
  if (note.kind === 'mood')
    return { title: `${note.drink} ${name}`, body: german ? 'zeigt eine neue Stimmung.' : 'shows a new mood.' };
  if (note.kind === 'scold')
    return { title: german ? `👆 ${name} tadelt dich` : `👆 ${name} tells you off`, body: german ? 'Vergessen, dein Getränk einzutragen?' : 'Forgot to log your drink?' };
  if (note.kind === 'zimmermann')
    return { title: german ? `🫥 ${name}: Du hast den Zimmermann gemacht` : `🫥 ${name}: You pulled a Zimmermann`, body: german ? 'Einfach abgehauen, ohne was zu sagen.' : 'Left without saying a word.' };
  if (note.kind === 'ask')
    return { title: german ? `🥲 ${name} fragt: Trinkst du immer alleine?` : `🥲 ${name} asks: Do you always drink alone?`, body: german ? 'Tippe, um zu antworten.' : 'Tap to answer.' };
  if (note.kind === 'accepted')
    return { title: german ? `🍺 ${name}: Dein Bier wartet` : `🍺 ${name}: Your beer is waiting`, body: [drink, place].filter(Boolean).join(' · ') };
  if (note.kind === 'declined')
    return { title: german ? `🔒 ${name}: Jap, Privatparty` : `🔒 ${name}: Yep, private party`, body: drink };
  // With anything but a drink it is no cheers, only a reaction.
  const toast = !note.emoji || ['🍺', '🍻', '🥂', '🍷', '🍸', '🍹', '🥃', '🧉', '🍶', '🍾', '🥤', '☕', '🍵', '🧃', '🥛'].includes(note.emoji);
  const mine = note.drink === 'Bier';
  const title =
    note.kind === 'coming'
      ? german ? `🏃 ${name} ist dabei` : `🏃 ${name} is in`
      : toast
        ? german ? `${note.emoji || '🍻'} ${name} prostet dir zu` : `${note.emoji || '🍻'} ${name} says cheers`
        : german ? `${note.emoji} ${name} hat auf dein ${mine ? 'Bier' : 'Getränk'} reagiert` : `${note.emoji} ${name} reacted to your ${mine ? 'beer' : 'drink'}`;
  return { title, body: [drink, place, german ? `${time} Uhr` : time].filter(Boolean).join(' · ') };
}

async function show(note, german) {
  if (note?.delay) await new Promise((done) => setTimeout(done, Math.min(note.delay, 10) * 1000));
  if (note?.kind) note.name = await nameFor(note);
  const { title, body } = note?.kind
    ? words(note, german)
    : { title: german ? 'DurstRadar' : 'ThirstRadar', body: german ? '🍻 Bei deinen Freunden gibt es Neues.' : '🍻 News from your friends.' };
  await self.registration.showNotification(title, { body, icon: 'notification-icon.png', badge: 'notification-badge.png', tag: note?.kind === 'mood' ? `mood-${note.from}` : (note?.from ?? 'news'), renotify: true });
}

// The app itself asks for a notification, for what the local test friend does.
self.addEventListener('message', (event) => {
  if (event.data?.note) event.waitUntil(show(event.data.note, self.navigator.language.startsWith('de')));
});

self.addEventListener('push', (event) => {
  const german = self.navigator.language.startsWith('de');
  let note;
  try {
    note = event.data?.json();
  } catch {}
  event.waitUntil(show(note, german));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((open) => (open[0] ? open[0].focus() : self.clients.openWindow('./'))),
  );
});
