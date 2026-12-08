// Real PostgreSQL tests for scripts/update-demo-hanoi.mjs and the room search API on its data.
// Run only against a dedicated test database (name must end in _test); never reads .env:
//   DEMO_TEST_DATABASE=roomly_test DEMO_TEST_HOST=127.0.0.1 DEMO_TEST_USER=postgres npm run test:demo-data:integration
// Each test uses a fresh random schema and drops it afterwards.
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DataSource } from 'typeorm';
import { User } from '../dist/users/entities/user.entity.js';
import { Provider } from '../dist/providers/entities/providers.entity.js';
import { Room } from '../dist/rooms/entities/room.entity/room.entity.js';
import { Booking } from '../dist/bookings/entities/booking.entity.js';
import { RoomBlock } from '../dist/room-blocks/entities/room-block.entity/room-block.entity.js';
import { RoomsService } from '../dist/rooms/rooms.service.js';
import { SearchRoomDTO } from '../dist/rooms/dto/search-room.dto.js';
import {
  DEMO_PROVIDERS, DEMO_ROOMS, NGUYEN_CHI_THANH_REFERENCE, ORIGINAL_ROOM_KEYS, distanceFromReferenceKm, seedId,
} from '../scripts/demo-data.mjs';

const database = process.env.DEMO_TEST_DATABASE;
if (!database || !database.endsWith('_test')) throw new Error('Set DEMO_TEST_DATABASE to a dedicated database ending in _test.');
const host = process.env.DEMO_TEST_HOST || '127.0.0.1';
const port = Number(process.env.DEMO_TEST_PORT || 5432);
const user = process.env.DEMO_TEST_USER;
const password = process.env.DEMO_TEST_PASSWORD;

// The original demo dataset as it exists on the public demo: HCM addresses, no coordinates.
const OLD_PROVIDERS = {
  riverfront: ['Riverfront Office', 'riverfront@roomly.example', '0900000101', '25 Lê Lợi, Quận 1, TP.HCM'],
  greenpoint: ['Greenpoint Tower', 'greenpoint@roomly.example', '0900000102', '50 Nguyễn Huệ, Quận 1, TP.HCM'],
  midtown: ['Midtown Hub', 'midtown@roomly.example', '0900000103', '120 Hai Bà Trưng, Quận 1, TP.HCM'],
  lakeside: ['Lakeside Workspace', 'lakeside@roomly.example', '0900000104', '35 Điện Biên Phủ, Bình Thạnh, TP.HCM'],
};
const OLD_ROOM_PROVIDER = {
  atlas: 'riverfront', 'studio-02': 'riverfront', horizon: 'riverfront', focus: 'riverfront', riverside: 'riverfront',
  orchid: 'greenpoint', collab: 'greenpoint', bamboo: 'greenpoint', summit: 'greenpoint', lotus: 'greenpoint',
  central: 'midtown', spark: 'midtown', executive: 'midtown', connect: 'midtown', workshop: 'midtown',
  'lake-view': 'lakeside', nest: 'lakeside', ocean: 'lakeside', sunrise: 'lakeside', retreat: 'lakeside',
};

const day = (offset) => new Date(Date.now() + offset * 86_400_000 + 7 * 3_600_000).toISOString().slice(0, 10);
const at = (offset, time) => `${day(offset)}T${time}:00+07:00`;

async function freshSchema(t, { legacy = true } = {}) {
  const schema = `demo_hanoi_${randomBytes(6).toString('hex')}`;
  const admin = new DataSource({ type: 'postgres', host, port, username: user, password, database });
  await admin.initialize();
  await admin.query(`CREATE SCHEMA "${schema}"`);
  await admin.destroy();
  const source = new DataSource({
    type: 'postgres', host, port, username: user, password, database, schema,
    entities: [User, Provider, Room, Booking, RoomBlock], synchronize: true, logging: false,
    extra: { options: `-c search_path=${schema}` },
  });
  await source.initialize();
  // Per-test cleanup (a root-level after() hook would fire after the first awaited test).
  t.after(async () => {
    await source.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await source.destroy();
  });
  await source.query(`INSERT INTO "User" (id, name, email, "passwordHash", role) VALUES ('u1', 'Khách', 'c@example.com', 'x', 'CUSTOMER')`);
  if (legacy) {
    for (const [key, [name, email, phone, address]] of Object.entries(OLD_PROVIDERS)) {
      await source.query(`INSERT INTO "Providers" (id, name, description, email, phone, address) VALUES ($1, $2, 'cũ', $3, $4, $5)`,
        [seedId(`provider:${key}`), name, email, phone, address]);
    }
    for (const key of ORIGINAL_ROOM_KEYS) {
      await source.query(`INSERT INTO "Room" (id, "providerId", name, description, capacity, "pricePerHour", "openTime", "closeTime", "imageUrl", "isActive")
        VALUES ($1, $2, $3, 'cũ', 8, 0, '08:00', '22:00', $4, $5)`,
      [seedId(`room:${key}`), seedId(`provider:${OLD_ROOM_PROVIDER[key]}`), `Old ${key}`, `https://img/${key}.jpg`, key !== 'retreat']);
    }
    await source.query(`INSERT INTO "Booking" (id, "userId", "roomId", "startAt", "endAt", guests, "contactName", "contactPhone", status, "totalAmount", "cancellationFee")
      VALUES ('b-atlas', 'u1', $1, $2, $3, 4, 'A', '0900', 'CONFIRMED', 100000, 0),
             ('b-riverside', 'u1', $4, $5, $6, 2, 'A', '0900', 'PENDING', 100000, 0)`,
    [seedId('room:atlas'), at(2, '10:00'), at(2, '11:00'), seedId('room:riverside'), at(3, '09:00'), at(3, '10:00')]);
  }
  // A real, user-created provider and room that must never change.
  await source.query(`INSERT INTO "Providers" (id, name, email, phone, address, latitude, longitude) VALUES ('real', 'Công ty Thật', 'a@real.vn', '0911', '1 Phố Thật, Hà Nội', 21.03, 105.85)`);
  await source.query(`INSERT INTO "Room" (id, "providerId", name, capacity, "pricePerHour", "openTime", "closeTime") VALUES ('real-room', 'real', 'Phòng Thật', 5, 0, '09:00', '17:00')`);
  const connectionString = `postgresql://${encodeURIComponent(user ?? '')}${password ? `:${encodeURIComponent(password)}` : ''}@${host}:${port}/${database}?options=${encodeURIComponent(`-c search_path=${schema}`)}`;
  return { source, connectionString };
}

const script = fileURLToPath(new URL('../scripts/update-demo-hanoi.mjs', import.meta.url));
// Runs the real CLI exactly as an operator would, with DATABASE_URL pointing at the test schema.
function cli(connectionString, args = []) {
  return new Promise((resolve) => {
    execFile(process.execPath, [script, ...args], { env: { ...process.env, DATABASE_URL: connectionString } },
      (error, stdout, stderr) => resolve({ code: error ? error.code : 0, out: `${stdout}${stderr}` }));
  });
}
const applyArgs = ['--apply', `--confirm-host=${host}`];
const snapshot = async (source, sql) => JSON.stringify(await source.query(sql));

await test('dry-run reports changes but writes nothing', async (t) => {
  const { source, connectionString } = await freshSchema(t);
  const before = await snapshot(source, 'SELECT * FROM "Providers" ORDER BY id');
  const result = await cli(connectionString);
  assert.equal(result.code, 0, result.out);
  assert.match(result.out, /DRY-RUN hợp lệ, chưa lưu: 30 thay đổi/);
  assert.match(result.out, /latitude: null → 21\.026134/);
  assert.match(result.out, /Google Maps: https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=Highlands\+Coffee\+VTV\+Inside/);
  assert.equal(await snapshot(source, 'SELECT * FROM "Providers" ORDER BY id'), before);
});

await test('--apply refuses to run without a matching --confirm-host', async (t) => {
  const { source, connectionString } = await freshSchema(t);
  const before = await snapshot(source, 'SELECT * FROM "Providers" ORDER BY id');
  for (const args of [['--apply'], ['--apply', '--confirm-host=ep-other.neon.tech']]) {
    const result = await cli(connectionString, args);
    assert.equal(result.code, 1);
    assert.match(result.out, /--confirm-host=/);
  }
  assert.equal(await snapshot(source, 'SELECT * FROM "Providers" ORDER BY id'), before);
});

await test('apply moves demo data to Hanoi in place, keeps bookings and real data, and is idempotent', async (t) => {
  const { source, connectionString } = await freshSchema(t);
  const bookingsBefore = await snapshot(source, 'SELECT * FROM "Booking" ORDER BY id');
  const realBefore = await snapshot(source, `SELECT p.*, r.* FROM "Providers" p JOIN "Room" r ON r."providerId" = p.id WHERE p.id = 'real'`);

  const first = await cli(connectionString, applyArgs);
  assert.equal(first.code, 0, first.out);
  assert.match(first.out, /ĐÃ LƯU: 30 thay đổi/);

  const providers = await source.query('SELECT id, address, latitude, longitude FROM "Providers" WHERE id = ANY($1)', [DEMO_PROVIDERS.map((p) => p.id)]);
  assert.equal(providers.length, 6);
  for (const row of providers) {
    assert.equal(typeof row.latitude, 'number');
    assert.match(row.address, /Hà Nội$/);
  }
  const perProvider = await source.query(`SELECT "providerId", count(*)::int AS n FROM "Room" WHERE "isActive" AND id = ANY($1) GROUP BY 1`, [DEMO_ROOMS.map((r) => r.id)]);
  assert.deepEqual(perProvider.map((row) => row.n), [4, 4, 4, 4, 4, 4]);
  assert.equal(await snapshot(source, 'SELECT * FROM "Booking" ORDER BY id'), bookingsBefore);
  assert.equal(await snapshot(source, `SELECT p.*, r.* FROM "Providers" p JOIN "Room" r ON r."providerId" = p.id WHERE p.id = 'real'`), realBefore);
  // Existing room images are preserved; the moved room keeps its booking under the new provider.
  const [atlas] = await source.query('SELECT "imageUrl" FROM "Room" WHERE id = $1', [seedId('room:atlas')]);
  assert.equal(atlas.imageUrl, 'https://img/atlas.jpg');
  const [moved] = await source.query(`SELECT r."providerId" FROM "Booking" b JOIN "Room" r ON r.id = b."roomId" WHERE b.id = 'b-riverside'`);
  assert.equal(moved.providerId, seedId('provider:haibatrung'));

  const second = await cli(connectionString, applyArgs);
  assert.equal(second.code, 0);
  assert.match(second.out, /Không có gì cần thay đổi/);
});

await test('refuses capacity/hour changes that would break an active future booking', async (t) => {
  const { source, connectionString } = await freshSchema(t);
  // Bamboo Room becomes capacity 4, 08:30–18:30 in Hanoi; a 6-guest booking makes that unsafe.
  await source.query(`INSERT INTO "Booking" (id, "userId", "roomId", "startAt", "endAt", guests, "contactName", "contactPhone", status, "totalAmount", "cancellationFee")
    VALUES ('b-bamboo', 'u1', $1, $2, $3, 6, 'A', '0900', 'CONFIRMED', 100000, 0)`, [seedId('room:bamboo'), at(4, '19:00'), at(4, '20:00')]);
  const before = await snapshot(source, 'SELECT * FROM "Providers" ORDER BY id');
  const result = await cli(connectionString, applyArgs);
  assert.equal(result.code, 2, result.out);
  assert.match(result.out, /! Booking b-bamboo/);
  assert.equal(await snapshot(source, 'SELECT * FROM "Providers" ORDER BY id'), before);
});

await test('refuses demo-ID rows that were turned into real data, and contact clashes', async (t) => {
  const { source, connectionString } = await freshSchema(t);
  await source.query(`UPDATE "Providers" SET email = 'owner@real-venue.vn' WHERE id = $1`, [seedId('provider:midtown')]);
  await source.query(`INSERT INTO "Providers" (id, name, email, phone, address) VALUES ('clash', 'Khác', 'haibatrung@roomly.example', '0922', 'Hà Nội')`);
  const result = await cli(connectionString, applyArgs);
  assert.equal(result.code, 2, result.out);
  assert.equal(result.out.split('\n').filter((line) => line.startsWith('  ! ')).length, 2);
  const [{ n }] = await source.query('SELECT count(*)::int AS n FROM "Providers" WHERE latitude IS NOT NULL');
  assert.equal(n, 1, 'only the real provider has coordinates; nothing was written');
});

await test('creates the full dataset on an empty database', async (t) => {
  const { source, connectionString } = await freshSchema(t, { legacy: false });
  const result = await cli(connectionString, applyArgs);
  assert.match(result.out, /ĐÃ LƯU: 30 thay đổi \(6 Provider mới, 0 Provider sửa, 24 phòng mới, 0 phòng sửa\)/);
  const [{ n }] = await source.query('SELECT count(*)::int AS n FROM "Room" WHERE id = ANY($1)', [DEMO_ROOMS.map((r) => r.id)]);
  assert.equal(n, 24);
});

await test('room search returns marker data, honours time, capacity and hours, and sorts by distance without a radius', async (t) => {
  const { source, connectionString } = await freshSchema(t);
  assert.equal((await cli(connectionString, applyArgs)).code, 0);
  const service = new RoomsService(source.getRepository(Room));
  const search = (extra = {}) => service.searchAvailable(Object.assign(new SearchRoomDTO(), {
    startAt: at(2, '10:00'), endAt: at(2, '11:00'), ...extra,
  }));

  // Time-only: all 24 demo rooms + the real room, except Atlas (booked 10:00–11:00 that day).
  const all = await search();
  assert.equal(all.total, 24);
  assert.ok(!all.items.some((item) => item.id === seedId('room:atlas')));
  for (const item of all.items) {
    assert.equal(typeof item.providerId, 'string');
    assert.equal(typeof item.providerName, 'string');
    assert.equal(typeof item.address, 'string');
    assert.equal(typeof item.latitude, 'number');
    assert.equal(typeof item.longitude, 'number');
  }
  // Adjacent slot: Atlas is available again from 11:00.
  const adjacent = await search({ startAt: at(2, '11:00'), endAt: at(2, '12:00') });
  assert.ok(adjacent.items.some((item) => item.id === seedId('room:atlas')));

  // Around the Nguyễn Chí Thanh – Huỳnh Thúc Kháng junction. Verified venues: Since Tea Chùa Láng 0.50 km,
  // Nâu Coffee Roasters 0.60, Highlands Coffee VTV Inside 0.80, Highlands Coffee Lancaster Ha Noi 1.18,
  // Starbucks Lotte Liễu Giai 1.41, Dreamplex Thai Ha 1.46. The real provider (21.03, 105.85) is 4.47 km away.
  // Distance only sorts; it never removes a room.
  const nct = { latitude: NGUYEN_CHI_THANH_REFERENCE.latitude, longitude: NGUYEN_CHI_THANH_REFERENCE.longitude };
  const providerOrder = (items) => [...new Map(items.map((item) => [item.providerName, true])).keys()];
  const near = await search(nct);
  assert.equal(near.total, all.total, 'a location returns the same rooms as a time-only search');
  assert.deepEqual(providerOrder(near.items), ['Since Tea Chùa Láng', 'Nâu Coffee Roasters', 'Highlands Coffee VTV Inside',
    'Highlands Coffee Lancaster Ha Noi', 'Starbucks Lotte Liễu Giai', 'Dreamplex Thai Ha', 'Công ty Thật']);
  assert.deepEqual(near.items.map((item) => item.distanceKm), near.items.map((item) => item.distanceKm).sort((a, b) => a - b));
  for (const item of near.items.filter((i) => i.providerName !== 'Công ty Thật')) {
    const p = DEMO_PROVIDERS.find((provider) => provider.id === item.providerId);
    assert.equal(item.distanceKm, Math.round(distanceFromReferenceKm(p) * 100) / 100, `${p.name}: Haversine distance`);
  }
  // A distant point (Long Biên, ~8 km away) still returns every available room, nearest first.
  const far = await search({ latitude: 21.0466, longitude: 105.889 });
  assert.equal(far.total, all.total);
  assert.ok(far.items.every((item) => item.distanceKm > 3));
  assert.deepEqual(far.items.map((item) => item.distanceKm), far.items.map((item) => item.distanceKm).sort((a, b) => a - b));
  // Capacity still filters: only rooms for 16+ people remain.
  const big = await search({ ...nct, minCapacity: 16 });
  assert.ok(big.items.length > 0 && big.items.every((item) => item.capacity >= 16));
  // Opening hours still filter: an evening slot after most rooms close.
  const late = await search({ ...nct, startAt: at(2, '21:30'), endAt: at(2, '22:00') });
  assert.ok(late.items.every((item) => item.closeTime.slice(0, 5) >= '22:00'));
});

// The fictional Hanoi dataset that production had before the real venues (Dec 2026).
const FICTIONAL_HANOI = {
  riverfront: ['Hồ Gươm Meeting Loft (Demo)', '27 Tràng Tiền, Hoàn Kiếm, Hà Nội', 21.02445, 105.8554],
  greenpoint: ['Thái Hà CoLab (Demo)', '112 Thái Hà, Đống Đa, Hà Nội', 21.0125, 105.8203],
  midtown: ['Dịch Vọng Startup Hub (Demo)', '18 Trần Thái Tông, Cầu Giấy, Hà Nội', 21.0333, 105.7896],
  lakeside: ['West Lake Studio Rooms (Demo)', '41 Xuân Diệu, Tây Hồ, Hà Nội', 21.0642, 105.828],
  haibatrung: ['Lò Đúc Workspace (Demo)', '86 Lò Đúc, Hai Bà Trưng, Hà Nội', 21.0147, 105.8579],
  thanhxuan: ['Nguyễn Trãi Business Corner (Demo)', '235 Nguyễn Trãi, Thanh Xuân, Hà Nội', 20.9985, 105.812],
};

await test('moves the fictional "(Demo)" Hanoi providers to the verified venues, keeping IDs, rooms and bookings', async (t) => {
  const { source, connectionString } = await freshSchema(t);
  // Bring the legacy fixture to the previous (fictional Hanoi) state, as production is today.
  for (const [key, [name, address, latitude, longitude]] of Object.entries(FICTIONAL_HANOI)) {
    const p = DEMO_PROVIDERS.find((item) => item.key === key);
    await source.query(`INSERT INTO "Providers" (id, name, description, email, phone, address, latitude, longitude)
      VALUES ($1, $2, 'Dữ liệu minh họa (demo): địa điểm hư cấu.', $3, $4, $5, $6, $7)
      ON CONFLICT (id) DO UPDATE SET name = $2, description = EXCLUDED.description, address = $5, latitude = $6, longitude = $7`,
    [p.id, name, p.email, p.phone, address, latitude, longitude]);
  }
  for (const room of DEMO_ROOMS) {
    const name = room.key === 'loduc-boardroom' ? 'Lò Đúc Boardroom' : room.name;
    await source.query(`INSERT INTO "Room" (id, "providerId", name, description, capacity, "pricePerHour", "openTime", "closeTime", "imageUrl", "isActive")
      VALUES ($1, $2, $3, 'mô tả cũ', $4, 0, $5, $6, $7, true)
      ON CONFLICT (id) DO UPDATE SET "providerId" = $2, name = $3, description = 'mô tả cũ', capacity = $4, "openTime" = $5, "closeTime" = $6, "isActive" = true`,
    [room.id, room.providerId, name, room.capacity, room.openTime, room.closeTime, `https://img/${room.key}.jpg`]);
  }
  const bookingsBefore = await snapshot(source, 'SELECT * FROM "Booking" ORDER BY id');
  const roomLinksBefore = await snapshot(source, 'SELECT id, "providerId", "imageUrl", "pricePerHour" FROM "Room" ORDER BY id');

  const preview = await cli(connectionString);
  assert.equal(preview.code, 0, preview.out);
  assert.match(preview.out, /DRY-RUN hợp lệ, chưa lưu: 30 thay đổi \(0 Provider mới, 6 Provider sửa, 0 phòng mới, 24 phòng sửa\)/);
  assert.match(preview.out, /name: "Hồ Gươm Meeting Loft \(Demo\)" → "Highlands Coffee VTV Inside"/);
  const [{ n: unchanged }] = await source.query(`SELECT count(*)::int AS n FROM "Providers" WHERE name LIKE '%(Demo)'`);
  assert.equal(unchanged, 6, 'dry-run wrote nothing');

  const applied = await cli(connectionString, applyArgs);
  assert.equal(applied.code, 0, applied.out);
  const rows = await source.query('SELECT id, name, email, phone, address, latitude, longitude, description FROM "Providers" WHERE id = ANY($1) ORDER BY id',
    [DEMO_PROVIDERS.map((p) => p.id)]);
  for (const row of rows) {
    const p = DEMO_PROVIDERS.find((item) => item.id === row.id);
    assert.deepEqual([row.name, row.email, row.phone, row.address, row.latitude, row.longitude],
      [p.name, p.email, p.phone, p.address, p.latitude, p.longitude]);
    assert.equal(row.description, p.description);
    assert.doesNotMatch(row.description, /mô phỏng|demo/i);
  }
  assert.equal(await snapshot(source, 'SELECT * FROM "Booking" ORDER BY id'), bookingsBefore);
  assert.equal(await snapshot(source, 'SELECT id, "providerId", "imageUrl", "pricePerHour" FROM "Room" ORDER BY id'), roomLinksBefore);
  const roomRows = await source.query('SELECT id, description, capacity, "openTime", "closeTime" FROM "Room" WHERE id = ANY($1)', [DEMO_ROOMS.map((r) => r.id)]);
  for (const row of roomRows) {
    const r = DEMO_ROOMS.find((item) => item.id === row.id);
    assert.deepEqual([row.description, row.capacity, row.openTime.slice(0, 5), row.closeTime.slice(0, 5)],
      [r.description, r.capacity, r.openTime, r.closeTime]);
  }
  const [boardroom] = await source.query('SELECT name FROM "Room" WHERE id = $1', [seedId('room:loduc-boardroom')]);
  assert.equal(boardroom.name, 'Boardroom 12');

  const again = await cli(connectionString, applyArgs);
  assert.equal(again.code, 0);
  assert.match(again.out, /Không có gì cần thay đổi/);
});

// The six-district Hanoi venues that production has today (before the Nguyễn Chí Thanh move).
const SIX_DISTRICT_HANOI = {
  riverfront: ['Spaces Belvedere', '28A Trần Hưng Đạo, Hoàn Kiếm, Hà Nội', 21.020219, 105.85549],
  greenpoint: ['Starbucks – Viet Tower', 'Viet Tower, 1-2 Thái Hà, Đống Đa, Hà Nội', 21.00914, 105.823802],
  midtown: ['Regus Cau Giay', 'Tòa UDIC N04, Hoàng Đạo Thúy, Cầu Giấy, Hà Nội', 21.008744, 105.8007],
  lakeside: ['HQ Au Co Street', '103 Âu Cơ, Tây Hồ, Hà Nội', 21.062892, 105.831906],
  haibatrung: ['Starbucks Bà Triệu', '314 Bà Triệu, Hai Bà Trưng, Hà Nội', 21.010844, 105.848957],
  thanhxuan: ['Starbucks Royal City', 'Tòa R3 Royal City, 72 Nguyễn Trãi, Thanh Xuân, Hà Nội', 21.003042, 105.814942],
};

await test('moves the six-district venues to Nguyễn Chí Thanh: only providers change; rooms, bookings, blocks stay', async (t) => {
  const { source, connectionString } = await freshSchema(t, { legacy: false });
  assert.equal((await cli(connectionString, applyArgs)).code, 0, 'start from a full current dataset');
  for (const [key, [name, address, latitude, longitude]] of Object.entries(SIX_DISTRICT_HANOI)) {
    await source.query('UPDATE "Providers" SET name = $2, description = $3, address = $4, latitude = $5, longitude = $6 WHERE id = $1',
      [seedId(`provider:${key}`), name, `Mô tả cũ của ${name}.`, address, latitude, longitude]);
  }
  await source.query(`INSERT INTO "Booking" (id, "userId", "roomId", "startAt", "endAt", guests, "contactName", "contactPhone", status, "totalAmount", "cancellationFee")
    VALUES ('b-nct', 'u1', $1, $2, $3, 2, 'A', '0900', 'CONFIRMED', 100000, 0)`, [seedId('room:atlas'), at(3, '09:00'), at(3, '10:00')]);
  await source.query(`INSERT INTO "RoomBlock" (id, "roomId", "startAt", "endAt", reason)
    VALUES ('rb-nct', $1, $2, $3, 'Bảo trì')`, [seedId('room:orchid'), at(5, '08:00'), at(5, '12:00')]);
  const keep = 'SELECT (SELECT md5(string_agg(b::text, \'|\' ORDER BY b.id)) FROM "Booking" b) || (SELECT md5(string_agg(x::text, \'|\' ORDER BY x.id)) FROM "RoomBlock" x) || (SELECT md5(string_agg(u::text, \'|\' ORDER BY u.id)) FROM "User" u) || (SELECT md5(string_agg(r::text, \'|\' ORDER BY r.id)) FROM "Room" r) AS h';
  const [{ h: before }] = await source.query(keep);

  const preview = await cli(connectionString);
  assert.equal(preview.code, 0, preview.out);
  assert.match(preview.out, /DRY-RUN hợp lệ, chưa lưu: 6 thay đổi \(0 Provider mới, 6 Provider sửa, 0 phòng mới, 0 phòng sửa\)/);
  assert.match(preview.out, /name: "Spaces Belvedere" → "Highlands Coffee VTV Inside"/);
  assert.match(preview.out, /Khu vực demo: các địa điểm cách Ngã tư Nguyễn Chí Thanh – Huỳnh Thúc Kháng .* tối đa 3 km/);
  const [{ n: stillOld }] = await source.query(`SELECT count(*)::int AS n FROM "Providers" WHERE name = 'Spaces Belvedere'`);
  assert.equal(stillOld, 1, 'dry-run wrote nothing');

  const applied = await cli(connectionString, applyArgs);
  assert.equal(applied.code, 0, applied.out);
  assert.match(applied.out, /ĐÃ LƯU: 6 thay đổi/);
  const [{ h: after }] = await source.query(keep);
  assert.equal(after, before, 'rooms, bookings, room blocks and users are unchanged');
  const rows = await source.query('SELECT id, name, address, latitude, longitude, email, phone FROM "Providers" WHERE id = ANY($1)', [DEMO_PROVIDERS.map((p) => p.id)]);
  assert.equal(rows.length, 6);
  for (const row of rows) {
    const p = DEMO_PROVIDERS.find((item) => item.id === row.id);
    assert.deepEqual([row.name, row.address, row.latitude, row.longitude, row.email, row.phone], [p.name, p.address, p.latitude, p.longitude, p.email, p.phone]);
    assert.ok(distanceFromReferenceKm(row) <= 3);
  }
  const [{ n: total }] = await source.query('SELECT count(*)::int AS n FROM "Providers"');
  assert.equal(total, 7, 'no duplicate providers: six demo providers plus the one real provider');
  assert.match((await cli(connectionString, applyArgs)).out, /Không có gì cần thay đổi/);
});
