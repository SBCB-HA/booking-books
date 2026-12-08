import { describe, expect, it } from 'vitest';
import { googleMapsDirectionsUrl } from './map-directions';

describe('googleMapsDirectionsUrl', () => {
  it('uses the verified place name and address as the destination', () => {
    const url = new URL(googleMapsDirectionsUrl({
      name: 'Spaces Belvedere', address: '28A Trần Hưng Đạo, Hoàn Kiếm, Hà Nội', latitude: 21.020219, longitude: 105.85549,
    }));
    expect(url.origin).toBe('https://www.google.com');
    expect(url.pathname).toBe('/maps/dir/');
    expect(url.searchParams.get('api')).toBe('1');
    expect(url.searchParams.get('destination')).toBe('Spaces Belvedere, 28A Trần Hưng Đạo, Hoàn Kiếm, Hà Nội');
    expect([...url.searchParams.keys()]).toEqual(['api', 'destination']);
  });

  it.each([
    ['no name', { name: null, address: '28A Trần Hưng Đạo, Hà Nội' }],
    ['no address', { name: 'Spaces Belvedere', address: undefined }],
    ['blank values', { name: '  ', address: '' }],
  ])('falls back to the coordinates when there is %s', (_label, target) => {
    const url = new URL(googleMapsDirectionsUrl({ ...target, latitude: 21.020219, longitude: 105.85549 }));
    expect(url.searchParams.get('destination')).toBe('21.020219,105.85549');
  });

  it('keeps negative and high-precision coordinates intact in the fallback', () => {
    const url = new URL(googleMapsDirectionsUrl({ latitude: -33.856784, longitude: 151.215297 }));
    expect(url.searchParams.get('destination')).toBe('-33.856784,151.215297');
  });
});
