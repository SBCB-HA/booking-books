// Pure checks for the Hanoi demo dataset and the update planner. No database needed:
//   node --test test/demo-data.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEMO_AREA_MAX_KM, DEMO_PROVIDERS, DEMO_ROOMS, NGUYEN_CHI_THANH_REFERENCE, ORIGINAL_ROOM_KEYS, SITE_DISCLOSURE,
  directionsUrl, distanceFromReferenceKm, haversineKm, seedId,
} from '../scripts/demo-data.mjs';
import { planDemoUpdate, validateDataset } from '../scripts/demo-plan.mjs';

await test('dataset is valid: six real venues around Nguyễn Chí Thanh, four simulated rooms each, clean descriptions', () => {
  assert.deepEqual(validateDataset(), []);
  assert.equal(DEMO_PROVIDERS.length, 6);
  assert.equal(DEMO_ROOMS.length, 24);
  assert.deepEqual(DEMO_PROVIDERS.map((p) => p.street).sort(),
    ['Chùa Láng', 'Huỳnh Thúc Kháng', 'Liễu Giai', 'Nguyễn Chí Thanh', 'Thái Hà', 'Đường Láng'].sort());
  for (const provider of DEMO_PROVIDERS) {
    assert.ok(provider.googleMapsName, 'records the Google Maps place name the directions link opens');
    assert.doesNotMatch(provider.name, /demo/i);
    assert.match(provider.source.url, /^https:\/\//);
    assert.ok(provider.email.endsWith('@roomly.example'), 'placeholder contact, never the real business');
    assert.doesNotMatch(provider.description, /mô phỏng|demo/i);
    assert.ok(provider.address.includes(provider.street));
    const rooms = DEMO_ROOMS.filter((room) => room.providerId === provider.id);
    assert.equal(rooms.length, 4);
    assert.equal(new Set(rooms.map((room) => room.name)).size, 4, 'room names differ');
    assert.equal(new Set(rooms.map((room) => room.capacity)).size, 4, 'capacities differ');
    for (const room of rooms) {
      assert.doesNotMatch(room.description, /mô phỏng|demo|không hợp tác/i, `${room.key}: no notice inside the description`);
      assert.ok(room.description.includes(`tối đa ${room.capacity} người`), `${room.key}: states capacity`);
      for (const amenity of room.amenities) assert.ok(room.description.toLowerCase().includes(amenity.toLowerCase()), `${room.key}: mentions ${amenity}`);
      assert.ok(!room.description.includes(provider.name), `${room.key}: does not name the real venue`);
    }
  }
});

await test('original demo IDs are stable and every original room is kept', () => {
  assert.equal(seedId('provider:riverfront'), '610a6217-c5dd-5600-a2f5-e15e334485c4');
  for (const key of ORIGINAL_ROOM_KEYS) assert.ok(DEMO_ROOMS.some((room) => room.key === key && room.id === seedId(`room:${key}`)));
});

await test('planner refuses rows that no longer look like demo data and booking-breaking changes', () => {
  const target = DEMO_PROVIDERS[0];
  const room = DEMO_ROOMS[0];
  const plan = planDemoUpdate({
    existingProviders: [{ ...target, email: 'owner@real-company.vn' }],
    existingRooms: [{ ...room, providerId: 'someone-else' }],
    contactConflicts: [{ id: 'x', name: 'Other', value: target.phone }],
    bookingConflicts: [{ id: 'b1', status: 'CONFIRMED', guests: 30, localStart: '2027-01-01 09:00', localEnd: '10:00', roomName: room.name }],
  });
  assert.equal(plan.problems.length, 4);
});

await test('planner is idempotent: matching rows produce no operations', () => {
  const plan = planDemoUpdate({
    existingProviders: DEMO_PROVIDERS.map((p) => ({ ...p, latitude: String(p.latitude) })),
    existingRooms: DEMO_ROOMS.map((r) => ({ ...r, openTime: `${r.openTime}:00`, closeTime: `${r.closeTime}:00` })),
  });
  assert.deepEqual(plan.problems, []);
  assert.ok([...plan.providerOps, ...plan.roomOps].every((op) => op.kind === 'unchanged'));
});

await test('verified venues: exact names, addresses and coordinates (checked 2026-12-08)', () => {
  const byStreet = Object.fromEntries(DEMO_PROVIDERS.map((p) => [p.street, [p.key, p.name, p.address, p.latitude, p.longitude]]));
  assert.deepEqual(byStreet, {
    'Nguyễn Chí Thanh': ['riverfront', 'Highlands Coffee VTV Inside', '43 Nguyễn Chí Thanh, Giảng Võ, Hà Nội', 21.026134, 105.812195],
    'Thái Hà': ['greenpoint', 'Dreamplex Thai Ha', '174 Thái Hà, Đống Đa, Hà Nội', 21.012966, 105.82036],
    'Đường Láng': ['midtown', 'Highlands Coffee Lancaster Ha Noi', '1152–1154 Đường Láng, Láng, Hà Nội', 21.026247, 105.799238],
    'Chùa Láng': ['lakeside', 'Since Tea Chùa Láng', '82 Chùa Láng, Láng, Hà Nội', 21.023625, 105.805775],
    'Huỳnh Thúc Kháng': ['haibatrung', 'Nâu Coffee Roasters', '7 Huỳnh Thúc Kháng, Láng, Hà Nội', 21.017184, 105.81336],
    'Liễu Giai': ['thanhxuan', 'Starbucks Lotte Liễu Giai', 'Tầng 1 Lotte Center, 54 Liễu Giai, Giảng Võ, Hà Nội', 21.031984, 105.812335],
  });
});

await test('all venues are within 3 km of Nguyễn Chí Thanh (data-quality rule); Haversine distances are correct', () => {
  assert.deepEqual([NGUYEN_CHI_THANH_REFERENCE.latitude, NGUYEN_CHI_THANH_REFERENCE.longitude], [21.019873, 105.808345]);
  assert.equal(DEMO_AREA_MAX_KM, 3);
  const distances = Object.fromEntries(DEMO_PROVIDERS.map((p) => [p.name, Number(distanceFromReferenceKm(p).toFixed(2))]));
  assert.deepEqual(distances, {
    'Highlands Coffee VTV Inside': 0.8, 'Dreamplex Thai Ha': 1.46, 'Highlands Coffee Lancaster Ha Noi': 1.18,
    'Since Tea Chùa Láng': 0.5, 'Nâu Coffee Roasters': 0.6, 'Starbucks Lotte Liễu Giai': 1.41,
  });
  // Known reference distance: one degree of latitude on a 6371 km sphere is about 111.19 km.
  assert.equal(Number(haversineKm(21, 105.8, 22, 105.8).toFixed(2)), 111.19);
  assert.equal(haversineKm(21.02, 105.81, 21.02, 105.81), 0);
});

await test('directions link opens the named place, with coordinates only as a fallback', () => {
  const url = new URL(directionsUrl(DEMO_PROVIDERS[0]));
  assert.equal(url.searchParams.get('destination'), 'Highlands Coffee VTV Inside, 43 Nguyễn Chí Thanh, Giảng Võ, Hà Nội');
  const fallback = new URL(directionsUrl({ name: 'X', address: '', latitude: 21.02, longitude: 105.85 }));
  assert.equal(fallback.searchParams.get('destination'), '21.02,105.85');
});

await test('planner moves the fictional "(Demo)" Hanoi providers to the verified venues', () => {
  const previous = DEMO_PROVIDERS.map((p) => ({ ...p, name: `${p.key} (Demo)`, address: `1 Phố Cũ, ${p.street}, Hà Nội`, latitude: 21.01, longitude: 105.83 }));
  const plan = planDemoUpdate({ existingProviders: previous, existingRooms: DEMO_ROOMS });
  assert.deepEqual(plan.problems, []);
  assert.ok(plan.providerOps.every((op) => op.kind === 'update' && op.changes.name && op.changes.address && op.changes.latitude));
  assert.ok(plan.providerOps.every((op) => !('email' in op.changes) && !('phone' in op.changes)), 'IDs and contacts are kept');
});

await test('every room description is unique and the footer disclosure is short', () => {
  assert.equal(new Set(DEMO_ROOMS.map((room) => room.description)).size, 24);
  assert.equal(SITE_DISCLOSURE, 'Bản demo – đặt phòng chỉ là mô phỏng.');
});

await test('planner moves the six-district venues to Nguyễn Chí Thanh without touching rooms', () => {
  const previous = DEMO_PROVIDERS.map((p) => ({ ...p, name: `Cũ ${p.key}`, address: 'Địa chỉ cũ, Hà Nội', latitude: 21.06, longitude: 105.83 }));
  const plan = planDemoUpdate({ existingProviders: previous, existingRooms: DEMO_ROOMS });
  assert.deepEqual(plan.problems, []);
  assert.ok(plan.providerOps.every((op) => op.kind === 'update'));
  assert.ok(plan.roomOps.every((op) => op.kind === 'unchanged'), 'room names, descriptions, capacities and hours are preserved');
});
