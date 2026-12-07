// Clicks that land on these Leaflet parts must never be treated as "choose a new search origin".
const NON_MAP_TARGETS = '.leaflet-popup, .leaflet-control, .leaflet-marker-icon, .leaflet-interactive';

export function isMapBackgroundClick(target: EventTarget | null | undefined) {
  if (!target || typeof (target as Element).closest !== 'function') return true;
  return !(target as Element).closest(NON_MAP_TARGETS);
}
