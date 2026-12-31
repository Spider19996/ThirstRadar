// SPDX-License-Identifier: GPL-3.0-or-later
// Turns a push into a notification: who is drinking what, where and since when. The browser has
// already decrypted it. A push without content (from an older app) gets a general text.
self.addEventListener('install', () => self.skipWaiting());

// How long the network may take to answer before the kept version starts instead.
const PATIENCE = 1000;
/** The kept page, among the files in the cache 'app'. */
const PAGE = 'page';

/** The published page if it comes in time, or else the kept one. */
async function page(request) {
  // Every address of the app is the same page. Asked for as such it is there; under its own address the host says 404.
  const url = /\.\w+$/.test(new URL(request.url).pathname) ? request.url : self.registration.scope;
  const fresh = fetch(url, { cache: 'no-cache', credentials: 'same-origin' });
  const answer = await Promise.race([fresh.catch(() => null), new Promise((r) => setTimeout(r, PATIENCE, null))]);
  if (answer && answer.status < 500) return answer;
  return (await (await caches.open('app')).match(PAGE)) ?? fresh.catch(() => fetch(request));
}

// The app's own files carry their content's fingerprint in the name, so a stored one is never stale.
self.addEventListener('fetch', (event) => {
  // The page itself is always asked for anew, or a phone keeps showing the old version for a while.
  if (event.request.mode === 'navigate') {
    event.respondWith(page(event.request));
    return;
  }
  const { method, url } = event.request;
  if (method !== 'GET' || !['_expo/static/', 'assets/', 'start/'].some((folder) => url.startsWith(self.registration.scope + folder))) return;
  event.respondWith(
    caches.open('app').then(async (cache) => {
      const stored = await cache.match(url);
      if (stored) return stored;
      const fresh = await fetch(event.request);
      if (fresh.ok) await cache.put(url, fresh.clone());
      return fresh;
    }),
  );
});

/** The files a page consists of (see tools/files.mjs); with `lang`, without the languages nobody here reads. */
const filesOf = (html, lang) =>
  JSON.parse(html.match(/id="files">(.*?)<\/script>/)?.[1] ?? '[]').filter((f) => {
    const other = f.match(/\/(en|fr|es|it|nl)-\w+\.js$/)?.[1];
    return !lang || !other || other === lang;
  });

/** Keeps the published version. Its page comes last: what is kept is always complete. */
async function keep(lang) {
  const cache = await caches.open('app');
  const answer = await fetch('index.html', { cache: 'no-cache' });
  if (!answer.ok) throw new Error(`The page answers ${answer.status}`);
  const html = await answer.text();
  for (const file of filesOf(html, lang)) {
    if (await cache.match(file)) continue;
    const fresh = await fetch(file);
    if (!fresh.ok) throw new Error(`${file} answers ${fresh.status}`);
    await cache.put(file, fresh);
  }
  const before = await (await cache.match(PAGE))?.text();
  if (before === html) return;
  await cache.put(PAGE, new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
  if (!before) return;
  // The version before may still be open; anything older goes.
  const wanted = new Set([PAGE, ...filesOf(html), ...filesOf(before)].map((f) => new URL(f, self.location.href).href));
  for (const old of await cache.keys()) if (!wanted.has(old.url)) await cache.delete(old);
}
// One after the other, or two of them would tidy up behind each other's back.
let keeping = Promise.resolve();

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

const LANGS = ['de', 'en', 'fr', 'es', 'it', 'nl'];
const LOCALES = { de: 'de-DE', en: 'en-GB', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', nl: 'nl-NL' };
/** The browser's language, as far as the app has it. */
const languageOf = () => LANGS.find((l) => self.navigator.language.startsWith(l)) ?? 'en';

const DRINKS_ORDER = ['Bier', 'Radler', 'Wein', 'Alkoholfrei', 'Kaffee', 'Sekt', 'Longdrink', 'Likör', 'Schnaps', 'Pils', 'Helles', 'Weizen', 'Weißwein', 'Rotwein', 'Weinschorle', 'Glühwein', 'Champagner', 'Gin Tonic', 'Wodka Energy', 'Cola-Rum', 'Kräuterlikör', 'Wodka', 'Obstler', 'Wasser', 'Limo / Cola', 'Saft', 'Energy', 'Tee', 'Alkoholfreies Bier'];
// Drinks that read the same in a language are left out.
const DRINKS = {
  en: ['Beer', 'Shandy', 'Wine', 'Alcohol-free', 'Coffee', 'Sparkling wine', 'Long drink', 'Liqueur', 'Schnapps', 'Pilsner', 'Lager', 'Wheat beer', 'White wine', 'Red wine', 'Wine spritzer', 'Mulled wine', 'Champagne', 'Gin tonic', 'Vodka energy', 'Rum and coke', 'Herbal liqueur', 'Vodka', 'Fruit schnapps', 'Water', 'Soda / cola', 'Juice', 'Energy drink', 'Tea', 'Alcohol-free beer'],
  fr: ['Bière', 'Panaché', 'Vin', 'Sans alcool', 'Café', 'Vin mousseux', 'Long drink', 'Liqueur', 'Schnaps', 'Pils', 'Blonde', 'Bière de blé', 'Vin blanc', 'Vin rouge', 'Vin blanc allongé', 'Vin chaud', 'Champagne', 'Gin tonic', 'Vodka énergisante', 'Rhum-coca', 'Liqueur aux herbes', 'Vodka', 'Eau-de-vie de fruits', 'Eau', 'Soda / cola', 'Jus', 'Boisson énergisante', 'Thé', 'Bière sans alcool'],
  es: ['Cerveza', 'Clara', 'Vino', 'Sin alcohol', 'Café', 'Vino espumoso', 'Combinado', 'Licor', 'Aguardiente', 'Pilsner', 'Lager', 'Cerveza de trigo', 'Vino blanco', 'Vino tinto', 'Tinto de verano', 'Vino caliente', 'Champán', 'Gin tonic', 'Vodka con energética', 'Cuba libre', 'Licor de hierbas', 'Vodka', 'Aguardiente de frutas', 'Agua', 'Refresco / cola', 'Zumo', 'Bebida energética', 'Té', 'Cerveza sin alcohol'],
  it: ['Birra', 'Birra con limonata', 'Vino', 'Analcolico', 'Caffè', 'Spumante', 'Long drink', 'Liquore', 'Grappa', 'Pilsner', 'Lager', 'Birra di frumento', 'Vino bianco', 'Vino rosso', 'Vino spritz', 'Vin brulé', 'Champagne', 'Gin tonic', 'Vodka energy', 'Cuba libre', 'Amaro alle erbe', 'Vodka', 'Distillato di frutta', 'Acqua', 'Bibita / cola', 'Succo', 'Energy drink', 'Tè', 'Birra analcolica'],
  nl: ['Bier', 'Radler', 'Wijn', 'Alcoholvrij', 'Koffie', 'Mousserende wijn', 'Longdrink', 'Likeur', 'Borrel', 'Pils', 'Lager', 'Tarwebier', 'Witte wijn', 'Rode wijn', 'Wijnspritzer', 'Glühwein', 'Champagne', 'Gin-tonic', 'Wodka-energy', 'Rum-cola', 'Kruidenlikeur', 'Wodka', 'Vruchtenjenever', 'Water', 'Frisdrank / cola', 'Sap', 'Energiedrank', 'Thee', 'Alcoholvrij bier'],
};

// The same as on the buttons (src/lib/scolds.ts).
const SCOLD_ICONS = { forgot: '📝', late: '⏰', noshow: '👻', silent: '🔇', home: '🛋️', phone: '📱', plan: '🤡' };

// {name}, {drink}, {time}, {when}, {place} are filled in below.
const TEXT = {
  de: { someone: 'Jemand', map: 'Standort auf der Karte', since: 'seit {time} Uhr', clock: '{time} Uhr', checkin: '🍻 {name} trinkt {drink}', retract: '↩ {name} hat es zurückgenommen', meetup: '📅 {name} lädt ein: {drink}', edit: '✏️ {name} hat geändert: {drink}', end: '❌ {name} sagt ab: {drink}', reminder: '⏰ {drink} beginnt um {time} Uhr', by: 'von {name}', yes: 'kommt', maybe: 'kommt vielleicht', no: 'kommt nicht', post: '📷 {name} hat ein Bild gepostet', mood: 'zeigt eine neue Stimmung.', scold: '👆 {name} tadelt dich', scoldBody: 'Dein Getränk ist nirgends gemeldet, Schwarztrinker!', scold_late: 'Du bist zu spät, sogar die Schildkröte war schneller!', scold_noshow: 'Nicht da? Wir lästern dann mal über dich.', scold_silent: 'Meld dich, sonst verteilen wir dein Erbe!', scold_home: 'Dein Sofa und du, wann ist die Hochzeit?', scold_phone: 'Dein Handy braucht auch mal eine Pause von dir!', scold_plan: 'Dein Plan hat angerufen, er vermisst dich!', zim: '🫥 {name}: Du hast den Zimmermann gemacht', zimBody: 'Einfach abgehauen, ohne was zu sagen.', ask: '🥲 {name} fragt: Trinkst du immer alleine?', askBody: 'Tippe, um zu antworten.', accepted: '🍺 {name}: Dein Bier wartet', declined: '🔒 {name}: Jap, Privatparty', coming: '🏃 {name} ist dabei', cheers: '{emoji} {name} prostet dir zu', react: '{emoji} {name} hat auf dein {what} reagiert', beer: 'Bier', anyDrink: 'Getränk', appName: 'DurstRadar', news: '🍻 Bei deinen Freunden gibt es Neues.' },
  en: { someone: 'Somebody', map: 'location on the map', since: 'since {time}', clock: '{time}', checkin: '🍻 {name} is having {drink}', retract: '↩ {name} took it back', meetup: '📅 {name} invites you: {drink}', edit: '✏️ {name} changed: {drink}', end: '❌ {name} called off: {drink}', reminder: '⏰ {drink} starts at {time}', by: 'by {name}', yes: 'is coming', maybe: 'might come', no: 'is not coming', post: '📷 {name} posted a picture', mood: 'shows a new mood.', scold: '👆 {name} tells you off', scoldBody: 'Your drink is nowhere to be found, secret sipper!', scold_late: 'You are late, even the tortoise was faster!', scold_noshow: 'Not here? Then we will gossip about you.', scold_silent: 'Get in touch or we will share out your inheritance!', scold_home: 'You and your sofa, when is the wedding?', scold_phone: 'Your phone needs a break from you too!', scold_plan: 'Your plan called, it misses you!', zim: '🫥 {name}: You pulled a Zimmermann', zimBody: 'Left without saying a word.', ask: '🥲 {name} asks: Do you always drink alone?', askBody: 'Tap to answer.', accepted: '🍺 {name}: Your beer is waiting', declined: '🔒 {name}: Yep, private party', coming: '🏃 {name} is in', cheers: '{emoji} {name} says cheers', react: '{emoji} {name} reacted to your {what}', beer: 'beer', anyDrink: 'drink', appName: 'ThirstRadar', news: '🍻 News from your friends.' },
  fr: { someone: 'Quelqu’un', map: 'position sur la carte', since: 'depuis {time}', clock: '{time}', checkin: '🍻 {name} boit {drink}', retract: '↩ {name} a annulé', meetup: '📅 {name} t’invite : {drink}', edit: '✏️ {name} a modifié : {drink}', end: '❌ {name} annule : {drink}', reminder: '⏰ {drink} commence à {time}', by: 'de {name}', yes: 'vient', maybe: 'vient peut-être', no: 'ne vient pas', post: '📷 {name} a publié une photo', mood: 'affiche une nouvelle humeur.', scold: '👆 {name} te fait la leçon', scoldBody: 'Ton verre n’est déclaré nulle part, buveur clandestin !', scold_late: 'Tu es en retard, même la tortue a été plus rapide !', scold_noshow: 'Pas là ? Alors on va parler de toi.', scold_silent: 'Donne des nouvelles ou on partage ton héritage !', scold_home: 'Toi et ton canapé, c’est pour quand le mariage ?', scold_phone: 'Ton téléphone aussi a besoin d’une pause sans toi !', scold_plan: 'Ton plan a appelé, tu lui manques !', zim: '🫥 {name} : tu as fait un Zimmermann', zimBody: 'Parti sans dire un mot.', ask: '🥲 {name} demande : tu bois toujours tout seul ?', askBody: 'Touche pour répondre.', accepted: '🍺 {name} : ta bière t’attend', declined: '🔒 {name} : eh oui, soirée privée', coming: '🏃 {name} se joint à toi', cheers: '{emoji} {name} trinque avec toi', react: '{emoji} {name} a réagi à ta {what}', beer: 'bière', anyDrink: 'boisson', appName: 'ThirstRadar', news: '🍻 Du nouveau chez tes amis.' },
  es: { someone: 'Alguien', map: 'ubicación en el mapa', since: 'desde las {time}', clock: '{time}', checkin: '🍻 {name} está tomando {drink}', retract: '↩ {name} lo ha retirado', meetup: '📅 {name} te invita: {drink}', edit: '✏️ {name} ha cambiado: {drink}', end: '❌ {name} cancela: {drink}', reminder: '⏰ {drink} empieza a las {time}', by: 'de {name}', yes: 'viene', maybe: 'quizá venga', no: 'no viene', post: '📷 {name} ha publicado una foto', mood: 'muestra un nuevo estado de ánimo.', scold: '👆 {name} te regaña', scoldBody: 'Tu bebida no consta en ninguna parte, ¡bebedor clandestino!', scold_late: 'Llegas tarde, ¡hasta la tortuga fue más rápida!', scold_noshow: '¿No estás? Pues vamos a cotillear sobre ti.', scold_silent: '¡Da señales o repartimos tu herencia!', scold_home: 'Tú y tu sofá, ¿para cuándo la boda?', scold_phone: '¡Tu móvil también necesita descansar de ti!', scold_plan: 'Ha llamado tu plan, ¡te echa de menos!', zim: '🫥 {name}: has hecho un Zimmermann', zimBody: 'Te has ido sin decir nada.', ask: '🥲 {name} pregunta: ¿bebes siempre solo?', askBody: 'Toca para responder.', accepted: '🍺 {name}: tu cerveza te espera', declined: '🔒 {name}: sí, fiesta privada', coming: '🏃 {name} se apunta', cheers: '{emoji} {name} brinda contigo', react: '{emoji} {name} ha reaccionado a tu {what}', beer: 'cerveza', anyDrink: 'bebida', appName: 'ThirstRadar', news: '🍻 Hay novedades entre tus amigos.' },
  it: { someone: 'Qualcuno', map: 'posizione sulla mappa', since: 'dalle {time}', clock: '{time}', checkin: '🍻 {name} sta bevendo {drink}', retract: '↩ {name} ha ritirato', meetup: '📅 {name} ti invita: {drink}', edit: '✏️ {name} ha cambiato: {drink}', end: '❌ {name} annulla: {drink}', reminder: '⏰ {drink} inizia alle {time}', by: 'di {name}', yes: 'viene', maybe: 'forse viene', no: 'non viene', post: '📷 {name} ha pubblicato una foto', mood: 'mostra un nuovo umore.', scold: '👆 {name} ti rimprovera', scoldBody: 'Il tuo drink non risulta da nessuna parte, bevitore abusivo!', scold_late: 'Sei in ritardo, persino la tartaruga è stata più veloce!', scold_noshow: 'Non ci sei? Allora spettegoliamo su di te.', scold_silent: 'Fatti vivo o ci dividiamo la tua eredità!', scold_home: 'Tu e il tuo divano, a quando le nozze?', scold_phone: 'Anche il tuo telefono ha bisogno di una pausa da te!', scold_plan: 'Ha chiamato il tuo piano, gli manchi!', zim: '🫥 {name}: hai fatto uno Zimmermann', zimBody: 'Sei sparito senza dire una parola.', ask: '🥲 {name} chiede: bevi sempre da solo?', askBody: 'Tocca per rispondere.', accepted: '🍺 {name}: la tua birra ti aspetta', declined: '🔒 {name}: sì, festa privata', coming: '🏃 {name} si unisce', cheers: '{emoji} {name} brinda con te', react: '{emoji} {name} ha reagito alla tua {what}', beer: 'birra', anyDrink: 'bevuta', appName: 'ThirstRadar', news: '🍻 Novità dai tuoi amici.' },
  nl: { someone: 'Iemand', map: 'locatie op de kaart', since: 'sinds {time}', clock: '{time}', checkin: '🍻 {name} drinkt {drink}', retract: '↩ {name} heeft het ingetrokken', meetup: '📅 {name} nodigt je uit: {drink}', edit: '✏️ {name} heeft gewijzigd: {drink}', end: '❌ {name} zegt af: {drink}', reminder: '⏰ {drink} begint om {time}', by: 'van {name}', yes: 'komt', maybe: 'komt misschien', no: 'komt niet', post: '📷 {name} heeft een foto geplaatst', mood: 'toont een nieuwe stemming.', scold: '👆 {name} spreekt je aan', scoldBody: 'Je drankje staat nergens, zwartdrinker!', scold_late: 'Je bent te laat, zelfs de schildpad was sneller!', scold_noshow: 'Niet hier? Dan roddelen we even over je.', scold_silent: 'Laat wat horen, anders verdelen we je erfenis!', scold_home: 'Jij en je bank, wanneer is de bruiloft?', scold_phone: 'Je telefoon wil ook even pauze van jou!', scold_plan: 'Je plan heeft gebeld, het mist je!', zim: '🫥 {name}: je hebt een Zimmermann gedaan', zimBody: 'Zonder een woord vertrokken.', ask: '🥲 {name} vraagt: drink je altijd alleen?', askBody: 'Tik om te antwoorden.', accepted: '🍺 {name}: je bier wacht op je', declined: '🔒 {name}: jep, privéfeestje', coming: '🏃 {name} doet mee', cheers: '{emoji} {name} proost met je', react: '{emoji} {name} heeft gereageerd op je {what}', beer: 'bier', anyDrink: 'drankje', appName: 'ThirstRadar', news: '🍻 Nieuws van je vrienden.' },
};
const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (all, key) => vars[key] ?? all);

/** `lang` is a language code; `true` and `false` stand for German and English. */
function words(note, lang) {
  if (typeof lang !== 'string') lang = lang ? 'de' : 'en';
  const x = TEXT[lang] ?? TEXT.en;
  const locale = LOCALES[lang] ?? LOCALES.en;
  const time = new Date(note.at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const day = () => new Date(note.at).toLocaleString(locale, { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const known = DRINKS_ORDER.indexOf(note.drink);
  const drink = lang === 'de' || known < 0 ? note.drink : (DRINKS[lang] ?? DRINKS.en)[known];
  const name = note.name || x.someone;
  const place = note.place || (note.spot ? x.map : '');
  const f = (text, more = {}) => fill(text, { name, drink, time, ...more });
  if (note.kind === 'checkin') return { title: f(x.checkin), body: [place && `📍 ${place}`, f(x.since)].filter(Boolean).join(' · ') };
  if (note.kind === 'retract') return { title: f(x.retract), body: drink };
  if (note.kind === 'meetup') return { title: f(x.meetup, { drink: note.drink }), body: [day(), place].filter(Boolean).join(' · ') };
  if (note.kind === 'meetupEdit') return { title: f(x.edit, { drink: note.drink }), body: [day(), place].filter(Boolean).join(' · ') };
  if (note.kind === 'meetupEnd') return { title: f(x.end, { drink: note.drink }), body: [day(), place].filter(Boolean).join(' · ') };
  if (note.kind === 'reminder') return { title: f(x.reminder, { drink: note.drink }), body: [f(x.by), place].filter(Boolean).join(' · ') };
  if (note.kind === 'rsvp') return { title: `📅 ${name} ${x[note.drink] ?? ''}`, body: note.place || '' };
  if (note.kind === 'post') return { title: f(x.post), body: note.drink || '' };
  if (note.kind === 'mood') return { title: `${note.drink} ${name}`, body: x.mood };
  if (note.kind === 'scold') return { title: f(x.scold), body: `${SCOLD_ICONS[note.drink] ?? SCOLD_ICONS.forgot} ${x[`scold_${note.drink}`] ?? x.scoldBody}` };
  if (note.kind === 'zimmermann') return { title: f(x.zim), body: x.zimBody };
  if (note.kind === 'ask') return { title: f(x.ask), body: x.askBody };
  if (note.kind === 'accepted') return { title: f(x.accepted), body: [drink, place].filter(Boolean).join(' · ') };
  if (note.kind === 'declined') return { title: f(x.declined), body: drink };
  // With anything but a drink it is no cheers, only a reaction.
  const toast = !note.emoji || ['🍺', '🍻', '🥂', '🍷', '🍸', '🍹', '🥃', '🧉', '🍶', '🍾', '🥤', '☕', '🍵', '🧃', '🥛'].includes(note.emoji);
  const title =
    note.kind === 'coming'
      ? f(x.coming)
      : toast
        ? f(x.cheers, { emoji: note.emoji || '🍻' })
        : f(x.react, { emoji: note.emoji, what: note.drink === 'Bier' ? x.beer : x.anyDrink });
  return { title, body: [drink, place, f(x.clock)].filter(Boolean).join(' · ') };
}

async function show(note, lang) {
  if (note?.delay) await new Promise((done) => setTimeout(done, Math.min(note.delay, 10) * 1000));
  if (note?.kind) note.name = await nameFor(note);
  const x = TEXT[lang] ?? TEXT.en;
  const { title, body } = note?.kind ? words(note, lang) : { title: x.appName, body: x.news };
  await self.registration.showNotification(title, { body, icon: 'notification-icon.png', badge: 'notification-badge.png', tag: note?.kind === 'mood' ? `mood-${note.from}` : (note?.from ?? 'news'), renotify: true });
}

// The app itself asks for a notification, for what the local test friend does.
self.addEventListener('message', (event) => {
  if (event.data?.keep) {
    const kept = keeping.then(() => keep(event.data.keep)).then(() => true, () => false);
    keeping = kept;
    event.waitUntil(kept.then((ok) => event.ports[0]?.postMessage(ok)));
  }
  if (event.data?.note) event.waitUntil(show(event.data.note, languageOf()));
});

self.addEventListener('push', (event) => {
  let note;
  try {
    note = event.data?.json();
  } catch {}
  event.waitUntil(show(note, languageOf()));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((open) => (open[0] ? open[0].focus() : self.clients.openWindow('./'))),
  );
});
