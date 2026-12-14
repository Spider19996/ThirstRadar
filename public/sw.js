// SPDX-License-Identifier: GPL-3.0-or-later
// Turns a push into a notification: who is drinking what, where and since when. The browser has
// already decrypted it. A push without content (from an older app) gets a general text.
self.addEventListener('install', () => self.skipWaiting());

function words(note, german) {
  const time = new Date(note.at).toLocaleTimeString(german ? 'de-DE' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  const drinks = { Bier: 'Beer', Radler: 'Shandy', Wein: 'Wine', Alkoholfrei: 'Alcohol-free', Kaffee: 'Coffee' };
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
  const title =
    note.kind === 'coming'
      ? german ? `🏃 ${name} ist dabei` : `🏃 ${name} is in`
      : german ? `🍻 ${name} prostet dir zu` : `🍻 ${name} says cheers`;
  return { title, body: [drink, place, german ? `${time} Uhr` : time].filter(Boolean).join(' · ') };
}

self.addEventListener('push', (event) => {
  const german = self.navigator.language.startsWith('de');
  let note;
  try {
    note = event.data?.json();
  } catch {}
  const { title, body } = note?.kind
    ? words(note, german)
    : { title: german ? 'DurstRadar' : 'ThirstRadar', body: german ? '🍻 Bei deinen Freunden gibt es Neues.' : '🍻 News from your friends.' };
  event.waitUntil(self.registration.showNotification(title, { body, icon: 'icon.png', tag: note?.from ?? 'news', renotify: true }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((open) => (open[0] ? open[0].focus() : self.clients.openWindow('./'))),
  );
});
