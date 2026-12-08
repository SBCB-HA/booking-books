export interface DirectionsTarget {
  name?: string | null;
  address?: string | null;
  latitude: number;
  longitude: number;
}

// Google Maps URLs (free, no API key): https://developers.google.com/maps/documentation/urls/get-started
// When both the place name and the address are known, the destination is "name, address", so Google
// Maps opens the named place (the verified demo venues use their exact Google Maps name). Otherwise
// the coordinates are used as a fallback, which always point at the marker shown on our map.
export function googleMapsDirectionsUrl({ name, address, latitude, longitude }: DirectionsTarget): string {
  const label = name?.trim();
  const street = address?.trim();
  const params = new URLSearchParams({
    api: '1',
    destination: label && street ? `${label}, ${street}` : `${latitude},${longitude}`,
  });
  return `https://www.google.com/maps/dir/?${params}`;
}
