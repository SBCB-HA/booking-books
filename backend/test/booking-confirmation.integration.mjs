// Dedicated PostgreSQL test DB only. Does not load .env or DATABASE_URL.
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

const database = process.env.BOOKING_TEST_DATABASE;
if (!database || !database.endsWith('_test')) throw new Error('BOOKING_TEST_DATABASE must name a dedicated database ending in _test. DATABASE_URL is never used.');
const schema = `booking_confirmation_${randomBytes(6).toString('hex')}`;
const source = new DataSource({
  type: 'postgres', host: process.env.BOOKING_TEST_HOST || '127.0.0.1',
  port: Number(process.env.BOOKING_TEST_PORT || 5432), username: process.env.BOOKING_TEST_USER,
  password: process.env.BOOKING_TEST_PASSWORD, database, schema,
  entities: [User, Provider, Room, Booking, RoomBlock], synchronize: false, logging: false,
  extra: { application_name: 'roomly_booking_confirm_test', max: 8, statement_timeout: 10000 },
});
let ownsSchema = false, actor, date;
const staff = { sub: 'test-staff', role: Role.STAFF };
const service = new BookingsService(source.getRepository(Booking));
before(async () => {
  await source.initialize();
  await source.query('CREATE EXTENSION IF NOT EXISTS btree_gist');
  await source.query(`CREATE SCHEMA "${schema}"`); ownsSchema = true;
  // Synchronize only this fresh disposable schema in the dedicated test DB.
  await source.synchronize();
  const [clock] = await source.query(`SELECT ((clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 2)::text AS date`);
  date = clock.date;
  const user = await source.getRepository(User).save({ id: randomUUID(), name: 'Test customer', email: `${randomUUID()}@example.test`, passwordHash: 'unused-test-hash', role: Role.CUSTOMER, isActive: true });
  actor = { sub: user.id, role: Role.CUSTOMER };
});
after(async () => {
  try { if (ownsSchema) await source.query(`DROP SCHEMA "${schema}" CASCADE`); }
  finally { if (source.isInitialized) await source.destroy(); }
});
async function prepare() {
  const provider = await source.getRepository(Provider).save({ id: randomUUID(), name: 'Test provider', email: `${randomUUID()}@example.test`, phone: randomUUID(), address: 'Test address', isActive: true });
  const room = await source.getRepository(Room).save({ id: randomUUID(), providerId: provider.id, name: 'Test room', capacity: 8, pricePerHour: 0, openTime: '08:00', closeTime: '22:00', isActive: true });
  const booking = await service.createBooking({ roomId: room.id, startAt: `${date}T10:00:00+07:00`, durationMinutes: 60, guests: 2, contactName: 'Test', contactPhone: '0900000000' }, actor);
  return { provider, room, booking };
}
for (const entity of [Room, Provider]) {
  const code = entity === Room ? 'ROOM_INACTIVE' : 'PROVIDER_INACTIVE';
  test(`cannot confirm after ${entity.name} deactivation; rejection still works`, async () => {
    const data = await prepare();
    await source.getRepository(entity).update(data[entity === Room ? 'room' : 'provider'].id, { isActive: false });
    await assert.rejects(service.transition(data.booking.id, BookingStatus.CONFIRMED, staff), { status: 409, message: code });
    assert.equal((await source.getRepository(Booking).findOneByOrFail({ id: data.booking.id })).status, BookingStatus.PENDING);
    const rejected = await service.transition(data.booking.id, BookingStatus.REJECTED, staff, 'Không thể phục vụ');
    assert.equal(rejected.status, BookingStatus.REJECTED);
  });
  test(`staff cancellation still works after ${entity.name} deactivation`, async () => {
    const data = await prepare();
    await service.transition(data.booking.id, BookingStatus.CONFIRMED, staff);
    await source.getRepository(entity).update(data[entity === Room ? 'room' : 'provider'].id, { isActive: false });
    const cancelled = await service.transition(data.booking.id, BookingStatus.CANCELLED, staff, 'Không thể phục vụ');
    assert.equal(cancelled.status, BookingStatus.CANCELLED);
    assert.equal(cancelled.cancellationFee, 0);
  });
}
test('active room and provider can be confirmed by ADMIN', async () => {
  const { booking } = await prepare();
  const result = await service.transition(booking.id, BookingStatus.CONFIRMED, { sub: 'test-admin', role: Role.ADMIN });
  assert.equal(result.status, BookingStatus.CONFIRMED);
  assert.equal(result.totalAmount, booking.totalAmount);
});
function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }
function pausedConfirmation(entity) {
  const locked = deferred(), resume = deferred();
  return { locked: locked.promise, release: resume.resolve, repository: { manager: {
    transaction: (isolation, work) => source.manager.transaction(isolation, manager => work(new Proxy(manager, {
      get(target, prop) {
        if (prop === 'getRepository') return type => {
          const repository = target.getRepository(type);
          if (type !== entity) return repository;
          return new Proxy(repository, { get(repo, member) {
            if (member === 'findOne') return async (...args) => { const value = await repo.findOne(...args); locked.resolve(); await resume.promise; return value; };
            const value = Reflect.get(repo, member); return typeof value === 'function' ? value.bind(repo) : value;
          } });
        };
        const value = Reflect.get(target, prop); return typeof value === 'function' ? value.bind(target) : value;
      },
    }))),
  } } };
}
async function waitForLock() {
  for (let i = 0; i < 200; i++) {
    const [row] = await source.query(`SELECT count(*)::int AS count FROM pg_stat_activity WHERE application_name = 'roomly_booking_confirm_test' AND wait_event_type = 'Lock'`);
    if (row.count > 0) return;
    await delay(10);
  }
  assert.fail('Competing request did not wait for a PostgreSQL row lock');
}
for (const entity of [Room, Provider]) {
  test(`concurrency: ${entity.name} deactivation commits first, confirmation fails`, async () => {
    const data = await prepare(), locked = deferred(), resume = deferred();
    const id = data[entity === Room ? 'room' : 'provider'].id;
    const deactivate = source.manager.transaction(async manager => {
      await manager.getRepository(entity).update(id, { isActive: false });
      locked.resolve(); await resume.promise;
    });
    await locked.promise;
    const confirm = service.transition(data.booking.id, BookingStatus.CONFIRMED, staff);
    const settled = Promise.allSettled([deactivate, confirm]);
    try { await waitForLock(); } finally { resume.resolve(); }
    const results = await settled;
    assert.equal(results[0].status, 'fulfilled');
    assert.equal(results[1].status, 'rejected');
    assert.equal(results[1].reason.message, entity === Room ? 'ROOM_INACTIVE' : 'PROVIDER_INACTIVE');
    assert.equal((await source.getRepository(Booking).findOneByOrFail({ id: data.booking.id })).status, BookingStatus.PENDING);
  });
  test(`concurrency: confirmation locks ${entity.name} first, deactivation waits for its commit`, async () => {
    const data = await prepare(), paused = pausedConfirmation(entity);
    const id = data[entity === Room ? 'room' : 'provider'].id;
    const confirm = new BookingsService(paused.repository).transition(data.booking.id, BookingStatus.CONFIRMED, staff);
    await paused.locked;
    const deactivate = source.getRepository(entity).update(id, { isActive: false });
    const settled = Promise.allSettled([confirm, deactivate]);
    try { await waitForLock(); } finally { paused.release(); }
    const results = await settled;
    assert.equal(results[0].status, 'fulfilled');
    assert.equal(results[0].value.status, BookingStatus.CONFIRMED);
    assert.equal(results[1].status, 'fulfilled');
    assert.equal((await source.getRepository(entity).findOneByOrFail({ id })).isActive, false);
  });
}


// Insert directly to reproduce overlapping legacy/imported data that the current
// RoomBlock API would reject. These fixtures exist only in the disposable schema.
for (const [label, start, end, blocked] of [
  ['overlaps start', '09:30', '10:30', true],
  ['inside booking', '10:15', '10:45', true],
  ['contains booking', '09:00', '12:00', true],
  ['adjacent before', '09:00', '10:00', false],
  ['adjacent after', '11:00', '12:00', false],
]) {
  test(`confirmation checks legacy RoomBlock: ${label}`, async () => {
    const { room, booking } = await prepare();
    await source.getRepository(RoomBlock).save({ id: randomUUID(), roomId: room.id, startAt: new Date(`${date}T${start}:00+07:00`), endAt: new Date(`${date}T${end}:00+07:00`), reason: 'Legacy fixture' });
    if (blocked) {
      await assert.rejects(service.transition(booking.id, BookingStatus.CONFIRMED, staff), { status: 409, message: 'ROOM_CLOSED' });
      assert.equal((await source.getRepository(Booking).findOneByOrFail({ id: booking.id })).status, BookingStatus.PENDING);
    } else {
      const result = await service.transition(booking.id, BookingStatus.CONFIRMED, staff);
      assert.equal(result.status, BookingStatus.CONFIRMED);
    }
  });
}
test('a RoomBlock for another room does not prevent confirmation', async () => {
  const first = await prepare(), second = await prepare();
  await source.getRepository(RoomBlock).save({ id: randomUUID(), roomId: second.room.id, startAt: new Date(`${date}T10:00:00+07:00`), endAt: new Date(`${date}T11:00:00+07:00`), reason: 'Another room' });
  const result = await service.transition(first.booking.id, BookingStatus.CONFIRMED, staff);
  assert.equal(result.status, BookingStatus.CONFIRMED);
});
