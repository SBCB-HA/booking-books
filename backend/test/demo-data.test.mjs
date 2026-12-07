// Pure checks for the Hanoi demo dataset and the update planner. No database needed:
//   node --test test/demo-data.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEMO_NOTICE, DEMO_PROVIDERS, DEMO_ROOMS, ORIGINAL_ROOM_KEYS, seedId } from '../scripts/demo-data.mjs';
import { planDemoUpdate, validateDataset } from '../scripts/demo-plan.mjs';

await test('dataset is valid: six Hanoi providers, four rooms each, all labelled as demo', () => {
  assert.deepEqual(validateDataset(), []);
  assert.equal(DEMO_PROVIDERS.length, 6);
  assert.deepEqual(DEMO_PROVIDERS.map((p) => p.district).sort(),
    ['Cầu Giấy', 'Hai Bà Trưng', 'Hoàn Kiếm', 'Thanh Xuân', 'Tây Hồ', 'Đống Đa'].sort());
  for (const provider of DEMO_PROVIDERS) {
    assert.match(provider.name, /\(Demo\)$/);
    assert.ok(provider.description.startsWith(DEMO_NOTICE));
    assert.ok(provider.address.includes(provider.district));
    const rooms = DEMO_ROOMS.filter((room) => room.providerId === provider.id);
    assert.equal(rooms.length, 4);
    assert.equal(new Set(rooms.map((room) => room.name)).size, 4, 'room names differ');
    assert.equal(new Set(rooms.map((room) => room.capacity)).size, 4, 'capacities differ');
    for (const room of rooms) assert.ok(room.description.includes('Tiện ích:') && room.description.includes(DEMO_NOTICE));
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
