// Pure checks for the Hanoi demo dataset and the update planner. No database needed:
//   node --test test/demo-data.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEMO_PROVIDERS, DEMO_ROOMS, DEMO_UI_NOTICE, ORIGINAL_ROOM_KEYS, directionsUrl, seedId } from '../scripts/demo-data.mjs';
import { planDemoUpdate, validateDataset } from '../scripts/demo-plan.mjs';

await test('dataset is valid: six real Hanoi venues, four simulated rooms each, clean descriptions', () => {
  assert.deepEqual(validateDataset(), []);
  assert.equal(DEMO_PROVIDERS.length, 6);
  assert.deepEqual(DEMO_PROVIDERS.map((p) => p.district).sort(),
    ['Cầu Giấy', 'Hai Bà Trưng', 'Hoàn Kiếm', 'Thanh Xuân', 'Tây Hồ', 'Đống Đa'].sort());
  for (const provider of DEMO_PROVIDERS) {
    assert.equal(provider.name, provider.googleMapsName);
    assert.doesNotMatch(provider.name, /demo/i);
    assert.match(provider.source.url, /^https:\/\//);
    assert.ok(provider.email.endsWith('@roomly.example'), 'placeholder contact, never the real business');
    assert.doesNotMatch(provider.description, /mô phỏng|demo/i);
    assert.ok(provider.address.includes(provider.district));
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
  const byDistrict = Object.fromEntries(DEMO_PROVIDERS.map((p) => [p.district, [p.key, p.name, p.address, p.latitude, p.longitude]]));
  assert.deepEqual(byDistrict, {
    'Hoàn Kiếm': ['riverfront', 'Spaces Belvedere', '28A Trần Hưng Đạo, Hoàn Kiếm, Hà Nội', 21.020219, 105.85549],
    'Đống Đa': ['greenpoint', 'Starbucks – Viet Tower', 'Viet Tower, 1-2 Thái Hà, Đống Đa, Hà Nội', 21.00914, 105.823802],
    'Cầu Giấy': ['midtown', 'Regus Cau Giay', 'Tòa UDIC N04, Hoàng Đạo Thúy, Cầu Giấy, Hà Nội', 21.008744, 105.8007],
    'Tây Hồ': ['lakeside', 'HQ Au Co Street', '103 Âu Cơ, Tây Hồ, Hà Nội', 21.062892, 105.831906],
    'Hai Bà Trưng': ['haibatrung', 'Starbucks Bà Triệu', '314 Bà Triệu, Hai Bà Trưng, Hà Nội', 21.010844, 105.848957],
    'Thanh Xuân': ['thanhxuan', 'Starbucks Royal City', 'Tòa R3 Royal City, 72 Nguyễn Trãi, Thanh Xuân, Hà Nội', 21.003042, 105.814942],
  });
});

await test('directions link opens the named place, with coordinates only as a fallback', () => {
  const url = new URL(directionsUrl(DEMO_PROVIDERS[0]));
  assert.equal(url.searchParams.get('destination'), 'Spaces Belvedere, 28A Trần Hưng Đạo, Hoàn Kiếm, Hà Nội');
  const fallback = new URL(directionsUrl({ name: 'X', address: '', latitude: 21.02, longitude: 105.85 }));
  assert.equal(fallback.searchParams.get('destination'), '21.02,105.85');
});

await test('planner moves the fictional "(Demo)" Hanoi providers to the verified venues', () => {
  const previous = DEMO_PROVIDERS.map((p) => ({ ...p, name: `${p.key} (Demo)`, address: `1 Phố Cũ, ${p.district}, Hà Nội`, latitude: 21.01, longitude: 105.83 }));
  const plan = planDemoUpdate({ existingProviders: previous, existingRooms: DEMO_ROOMS });
  assert.deepEqual(plan.problems, []);
  assert.ok(plan.providerOps.every((op) => op.kind === 'update' && op.changes.name && op.changes.address && op.changes.latitude));
  assert.ok(plan.providerOps.every((op) => !('email' in op.changes) && !('phone' in op.changes)), 'IDs and contacts are kept');
});

await test('every room description is unique and the UI notice is short', () => {
  assert.equal(new Set(DEMO_ROOMS.map((room) => room.description)).size, 24);
  assert.equal(DEMO_UI_NOTICE, 'Dữ liệu demo – Không hỗ trợ đặt chỗ thực tế');
});
