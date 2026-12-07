import { describe, expect, it } from 'vitest';
import { googleMapsDirectionsUrl } from './map-directions';

describe('googleMapsDirectionsUrl', () => {
  it('builds a Google Maps URLs directions link with the provider coordinates as destination', () => {
    const url = new URL(googleMapsDirectionsUrl(21.02445, 105.8554));
    expect(url.origin).toBe('https://www.google.com');
    expect(url.pathname).toBe('/maps/dir/');
    expect(url.searchParams.get('api')).toBe('1');
    expect(url.searchParams.get('destination')).toBe('21.02445,105.8554');
    expect([...url.searchParams.keys()]).toEqual(['api', 'destination']);
  });

  it('keeps negative and high-precision coordinates intact', () => {
    const url = new URL(googleMapsDirectionsUrl(-33.856784, 151.215297));
    expect(url.searchParams.get('destination')).toBe('-33.856784,151.215297');
  });
});
