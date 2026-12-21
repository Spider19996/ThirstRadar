// SPDX-License-Identifier: GPL-3.0-or-later
// Self-contained Leaflet page, shown in a WebView on Android and an iframe on the web.
import { t } from '@/lib/i18n';
import { palette } from '@/lib/theme';
import { groupMarkers, type Marker } from './geo';
import { leafletCss, leafletJs } from './leaflet.generated';

/** The map view chosen last: kept by the app, because the map page itself may not store anything. */
export const rememberedLayer = () => {
  try {
    return localStorage.getItem('mapLayer') || 'Karte';
  } catch {
    return 'Karte';
  }
};

/** `pick`: a tap on the map chooses a spot. `navigate`: a tap on a marker reports its position. */
export function mapHtml(
  markers: Marker[],
  focus?: Marker,
  { pick = false, navigate = false, me, pin = false }: { pick?: boolean; navigate?: boolean; me?: { lat: number; lng: number }; pin?: boolean } = {},
) {
  // Names and places come from other people: keep them out of the markup and insert them as text.
  const data = JSON.stringify(groupMarkers(markers)).replace(/</g, '\\u003c');
  const c = palette;
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>${leafletCss}</style>
<script>${leafletJs}</script>
<style>html,body,#map{height:100%;margin:0}.pin{font-size:30px;line-height:36px;text-align:center}.pin i{position:absolute;top:-4px;right:-6px;min-width:18px;border-radius:9px;background:#231c0a;color:#fff;font:bold 12px/18px sans-serif}.leaflet-tooltip{white-space:pre}</style>
<style>#find{position:absolute;bottom:26px;left:8px;right:8px;z-index:1000;font:15px sans-serif}#find .bar{display:flex;gap:6px}#find input{box-sizing:border-box;flex:1;min-width:0;padding:10px 12px;border:2px solid ${c.accent};border-radius:12px;font-size:16px;background:${c.card};color:${c.text}}#find button{border:0;border-radius:12px;background:${c.accent};color:${c.onAccent};font-size:18px;padding:0 14px}.ok{display:block;margin-top:8px;width:100%;border:0;border-radius:10px;background:${c.accent};color:${c.onAccent};font:bold 15px sans-serif;padding:10px}#hits{margin:0 0 4px;padding:0;max-height:40vh;overflow:auto;list-style:none;background:${c.card};color:${c.text};border-radius:12px;overflow:hidden;box-shadow:0 2px 8px #0004}#hits li{padding:10px 12px;border-top:1px solid #0002;cursor:pointer}#hits li:first-child{border-top:0}.leaflet-bar a,.leaflet-bar a:hover,.leaflet-control-layers,.leaflet-popup-content-wrapper,.leaflet-popup-tip,.leaflet-tooltip,.leaflet-container .leaflet-control-attribution,.leaflet-control-attribution a{background:${c.card};color:${c.text};border-color:${c.bg}}.leaflet-tooltip-top:before{border-top-color:${c.card}}</style>
</head><body><div id="find"><ul id="hits"></ul><div class="bar"><input id="q" type="search" enterkeyhint="search" placeholder="${t('Ort oder Adresse suchen').replace(/"/g, '')}"><button id="go" type="button" aria-label="${t('Suchen').replace(/"/g, '')}">🔍</button></div></div><div id="map"></div><script>
const markers = ${data};
const map = L.map('map', { attributionControl: false });
// Without the default prefix there is no link that would leave the map.
L.control.attribution({ prefix: false }).addTo(map);
const focus = ${JSON.stringify(focus ? [focus.lat, focus.lng] : null)};
const layers = {
  'Karte': L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png', { maxZoom: 19, subdomains: 'abcd', attribution: '&copy; OpenStreetMap, &copy; CARTO' }),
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
L.control.layers({ [names[0]]: layers['Karte'], [names[1]]: layers['Satellit'], [names[2]]: layers['Gelände'] }).addTo(map);
map.on('baselayerchange', (e) => { if (!window.ReactNativeWebView) window.parent.postMessage(JSON.stringify({ layer: Object.keys(layers).find((k) => layers[k] === e.layer) }), '*'); });
const icon = L.divIcon({ className: 'pin', html: '🍺', iconSize: [36, 36], iconAnchor: [18, 30] });
const post = (p) => {
  const data = JSON.stringify({ lat: p.lat, lng: p.wrap().lng });
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(data);
  else window.parent.postMessage(data, '*');
};
for (const m of markers) {
  const text = document.createElement('b');
  text.textContent = m.labels.slice(0, 5).join('\\n') + (m.labels.length > 5 ? '\\n+ ' + (m.labels.length - 5) + ' ${t('weitere')}' : '');
  const pin = L.divIcon({ className: 'pin', html: m.icon + (m.count > 1 ? '<i>' + m.count + '</i>' : ''), iconSize: [36, 36], iconAnchor: [18, 30] });
  const marker = L.marker([m.lat, m.lng], { icon: pin }).addTo(map).bindTooltip(text, { permanent: true, direction: 'top', offset: [0, -24], interactive: ${navigate} });
  if (${navigate}) marker.on('click', () => post(marker.getLatLng()));
}
if (focus) map.setView(focus, 17);
else if (markers.length) map.fitBounds(markers.map((m) => [m.lat, m.lng]), { padding: [60, 60], maxZoom: 16 });
else if (${!!me}) map.setView(${JSON.stringify(me ? [me.lat, me.lng] : null)}, 15);
else map.setView([51.2, 10.4], 6);
// Where you are, as a blue pin that stands apart from the drinks.
if (${!!me}) {
  const self = L.divIcon({ className: '', iconSize: [30, 42], iconAnchor: [15, 41],
    html: '<svg width="30" height="42" viewBox="0 0 30 42"><path d="M15 41C11 33 2 24 2 15a13 13 0 0 1 26 0c0 9-9 18-13 26z" fill="#1a73e8" stroke="#fff" stroke-width="2"/><circle cx="15" cy="15" r="5" fill="#fff"/></svg>' });
  L.marker(${JSON.stringify(me ? [me.lat, me.lng] : null)}, { icon: self, zIndexOffset: -1000, title: ${JSON.stringify(t('Dein Standort'))}, keyboard: false }).addTo(map);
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
