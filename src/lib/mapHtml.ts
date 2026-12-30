// SPDX-License-Identifier: GPL-3.0-or-later
// Self-contained Leaflet page, shown in a WebView on Android and an iframe on the web.
import { t } from '@/lib/i18n';
import { palette } from '@/lib/theme';
import { groupMarkers, type Marker } from './geo';
import { later } from './later';

/** The map program itself; `Map` puts it where the page has this mark. */
export const leaflet = later(() => import('./leaflet.generated').then(({ leafletCss, leafletJs }) => `<style>${leafletCss}</style>\n<script>${leafletJs}</script>`));
export const LEAFLET_HERE = '<!--leaflet-->';

/** The map view chosen last: kept by the app, because the map page itself may not store anything. */
export const rememberedLayer = () => {
  try {
    return localStorage.getItem('mapLayer') || 'Karte';
  } catch {
    return 'Karte';
  }
};

/** What is switched off on the map, kept the same way: 'crowd', 'names', 'me', 'home', 'spots'. */
export const rememberedHidden = (): string[] => {
  try {
    const hidden: unknown = JSON.parse(localStorage.getItem('mapHidden') || '[]');
    return Array.isArray(hidden) ? hidden.filter((h): h is string => typeof h === 'string') : [];
  } catch {
    return [];
  }
};

/** `log`: many entries at once, drawn together by how close they are on screen; a tap opens a card. `switches`: everything on the map can be shown and hidden one by one. `own`: your places, with a button of their own. `pick`: a tap on the map chooses a spot. `navigate`: a tap on a marker reports its position. */
export function mapHtml(
  markers: Marker[],
  focus?: Marker,
  { pick = false, navigate = false, me, pin = false, own = [], switches = false, log = false }: { log?: boolean; pick?: boolean; navigate?: boolean; me?: { lat: number; lng: number }; pin?: boolean; own?: { lat: number; lng: number; name: string; icon: string; home?: boolean }[]; switches?: boolean } = {},
) {
  // Names and places come from other people: keep them out of the markup and insert them as text.
  const data = JSON.stringify(log ? markers : groupMarkers(markers)).replace(/</g, '\\u003c');
  const c = palette;
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
${LEAFLET_HERE}
<style>html,body,#map{height:100%;margin:0}.pin{font-size:30px;line-height:36px;text-align:center}.pin i{position:absolute;top:-4px;right:-6px;box-sizing:border-box;min-width:18px;padding:0 4px;border-radius:9px;background:#231c0a;color:#fff;font:bold 12px/18px sans-serif}.leaflet-tooltip{white-space:pre}</style>
<style>#find{position:absolute;bottom:26px;left:8px;right:8px;z-index:1000;font:15px sans-serif}#find .bar{display:flex;gap:6px}#find input{box-sizing:border-box;flex:1;min-width:0;padding:10px 12px;border:2px solid ${c.accent};border-radius:12px;font-size:16px;background:${c.card};color:${c.text}}#find button{border:0;border-radius:12px;background:${c.accent};color:${c.onAccent};font-size:18px;padding:0 14px}.ok{display:block;margin-top:8px;width:100%;border:0;border-radius:10px;background:${c.accent};color:${c.onAccent};font:bold 15px sans-serif;padding:10px}#hits{margin:0 0 4px;padding:0;max-height:40vh;overflow:auto;list-style:none;background:${c.card};color:${c.text};border-radius:12px;overflow:hidden;box-shadow:0 2px 8px #0004}#hits li{padding:10px 12px;border-top:1px solid #0002;cursor:pointer}#hits li:first-child{border-top:0}.leaflet-bar a,.leaflet-bar a:hover,.leaflet-control-layers,.leaflet-popup-content-wrapper,.leaflet-popup-tip,.leaflet-tooltip,.leaflet-container .leaflet-control-attribution,.leaflet-control-attribution a{background:${c.card};color:${c.text};border-color:${c.bg}}.leaflet-tooltip-top:before{border-top-color:${c.card}}.leaflet-tooltip-bottom:before{border-bottom-color:${c.card}}.leaflet-bar a.leaflet-disabled,.leaflet-bar a.leaflet-disabled:hover{background:${c.card};color:${c.dim}}.leaflet-bar a.places{font-size:16px}.leaflet-bar a.places.off{filter:grayscale(1);color:${c.dim}}.leaflet-bar a.places.off span{opacity:.4}.nonames .leaflet-tooltip{display:none}.leaflet-left .leaflet-control-scale{margin:0}.leaflet-control-scale-line{box-sizing:border-box;padding:0 5px;border:0;border-bottom:2px solid ${c.accent};background:${c.card};color:${c.text};font:12px/16px sans-serif;text-align:center;text-shadow:none}.leaflet-control-layers label{font:15px/28px sans-serif}.leaflet-control-layers input{accent-color:${c.accent}}</style>
<style>#card{position:absolute;bottom:8px;left:8px;right:8px;z-index:1100;box-sizing:border-box;max-height:70%;overflow:auto;padding:12px;border-radius:14px;background:${c.card};color:${c.text};box-shadow:0 2px 10px #0006;font:15px sans-serif}#card[hidden]{display:none}#card .head{display:flex;align-items:center;gap:8px;font-weight:bold;font-size:17px}#card .head span{flex:1}#card .icons{display:flex;flex-wrap:wrap;gap:4px 14px;margin:8px 0;font-size:18px}#card .when{color:${c.dim};font-size:13px}#card ul{margin:8px 0 0;padding:0;list-style:none}#card li{padding:6px 0;border-top:1px solid #8884}#card .row{display:flex;gap:8px;margin-top:10px}#card button{border:0;border-radius:10px;background:${c.accent};color:${c.onAccent};font:bold 15px sans-serif;padding:10px}#card .row button{flex:1}#card .head button{background:none;color:${c.dim};padding:0 4px;font-size:20px}</style>
</head><body><div id="find"><ul id="hits"></ul><div class="bar"><input id="q" type="search" enterkeyhint="search" placeholder="${t('Ort oder Adresse suchen').replace(/"/g, '')}"><button id="go" type="button" aria-label="${t('Suchen').replace(/"/g, '')}">🔍</button></div></div><div id="map"></div><div id="card" hidden></div><script>
const markers = ${data};
const map = L.map('map', { attributionControl: false });
// Without the default prefix there is no link that would leave the map.
L.control.attribution({ prefix: false }).addTo(map);
// How far a stretch of the map is, at the bottom left below the search, looking like the note on the right.
L.control.scale({ imperial: false, maxWidth: 90 }).addTo(map);
const focus = ${JSON.stringify(focus ? [focus.lat, focus.lng] : null)};
const layers = {
  'Karte': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }),
  'Satellit': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 19, attribution: 'Bilder &copy; Esri, Maxar, Earthstar Geographics' }),
  'Gelände': L.tileLayer('https://tile.opentopomap.org/{z}/{x}/{y}.png',
    { maxZoom: 17, attribution: '&copy; OpenStreetMap, SRTM, OpenTopoMap (CC-BY-SA)' }),
};
// The chosen view is remembered where the page may store something.
const names = ${JSON.stringify([t('Karte'), t('Satellit'), t('Gelände')])};
// The page has no storage of its own (it is sandboxed): the app around it keeps the choice.
const chosenLayer = ${JSON.stringify(rememberedLayer())};
(layers[chosenLayer] || layers['Karte']).addTo(map);
const choice = L.control.layers({ [names[0]]: layers['Karte'], [names[1]]: layers['Satellit'], [names[2]]: layers['Gelände'] }).addTo(map);
map.on('baselayerchange', (e) => { if (!window.ReactNativeWebView) window.parent.postMessage(JSON.stringify({ layer: Object.keys(layers).find((k) => layers[k] === e.layer) }), '*'); });
const icon = L.divIcon({ className: 'pin', html: '🍺', iconSize: [36, 36], iconAnchor: [18, 30] });
const post = (p) => {
  const data = JSON.stringify({ lat: p.lat, lng: p.wrap().lng });
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(data);
  else window.parent.postMessage(data, '*');
};
// What can be switched off, each in a group of its own.
const hidden = new Set(${JSON.stringify(switches ? rememberedHidden().filter((h) => !(focus && h === 'crowd')) : []).replace(/</g, '\\u003c')});
const groups = { crowd: L.layerGroup(), names: L.layerGroup(), me: L.layerGroup(), home: L.layerGroup(), spots: L.layerGroup() };
// The names are no layer: they hide by a class on the map.
groups.names.on('add', () => map.getContainer().classList.remove('nonames'));
groups.names.on('remove', () => map.getContainer().classList.add('nonames'));
if (hidden.has('names')) map.getContainer().classList.add('nonames');
if (!${log}) for (const m of markers) {
  const text = document.createElement('b');
  text.textContent = m.labels.slice(0, 5).join('\\n') + (m.labels.length > 5 ? '\\n+ ' + (m.labels.length - 5) + ' ${t('weitere')}' : '');
  const pin = L.divIcon({ className: 'pin', html: m.icon + (m.count > 1 ? '<i>' + m.count + '</i>' : ''), iconSize: [36, 36], iconAnchor: [18, 30] });
  const marker = L.marker([m.lat, m.lng], { icon: pin }).addTo(groups.crowd).bindTooltip(text, { permanent: true, direction: 'top', offset: [0, -24], interactive: ${navigate} });
  if (${navigate}) marker.on('click', () => post(marker.getLatLng()));
}
// Your own places: their names stand below the pin, so that a friend who is there keeps the room above.
const own = ${JSON.stringify(own.map(({ lat, lng, name, icon, home }) => ({ lat, lng, name, icon, home: !!home }))).replace(/</g, '\\u003c')};
for (const o of own) {
  const text = document.createElement('span');
  text.textContent = o.name;
  const face = document.createElement('span');
  face.textContent = o.icon;
  const marker = L.marker([o.lat, o.lng], { icon: L.divIcon({ className: 'pin', html: face, iconSize: [36, 36], iconAnchor: [18, 30] }), zIndexOffset: -500 })
    .bindTooltip(text, { permanent: true, direction: 'bottom', offset: [0, 6], interactive: ${navigate} });
  if (${navigate}) marker.on('click', () => post(marker.getLatLng()));
  marker.addTo(o.home ? groups.home : groups.spots);
}
if (focus) map.setView(focus, 17);
else if (markers.length) map.fitBounds(markers.map((m) => [m.lat, m.lng]), { padding: [60, 60], maxZoom: 16 });
// Nobody is out: your own places, or else where you are.
else if (own.length) map.fitBounds(own.map((o) => [o.lat, o.lng]), { padding: [60, 60], maxZoom: 16 });
else if (${!!me}) map.setView(${JSON.stringify(me ? [me.lat, me.lng] : null)}, 15);
else map.setView([51.2, 10.4], 6);
// Where you are, as a blue pin that stands apart from the drinks.
if (${!!me}) {
  const self = L.divIcon({ className: '', iconSize: [30, 42], iconAnchor: [15, 41],
    html: '<svg width="30" height="42" viewBox="0 0 30 42"><path d="M15 41C11 33 2 24 2 15a13 13 0 0 1 26 0c0 9-9 18-13 26z" fill="#1a73e8" stroke="#fff" stroke-width="2"/><circle cx="15" cy="15" r="5" fill="#fff"/></svg>' });
  L.marker(${JSON.stringify(me ? [me.lat, me.lng] : null)}, { icon: self, zIndexOffset: -1000, title: ${JSON.stringify(t('Dein Standort'))}, keyboard: false }).addTo(groups.me);
}
for (const [id, group] of Object.entries(groups)) if (!hidden.has(id)) group.addTo(map);
if (${switches}) {
  const titles = ${JSON.stringify({ crowd: t('Gerade unterwegs'), names: t('Namen'), me: t('Dein Standort'), home: t('Zuhause'), spots: t('Meine Orte') })};
  const mine = [own.some((o) => o.home) && 'home', own.some((o) => !o.home) && 'spots'].filter(Boolean);
  for (const id of ['crowd', 'names', 'me', ...mine]) choice.addOverlay(groups[id], titles[id]);
  let draw = () => {};
  map.on('overlayadd overlayremove', (e) => {
    const id = Object.keys(groups).find((k) => groups[k] === e.layer);
    if (e.type === 'overlayadd') hidden.delete(id); else hidden.add(id);
    draw();
    if (!window.ReactNativeWebView) window.parent.postMessage(JSON.stringify({ hidden: [...hidden] }), '*');
  });
  // One tap for home and places together.
  if (mine.length) {
    const toggle = L.control({ position: 'topleft' });
    toggle.onAdd = () => {
      const bar = L.DomUtil.create('div', 'leaflet-bar');
      const button = L.DomUtil.create('a', 'places', bar);
      button.href = '#';
      button.setAttribute('role', 'button');
      button.title = ${JSON.stringify(t('Meine Orte ein- oder ausblenden'))};
      button.setAttribute('aria-label', button.title);
      button.innerHTML = '<span>📍</span>';
      const shown = () => mine.some((id) => map.hasLayer(groups[id]));
      draw = () => {
        button.classList.toggle('off', !shown());
        button.setAttribute('aria-pressed', String(shown()));
      };
      L.DomEvent.disableClickPropagation(bar);
      L.DomEvent.on(button, 'click', (e) => {
        L.DomEvent.preventDefault(e);
        const hide = shown();
        for (const id of mine) if (hide) groups[id].remove(); else groups[id].addTo(map);
      });
      draw();
      return bar;
    };
    toggle.addTo(map);
  }
}
// A log: what would overlap on the screen is one pin with a count, drawn anew at every zoom.
if (${log}) {
  const card = document.getElementById('card');
  L.DomEvent.disableClickPropagation(card);
  L.DomEvent.disableScrollPropagation(card);
  const add = (parent, tag, text, className) => {
    const el = parent.appendChild(document.createElement(tag));
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  };
  const close = () => { card.hidden = true; };
  const open = (all) => {
    card.textContent = '';
    const head = add(card, 'div', undefined, 'head');
    add(head, 'span', all.length === 1 ? all[0].label : ${JSON.stringify(t('{n} Getränke'))}.replace('{n}', all.length));
    const x = add(head, 'button', '✕');
    x.setAttribute('aria-label', ${JSON.stringify(t('Schließen'))});
    x.onclick = close;
    let list;
    if (all.length > 1) {
      const icons = add(card, 'div', undefined, 'icons');
      const counts = new Map();
      for (const m of all) counts.set(m.icon, (counts.get(m.icon) || 0) + 1);
      for (const [face, n] of [...counts].sort((a, b) => b[1] - a[1])) add(icons, 'span', face + ' ' + n);
      // The entries come newest first.
      add(card, 'div', ${JSON.stringify(t('Zuletzt: {what}'))}.replace('{what}', () => all[0].label), 'when');
    }
    const row = add(card, 'div', undefined, 'row');
    if (all.length > 1) {
      const more = add(row, 'button', ${JSON.stringify(t('Einträge zeigen'))});
      more.onclick = () => {
        if (list) { list.remove(); list = null; return; }
        list = add(card, 'ul');
        for (const m of all) add(list, 'li', m.icon + ' ' + m.label);
      };
    }
    add(row, 'button', ${JSON.stringify(t('Route'))}).onclick = () => post(L.latLng(all[0].lat, all[0].lng));
    card.hidden = false;
  };
  const pins = L.layerGroup().addTo(map);
  const draw = () => {
    close();
    pins.clearLayers();
    const clusters = [];
    for (const m of markers) {
      const at = map.project([m.lat, m.lng]);
      const near = clusters.find((c) => c.at.distanceTo(at) < 48);
      if (near) near.all.push(m);
      else clusters.push({ at, all: [m] });
    }
    for (const { all } of clusters) {
      const face = all.every((m) => m.icon === all[0].icon) ? all[0].icon : '🍻';
      const pin = L.divIcon({ className: 'pin', html: face + (all.length > 1 ? '<i>' + all.length + '</i>' : ''), iconSize: [36, 36], iconAnchor: [18, 30] });
      L.marker([all[0].lat, all[0].lng], { icon: pin }).on('click', () => open(all)).addTo(pins);
    }
  };
  map.on('zoomend', draw);
  map.on('click', close);
  draw();
}
// The pin can be set by tapping and moved by dragging.
let chosen;
const put = (latlng) => {
  if (chosen) chosen.setLatLng(latlng);
  else {
    chosen = L.marker(latlng, { icon, draggable: true }).addTo(map);
    chosen.on('dragend', () => post(chosen.getLatLng()));
  }
};
if (${pick}) {
  map.on('click', (e) => { put(e.latlng); post(e.latlng); });
  if (${pin} && focus) put(L.latLng(focus));
}
// Search by name or address (OpenStreetMap Nominatim): a result moves the map, in pick mode also the pin.
const box = document.getElementById('q');
const hits = document.getElementById('hits');
L.DomEvent.disableClickPropagation(document.getElementById('find'));
let found;
const search = async () => {
  if (!box.value.trim()) return;
  hits.textContent = '';
  try {
    const rows = await (await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=' + encodeURIComponent(box.value.trim()))).json();
    if (!rows.length) rows.push(null);
    for (const r of rows) {
      const li = document.createElement('li');
      li.textContent = r ? r.display_name : ${JSON.stringify(t('Nichts gefunden.'))};
      li.onclick = () => {
        hits.textContent = '';
        if (!r) return;
        const at = L.latLng(+r.lat, +r.lon);
        map.setView(at, 17);
        if (found) found.remove();
        if (!${pick}) return;
        // First only jump there; the spot is set when you confirm.
        const text = document.createElement('div');
        const name = document.createElement('b');
        name.textContent = r.display_name;
        const ok = document.createElement('button');
        ok.className = 'ok';
        ok.textContent = ${JSON.stringify(t('✓ Diesen Ort übernehmen'))};
        ok.onclick = () => { found.remove(); found = null; put(at); post(at); };
        text.append(name, ok);
        found = L.marker(at, { icon }).addTo(map).bindPopup(text, { closeOnClick: false }).openPopup();
      };
      hits.appendChild(li);
    }
  } catch (e) {
    const li = document.createElement('li');
    li.textContent = ${JSON.stringify(t('Die Suche ist gerade nicht erreichbar.'))};
    hits.appendChild(li);
  }
};
box.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') search(); });
document.getElementById('go').addEventListener('click', search);
</script></body></html>`;
}
