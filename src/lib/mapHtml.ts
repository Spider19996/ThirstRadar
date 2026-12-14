// SPDX-License-Identifier: GPL-3.0-or-later
// Self-contained Leaflet page, shown in a WebView on Android and an iframe on the web.
import { t } from '@/lib/i18n';
import { groupMarkers, type Marker } from './geo';
import { leafletCss, leafletJs } from './leaflet.generated';

/** `pick`: a tap on the map chooses a spot. `navigate`: a tap on a marker reports its position. */
export function mapHtml(
  markers: Marker[],
  focus?: Marker,
  { pick = false, navigate = false, me }: { pick?: boolean; navigate?: boolean; me?: { lat: number; lng: number } } = {},
) {
  // Names and places come from other people: keep them out of the markup and insert them as text.
  const data = JSON.stringify(groupMarkers(markers)).replace(/</g, '\\u003c');
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>${leafletCss}</style>
<script>${leafletJs}</script>
<style>html,body,#map{height:100%;margin:0}.pin{font-size:30px;line-height:36px;text-align:center}.pin i{position:absolute;top:-4px;right:-6px;min-width:18px;border-radius:9px;background:#231c0a;color:#fff;font:bold 12px/18px sans-serif}.leaflet-tooltip{white-space:pre}</style>
</head><body><div id="map"></div><script>
const markers = ${data};
const map = L.map('map', { attributionControl: false });
// Without the default prefix there is no link that would leave the map.
L.control.attribution({ prefix: false }).addTo(map);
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
let chosenLayer = 'Karte';
try { chosenLayer = localStorage.getItem('mapLayer') || chosenLayer; } catch (e) {}
(layers[chosenLayer] || layers['Karte']).addTo(map);
L.control.layers({ [names[0]]: layers['Karte'], [names[1]]: layers['Satellit'], [names[2]]: layers['Gelände'] }).addTo(map);
map.on('baselayerchange', (e) => { try { localStorage.setItem('mapLayer', Object.keys(layers).find((k) => layers[k] === e.layer)); } catch (err) {} });
const icon = L.divIcon({ className: 'pin', html: '🍺', iconSize: [36, 36], iconAnchor: [18, 30] });
const post = (p) => {
  const data = JSON.stringify({ lat: p.lat, lng: p.wrap().lng });
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(data);
  else window.parent.postMessage(data, '*');
};
for (const m of markers) {
  const text = document.createElement('b');
  text.textContent = m.labels.slice(0, 5).join('\\n') + (m.labels.length > 5 ? '\\n+ ' + (m.labels.length - 5) + ' ${t('weitere')}' : '');
  const pin = m.labels.length > 1 ? L.divIcon({ className: 'pin', html: '🍻<i>' + m.labels.length + '</i>', iconSize: [36, 36], iconAnchor: [18, 30] }) : icon;
  const marker = L.marker([m.lat, m.lng], { icon: pin }).addTo(map).bindTooltip(text, { permanent: true, direction: 'top', offset: [0, -24], interactive: ${navigate} });
  if (${navigate}) marker.on('click', () => post(marker.getLatLng()));
}
if (focus) map.setView(focus, 17);
else if (markers.length) map.fitBounds(markers.map((m) => [m.lat, m.lng]), { padding: [60, 60], maxZoom: 16 });
else if (${!!me}) {
  const me = ${JSON.stringify(me ? [me.lat, me.lng] : null)};
  L.circleMarker(me, { radius: 8, color: '#fff', weight: 3, fillColor: '#1a73e8', fillOpacity: 1 }).addTo(map);
  map.setView(me, 15);
} else map.setView([51.2, 10.4], 6);
if (${pick}) {
  let chosen;
  map.on('click', (e) => {
    chosen = chosen ? chosen.setLatLng(e.latlng) : L.marker(e.latlng, { icon }).addTo(map);
    post(e.latlng);
  });
}
</script></body></html>`;
}
