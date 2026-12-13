// SPDX-License-Identifier: GPL-3.0-or-later
// Self-contained Leaflet page, shown in a WebView on Android and an iframe on the web.
import { leafletCss, leafletJs } from './leaflet.generated';

export type Marker = { lat: number; lng: number; label: string };

export function mapHtml(markers: Marker[], focus?: Marker, pick = false) {
  // Names and places come from other people: keep them out of the markup and insert them as text.
  const data = JSON.stringify(markers).replace(/</g, '\\u003c');
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>${leafletCss}</style>
<script>${leafletJs}</script>
<style>html,body,#map{height:100%;margin:0}.pin{font-size:30px;line-height:36px;text-align:center}</style>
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
let chosenLayer = 'Karte';
try { chosenLayer = localStorage.getItem('mapLayer') || chosenLayer; } catch (e) {}
(layers[chosenLayer] || layers['Karte']).addTo(map);
L.control.layers(layers).addTo(map);
map.on('baselayerchange', (e) => { try { localStorage.setItem('mapLayer', e.name); } catch (err) {} });
const icon = L.divIcon({ className: 'pin', html: '🍺', iconSize: [36, 36], iconAnchor: [18, 30] });
for (const m of markers) {
  const text = document.createElement('b');
  text.textContent = m.label;
  L.marker([m.lat, m.lng], { icon }).addTo(map).bindTooltip(text, { permanent: true, direction: 'top', offset: [0, -24] });
}
if (focus) map.setView(focus, 17);
else if (markers.length) map.fitBounds(markers.map((m) => [m.lat, m.lng]), { padding: [60, 60], maxZoom: 16 });
else map.setView([51.2, 10.4], 6);
if (${pick}) {
  let chosen;
  map.on('click', (e) => {
    chosen = chosen ? chosen.setLatLng(e.latlng) : L.marker(e.latlng, { icon }).addTo(map);
    const data = JSON.stringify({ lat: e.latlng.lat, lng: e.latlng.wrap().lng });
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(data);
    else window.parent.postMessage(data, '*');
  });
}
</script></body></html>`;
}
