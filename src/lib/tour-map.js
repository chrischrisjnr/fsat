// Leaflet map: numbered stop markers, the walking route, and the walker's position.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export class TourMap {
  #map;
  #markers = new Map();
  #me = null;
  #accuracy = null;
  #follow = true;

  constructor(el, { stops, route, onSelect }) {
    this.#map = L.map(el, {
      zoomControl: true,
      attributionControl: true,
      tap: true,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      className: 'map-tiles', // desaturated in CSS: a black & white print of the city
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(this.#map);

    // The walking path along real footpaths: an ink line on a paper casing, so
    // it reads over the grey streets and stays clean where the path doubles back.
    const line = route.map((p) => [p.lat, p.lng]);
    const style = { interactive: false, lineJoin: 'round', lineCap: 'round' };
    L.polyline(line, { ...style, color: '#f6f4ef', weight: 7, opacity: 0.95 }).addTo(this.#map);
    L.polyline(line, { ...style, color: '#0f0f0f', weight: 3 }).addTo(this.#map);

    for (const stop of stops) {
      const marker = L.marker([stop.lat, stop.lng], {
        icon: this.#icon(stop.number, 'idle'),
        title: `${stop.number}. ${stop.title}`,
        alt: `Stop ${stop.number}: ${stop.title} by ${stop.artist}`,
        keyboard: true,
      })
        .addTo(this.#map)
        .on('click', () => onSelect?.(stop));
      this.#markers.set(stop.id, { marker, number: stop.number });
    }

    this.#map.fitBounds(L.latLngBounds(route.map((p) => [p.lat, p.lng])), { padding: [24, 24] });
    // Stop auto-following as soon as the user pans the map themselves.
    this.#map.on('dragstart', () => (this.#follow = false));
  }

  #icon(number, state) {
    return L.divIcon({
      className: '',
      html: `<span class="fsaw-pin fsaw-pin--${state}" aria-hidden="true">${state === 'visited' ? '✓' : String(number).padStart(2, '0')}</span>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });
  }

  setStopState(id, state) {
    const m = this.#markers.get(id);
    if (m) m.marker.setIcon(this.#icon(m.number, state));
  }

  setPosition(fix) {
    const ll = [fix.lat, fix.lng];
    if (!this.#me) {
      this.#accuracy = L.circle(ll, { radius: fix.accuracy, color: '#0f0f0f', weight: 1, fillOpacity: 0.08, dashArray: '2 3', interactive: false }).addTo(this.#map);
      this.#me = L.marker(ll, {
        icon: L.divIcon({ className: '', html: '<span class="fsaw-me" aria-hidden="true"></span>', iconSize: [20, 20], iconAnchor: [10, 10] }),
        interactive: false,
        zIndexOffset: 1000,
      }).addTo(this.#map);
    } else {
      this.#me.setLatLng(ll);
      this.#accuracy.setLatLng(ll).setRadius(fix.accuracy);
    }
    if (this.#follow) this.#map.panTo(ll, { animate: true });
  }

  recenter() {
    this.#follow = true;
    if (this.#me) this.#map.setView(this.#me.getLatLng(), Math.max(this.#map.getZoom(), 17));
  }

  focus(stop) {
    this.#follow = false;
    this.#map.setView([stop.lat, stop.lng], 18);
  }

  invalidate() {
    this.#map.invalidateSize();
  }

  destroy() {
    this.#map.remove();
  }
}
