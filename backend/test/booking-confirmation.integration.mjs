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
import { RoomsService } from '../dist/rooms/rooms.service.js';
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


const roomsService = new RoomsService(source.getRepository(Room));
for (const { label, changes } of [
  { label: 'capacity', changes: { capacity: 1 } },
  { label: 'opening time', changes: { openTime: '12:00' } },
  { label: 'closing time', changes: { closeTime: '10:30' } },
]) {
  for (const status of [BookingStatus.PENDING, BookingStatus.CONFIRMED]) {
    test(`room edit rejects incompatible ${label} for ${status}`, async () => {
      const { room, booking } = await prepare();
      if (status === BookingStatus.CONFIRMED) await service.transition(booking.id, status, staff);
      await assert.rejects(roomsService.updateRoom(room.id, changes), { status: 409, message: 'ROOM_CHANGE_CONFLICTS_WITH_BOOKINGS' });
      const unchanged = await source.getRepository(Room).findOneByOrFail({ id: room.id });
      assert.equal(unchanged.capacity, 8); assert.equal(unchanged.openTime, '08:00:00'); assert.equal(unchanged.closeTime, '22:00:00');
    });
  }
}
test('room edit allows compatible capacity/opening changes and existing confirmation', async () => {
  const { room, booking } = await prepare();
  await roomsService.updateRoom(room.id, { capacity: 3, openTime: '09:00', closeTime: '12:00' });
  assert.equal((await service.transition(booking.id, BookingStatus.CONFIRMED, staff)).status, BookingStatus.CONFIRMED);
});
for (const status of [BookingStatus.CANCELLED, BookingStatus.REJECTED]) {
  test(`room edit ignores ${status} booking history`, async () => {
    const { room, booking } = await prepare();
    await service.transition(booking.id, status, staff, 'Không thể phục vụ');
    await roomsService.updateRoom(room.id, { capacity: 1, openTime: '12:00', closeTime: '18:00' });
  });
}
test('room edit also protects an ongoing confirmed booking', async () => {
  const { room, booking } = await prepare();
  await source.query(`UPDATE "${schema}"."Booking" SET "status" = 'CONFIRMED', "startAt" = to_timestamp(floor(extract(epoch FROM clock_timestamp())/900)*900)-interval '15 minutes', "endAt" = to_timestamp(floor(extract(epoch FROM clock_timestamp())/900)*900)+interval '45 minutes' WHERE "id" = $1`, [booking.id]);
  await assert.rejects(roomsService.updateRoom(room.id, { capacity: 1 }), { status: 409, message: 'ROOM_CHANGE_CONFLICTS_WITH_BOOKINGS' });
});
test('room edit ignores bookings which have already ended', async () => {
  const { room, booking } = await prepare();
  await source.query(`UPDATE "${schema}"."Booking" SET "status" = 'CONFIRMED', "startAt" = to_timestamp(floor(extract(epoch FROM clock_timestamp())/900)*900)-interval '2 hours', "endAt" = to_timestamp(floor(extract(epoch FROM clock_timestamp())/900)*900)-interval '1 hour' WHERE "id" = $1`, [booking.id]);
  await roomsService.updateRoom(room.id, { capacity: 1 });
});
for (const { label, changes, code } of [
  { label: 'capacity', changes: { capacity: 1 }, code: 'BOOKING_CAPACITY_EXCEEDED' },
  { label: 'opening hours', changes: { openTime: '12:00', closeTime: '18:00' }, code: 'OUTSIDE_OPENING_HOURS' },
]) {
  test(`legacy incompatible ${label} cannot confirm but can reject`, async () => {
    const { room, booking } = await prepare();
    await source.getRepository(Room).update(room.id, changes);
    await assert.rejects(service.transition(booking.id, BookingStatus.CONFIRMED, staff), { status: 409, message: code });
    assert.equal((await source.getRepository(Booking).findOneByOrFail({ id: booking.id })).status, BookingStatus.PENDING);
    assert.equal((await service.transition(booking.id, BookingStatus.REJECTED, staff, 'Không thể phục vụ')).status, BookingStatus.REJECTED);
  });
}


for (const bookingFirst of [false, true]) {
  test(`concurrency: ${bookingFirst ? 'booking creation' : 'room edit'} wins Room lock; incompatible operation fails`, async () => {
    const { room, booking } = await prepare();
    await service.transition(booking.id, BookingStatus.REJECTED, staff, 'Clear fixture');
    const input = { roomId: room.id, startAt: `${date}T12:00:00+07:00`, durationMinutes: 60, guests: 2, contactName: 'Test', contactPhone: '0900000000' };
    const locked = deferred(), resume = deferred();
    const first = source.manager.transaction(async manager => {
      if (bookingFirst) {
        const scoped = new BookingsService({ manager: { transaction: (_isolation, work) => work(manager) } });
        const result = await scoped.createBooking(input, actor);
        locked.resolve(); await resume.promise; return result;
      }
      const scoped = new RoomsService({ manager: { transaction: work => work(manager) } });
      const result = await scoped.updateRoom(room.id, { capacity: 1 });
      locked.resolve(); await resume.promise; return result;
    });
    await locked.promise;
    const second = bookingFirst ? roomsService.updateRoom(room.id, { capacity: 1 }) : service.createBooking(input, actor);
    const settled = Promise.allSettled([first, second]);
    try { await waitForLock(); } finally { resume.resolve(); }
    const results = await settled;
    assert.equal(results[0].status, 'fulfilled');
    assert.equal(results[1].status, 'rejected');
    assert.equal(results[1].reason.status, bookingFirst ? 409 : 400);
    if (bookingFirst) assert.equal(results[1].reason.message, 'ROOM_CHANGE_CONFLICTS_WITH_BOOKINGS');
  });
}
