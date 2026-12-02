// Run only against a dedicated PostgreSQL test database; never imports .env.
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { DataSource } from 'typeorm';
import { User, Role } from '../dist/users/entities/user.entity.js';
import { Provider } from '../dist/providers/entities/providers.entity.js';
import { Room } from '../dist/rooms/entities/room.entity/room.entity.js';
import { Booking, BookingStatus } from '../dist/bookings/entities/booking.entity.js';
import { RoomBlock } from '../dist/room-blocks/entities/room-block.entity/room-block.entity.js';
import { BookingsService } from '../dist/bookings/bookings.service.js';
import { RoomBlocksService } from '../dist/room-blocks/room-blocks.service.js';

const database = process.env.ROOM_BLOCK_TEST_DATABASE;
if (!database || !database.endsWith('_test')) throw new Error('Set ROOM_BLOCK_TEST_DATABASE to a dedicated database ending in _test. This test never reads DATABASE_URL.');
const schema = `room_block_policy_${randomBytes(6).toString('hex')}`;
const source = new DataSource({
  type: 'postgres', host: process.env.ROOM_BLOCK_TEST_HOST || '127.0.0.1',
  port: Number(process.env.ROOM_BLOCK_TEST_PORT || 5432),
  username: process.env.ROOM_BLOCK_TEST_USER,
  password: process.env.ROOM_BLOCK_TEST_PASSWORD,
  database, schema, entities: [User, Provider, Room, Booking, RoomBlock],
  synchronize: false, logging: false,
  extra: { application_name: 'roomly_block_policy_test', max: 8, statement_timeout: 10000 },
});
let ownsSchema = false;
let actor, provider, date;
const blockService = new RoomBlocksService(source.getRepository(RoomBlock));
const bookingService = new BookingsService(source.getRepository(Booking));
const start = (time, day = date) => `${day}T${time}:00+07:00`;
const blockInput = (from = '10:00', to = '11:00') => ({ startAt: start(from), endAt: start(to), reason: 'Integration test' });
async function room() {
  return source.getRepository(Room).save({ id: randomUUID(), providerId: provider.id, name: 'Test room', capacity: 8, pricePerHour: 0, openTime: '08:00', closeTime: '22:00', isActive: true });
}
async function book(roomId, from = '10:00', durationMinutes = 60) {
  return bookingService.createBooking({ roomId, startAt: start(from), durationMinutes, guests: 2, contactName: 'Test', contactPhone: '0900000000' }, actor);
}
before(async () => {
  await source.initialize();
  await source.query('CREATE EXTENSION IF NOT EXISTS btree_gist');
  await source.query(`CREATE SCHEMA "${schema}"`); ownsSchema = true;
  // Synchronization is restricted to this freshly created throwaway test schema.
  await source.synchronize();
  const [clock] = await source.query(`SELECT ((clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 2)::text AS date`);
  date = clock.date;
  const user = await source.getRepository(User).save({ id: randomUUID(), name: 'Test customer', email: `${randomUUID()}@example.test`, passwordHash: 'unused-test-hash', role: Role.CUSTOMER, isActive: true });
  actor = { sub: user.id, role: Role.CUSTOMER };
  provider = await source.getRepository(Provider).save({ id: randomUUID(), name: 'Test provider', email: `${randomUUID()}@example.test`, phone: randomUUID(), address: 'Test address', isActive: true });
});
after(async () => {
  try { if (ownsSchema) await source.query(`DROP SCHEMA "${schema}" CASCADE`); }
  finally { if (source.isInitialized) await source.destroy(); }
});

for (const status of [BookingStatus.PENDING, BookingStatus.CONFIRMED]) {
  test(`rejects block overlapping ${status}; no partial insert`, async () => {
    const r = await room(); const b = await book(r.id);
    if (status === BookingStatus.CONFIRMED) await source.getRepository(Booking).update(b.id, { status });
    await assert.rejects(blockService.createRoomBlock(r.id, blockInput('10:30', '11:30')), { status: 409, message: 'ROOM_BLOCK_HAS_BOOKINGS' });
    assert.equal(await source.getRepository(RoomBlock).countBy({ roomId: r.id }), 0);
  });
}
for (const status of [BookingStatus.CANCELLED, BookingStatus.REJECTED]) {
  test(`allows block over ${status} history`, async () => {
    const r = await room(); const b = await book(r.id);
    await source.getRepository(Booking).update(b.id, { status, cancelledAt: status === BookingStatus.CANCELLED ? new Date() : null });
    assert.ok((await blockService.createRoomBlock(r.id, blockInput())).id);
  });
}
test('half-open boundaries: booking 10–11 permits blocks ending 10 and starting 11', async () => {
  const r = await room(); await book(r.id);
  await blockService.createRoomBlock(r.id, blockInput('09:00', '10:00'));
  await blockService.createRoomBlock(r.id, blockInput('11:00', '12:00'));
  assert.equal(await source.getRepository(RoomBlock).countBy({ roomId: r.id }), 2);
});
test('block does not conflict with booking of another room', async () => {
  const a = await room(), b = await room(); await book(a.id);
  assert.ok((await blockService.createRoomBlock(b.id, blockInput())).id);
});
test('blocks may overlap each other, span days and lie outside opening hours', async () => {
  const r = await room();
  const dayAfter = new Date(Date.parse(`${date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  await blockService.createRoomBlock(r.id, { startAt: start('23:00'), endAt: start('06:00', dayAfter) });
  await blockService.createRoomBlock(r.id, { startAt: start('23:15'), endAt: start('05:00', dayAfter) });
  assert.equal(await source.getRepository(RoomBlock).countBy({ roomId: r.id }), 2);
});
test('past block rejected; ongoing urgent maintenance allowed', async () => {
  const r = await room();
  const [clock] = await source.query('SELECT clock_timestamp() AS now');
  const grid = Math.floor(new Date(clock.now).getTime() / 900000) * 900000;
  await assert.rejects(blockService.createRoomBlock(r.id, { startAt: new Date(grid - 3600000).toISOString(), endAt: new Date(grid).toISOString() }), { status: 400, message: 'ROOM_BLOCK_ALREADY_ENDED' });
  assert.ok((await blockService.createRoomBlock(r.id, { startAt: new Date(grid - 900000).toISOString(), endAt: new Date(grid + 900000).toISOString() })).id);
});
test('inactive room cannot create, but can list and remove existing blocks', async () => {
  const r = await room(); const b = await blockService.createRoomBlock(r.id, blockInput());
  await source.getRepository(Room).update(r.id, { isActive: false });
  await assert.rejects(blockService.createRoomBlock(r.id, blockInput('12:00', '13:00')), { status: 409 });
  assert.equal((await blockService.listRoomBlocks(r.id, { page: 1, pageSize: 10, sortOrder: 'asc' })).total, 1);
  await blockService.deleteRoomBlock(r.id, b.id);
  assert.equal(await source.getRepository(RoomBlock).countBy({ roomId: r.id }), 0);
});

// Pause after a REAL PostgreSQL row lock, so both interleavings are deterministic.
function pausedRepository() {
  let signalLocked, release;
  const locked = new Promise(resolve => { signalLocked = resolve; });
  const resume = new Promise(resolve => { release = resolve; });
  return { locked, release: () => release(), repository: { manager: {
    transaction: (isolation, work) => source.manager.transaction(isolation, manager => work(new Proxy(manager, {
      get(target, prop) {
        if (prop === 'getRepository') return entity => {
          const repository = target.getRepository(entity);
          if (entity !== Room) return repository;
          return new Proxy(repository, { get(repo, member) {
            if (member === 'findOne') return async (...args) => { const value = await repo.findOne(...args); signalLocked(); await resume; return value; };
            const value = Reflect.get(repo, member); return typeof value === 'function' ? value.bind(repo) : value;
          } });
        };
        const value = Reflect.get(target, prop); return typeof value === 'function' ? value.bind(target) : value;
      },
    }))),
  } } };
}
async function waitForContendedLock() {
  for (let attempt = 0; attempt < 200; attempt++) {
    const [row] = await source.query(`SELECT count(*)::int AS count FROM pg_stat_activity WHERE application_name = 'roomly_block_policy_test' AND wait_event_type = 'Lock'`);
    if (row.count > 0) return;
    await delay(10);
  }
  assert.fail('The competing operation never waited for a PostgreSQL lock');
}
for (const first of ['booking', 'block']) {
  test(`concurrency: ${first} gets Room lock first; exactly one operation succeeds`, async () => {
    const r = await room(); const paused = pausedRepository();
    const create = service => service.createBooking({ roomId: r.id, startAt: start('10:00'), durationMinutes: 60, guests: 2, contactName: 'Test', contactPhone: '0900000000' }, actor);
    const firstOperation = first === 'booking' ? create(new BookingsService(paused.repository)) : new RoomBlocksService(paused.repository).createRoomBlock(r.id, blockInput());
    await paused.locked;
    const secondOperation = first === 'booking' ? blockService.createRoomBlock(r.id, blockInput()) : create(bookingService);
    // Install rejection handlers before either operation can complete.
    const settled = Promise.allSettled([firstOperation, secondOperation]);
    try { await waitForContendedLock(); } finally { paused.release(); }
    const results = await settled;
    assert.equal(results[0].status, 'fulfilled');
    assert.equal(results[1].status, 'rejected');
    assert.equal(results[1].reason.status, 409);
    assert.equal(results[1].reason.message, first === 'booking' ? 'ROOM_BLOCK_HAS_BOOKINGS' : 'ROOM_CLOSED');
    assert.equal(await source.getRepository(Booking).countBy({ roomId: r.id }), first === 'booking' ? 1 : 0);
    assert.equal(await source.getRepository(RoomBlock).countBy({ roomId: r.id }), first === 'block' ? 1 : 0);
  });
}
