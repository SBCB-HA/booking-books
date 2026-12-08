import { afterEach, describe, expect, it, vi } from 'vitest';
import { directionsTarget, searchRooms, UNKNOWN_ADDRESS } from './rooms';

function respond(items: unknown[]) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ items, total: items.length }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const base = {
  id: 'r1', name: 'Phòng Atlas', capacity: 8, description: null, imageUrl: null,
  openTime: '08:00:00', closeTime: '21:00:00', providerId: 'p1', providerName: 'Highlands Coffee VTV Inside',
  address: '43 Nguyễn Chí Thanh, Giảng Võ, Hà Nội', distanceKm: null,
};

afterEach(() => vi.unstubAllGlobals());

describe('searchRooms', () => {
  it('maps provider id, name, address and numeric coordinates used by map markers', async () => {
    respond([
      { ...base, latitude: 21.02445, longitude: 105.8554 },
      { ...base, id: 'r2', latitude: '21.0147', longitude: '105.8579' },
      { ...base, id: 'r3', latitude: null, longitude: null },
      { ...base, id: 'r4', latitude: 21.01, longitude: 'not-a-number' },
    ]);
    const { items } = await searchRooms({ startAt: '2027-01-04T10:00:00+07:00', endAt: '2027-01-04T11:00:00+07:00' });
    expect(items.map(({ id, providerId, providerName, address, latitude, longitude }) =>
      ({ id, providerId, providerName, address, latitude, longitude }))).toEqual([
      { id: 'r1', providerId: 'p1', providerName: base.providerName, address: base.address, latitude: 21.02445, longitude: 105.8554 },
      { id: 'r2', providerId: 'p1', providerName: base.providerName, address: base.address, latitude: 21.0147, longitude: 105.8579 },
      { id: 'r3', providerId: 'p1', providerName: base.providerName, address: base.address, latitude: null, longitude: null },
      { id: 'r4', providerId: 'p1', providerName: base.providerName, address: base.address, latitude: null, longitude: null },
    ]);
  });

  it('sends only the origin for nearby searches (no radius: the backend sorts every room by distance)', async () => {
    const fetchMock = respond([]);
    await searchRooms({ startAt: '2027-01-04T10:00:00+07:00', endAt: '2027-01-04T11:00:00+07:00', minCapacity: 4,
      latitude: 21.019873, longitude: 105.808345 });
    const params = new URL(String((fetchMock.mock.calls[0] as unknown[])[0])).searchParams;
    expect(Object.fromEntries(params)).toEqual({
      startAt: '2027-01-04T10:00:00+07:00', endAt: '2027-01-04T11:00:00+07:00', minCapacity: '4',
      latitude: '21.019873', longitude: '105.808345',
    });
    expect(params.has('radius')).toBe(false);
  });

  it('omits location parameters for time-only searches', async () => {
    const fetchMock = respond([]);
    await searchRooms({ startAt: '2027-01-04T10:00:00+07:00', endAt: '2027-01-04T11:00:00+07:00' });
    const params = new URL(String((fetchMock.mock.calls[0] as unknown[])[0])).searchParams;
    expect([...params.keys()]).toEqual(['startAt', 'endAt']);
  });
});

describe('directionsTarget', () => {
  it('uses provider name and address, and drops the placeholder address', () => {
    const base = { providerName: 'Highlands Coffee VTV Inside', latitude: 21.026134, longitude: 105.812195 };
    expect(directionsTarget({ ...base, address: '43 Nguyễn Chí Thanh, Giảng Võ, Hà Nội' }))
      .toEqual({ name: 'Highlands Coffee VTV Inside', address: '43 Nguyễn Chí Thanh, Giảng Võ, Hà Nội', latitude: 21.026134, longitude: 105.812195 });
    expect(directionsTarget({ ...base, address: UNKNOWN_ADDRESS })?.address).toBeNull();
    expect(directionsTarget({ ...base, address: 'x', latitude: null })).toBeNull();
  });
});
