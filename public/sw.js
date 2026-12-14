// SPDX-License-Identifier: GPL-3.0-or-later
// Shows a fixed text for every push; the push itself carries nothing.
self.addEventListener('push', (event) => {
  const german = self.navigator.language.startsWith('de');
  event.waitUntil(
    self.registration.showNotification(german ? 'DurstRadar' : 'ThirstRadar', {
      body: german ? '🍻 Bei deinen Freunden gibt es Neues.' : '🍻 News from your friends.',
      icon: 'icon.png',
      tag: 'news',
      renotify: true,
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((open) => (open[0] ? open[0].focus() : self.clients.openWindow('./'))),
  );
});
