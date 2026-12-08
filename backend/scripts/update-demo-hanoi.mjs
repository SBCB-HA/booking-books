// Bring the RoomLy demo dataset in line with scripts/demo-data.mjs, in place: six real, verified
// venues around Nguyễn Chí Thanh street, Hanoi (name, address, coordinates) with simulated rooms,
// prices, availability and bookings. Provider name/description/address/coordinates are updated;
// room rows are only written if they differ from demo-data.mjs (normally they already match), and
// prices and bookings are never touched. Works from any earlier demo state: the original HCM data,
// the fictional Hanoi "(Demo)" providers, the six-district Hanoi venues, or an empty database.
//
//   Preview (default, never writes):  node --env-file=<file> scripts/update-demo-hanoi.mjs
//   Apply:                            node --env-file=<file> scripts/update-demo-hanoi.mjs --apply --confirm-host=<db host>
//
// Safety properties:
// - Only rows whose IDs are the stable demo IDs from demo-data.mjs are touched. Demo providers must
//   still have a @roomly.example email; otherwise the script stops (the row may now be real data).
// - Rows are updated in place (no DELETE): bookings, RoomBlocks, users and foreign keys stay intact.
//   Four original demo rooms move to the two new demo providers; their bookings move with them.
// - Room capacity/hours changes are refused if they would invalidate an active future booking.
// - Everything runs in one transaction with row locks (FOR UPDATE on the demo Provider/Room rows,
//   which serializes with booking creation). Preview runs the same writes and then ROLLBACKs, so it
//   also validates every database constraint. Running --apply twice changes nothing the second time.
// - --apply requires --confirm-host matching the DATABASE_URL host, so a production database is
//   never written by accident. No schema change, no migration, no exclusion-constraint change.
import pg from 'pg';
import { pathToFileURL } from 'node:url';
import {
  DEMO_AREA_MAX_KM, DEMO_PROVIDERS, DEMO_ROOMS, NGUYEN_CHI_THANH_REFERENCE, SITE_DISCLOSURE,
  directionsUrl, distanceFromReferenceKm,
} from './demo-data.mjs';
import { planDemoUpdate, validateDataset } from './demo-plan.mjs';

function parseArgs(argv) {
  const apply = argv.includes('--apply');
  const confirm = argv.find((arg) => arg.startsWith('--confirm-host='))?.slice('--confirm-host='.length);
  const unknown = argv.filter((arg) => !['--apply', '--dry-run'].includes(arg) && !arg.startsWith('--confirm-host='));
  if (unknown.length) throw new Error(`Tham số không hợp lệ: ${unknown.join(' ')}`);
  if (apply && argv.includes('--dry-run')) throw new Error('Chọn --dry-run hoặc --apply, không dùng cả hai.');
  return { apply, confirm };
}

function databaseHost(url) {
  try { return new URL(url).hostname; } catch { throw new Error('DATABASE_URL không hợp lệ.'); }
}

async function fingerprint(client, demoProviderIds, demoRoomIds) {
  const { rows: [row] } = await client.query(`SELECT
      (SELECT count(*) FROM "User")::int AS users,
      (SELECT count(*) FROM "Booking")::int AS bookings,
      (SELECT md5(coalesce(string_agg(b::text, '|' ORDER BY b.id), '')) FROM "Booking" b) AS booking_hash,
      (SELECT count(*) FROM "RoomBlock")::int AS blocks,
      (SELECT md5(coalesce(string_agg(p::text, '|' ORDER BY p.id), '')) FROM "Providers" p WHERE NOT (p.id = ANY($1::text[]))) AS other_providers,
      (SELECT md5(coalesce(string_agg(r::text, '|' ORDER BY r.id), '')) FROM "Room" r WHERE NOT (r.id = ANY($2::text[]))) AS other_rooms`,
  [demoProviderIds, demoRoomIds]);
  return row;
}

export async function runDemoUpdate({ connectionString, apply = false, log = console.log }) {
  const datasetErrors = validateDataset();
  if (datasetErrors.length) throw new Error(`Bộ dữ liệu demo không hợp lệ:\n- ${datasetErrors.join('\n- ')}`);

  const providerIds = DEMO_PROVIDERS.map((p) => p.id);
  const roomIds = DEMO_ROOMS.map((r) => r.id);
  const client = new pg.Client({ connectionString, application_name: 'roomly_demo_hanoi_update' });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL lock_timeout = '5s'`);
    await client.query(`SET LOCAL statement_timeout = '30s'`);

    // Lock demo rows first so no booking can be created/confirmed on them while we check and write.
    const { rows: existingProviders } = await client.query(
      'SELECT * FROM "Providers" WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE', [providerIds]);
    const { rows: existingRooms } = await client.query(
      'SELECT * FROM "Room" WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE', [roomIds]);

    const contacts = DEMO_PROVIDERS.flatMap((p) => [[p.id, p.email.toLowerCase()], [p.id, p.phone]]);
    const { rows: contactConflicts } = await client.query(`
      SELECT p.id, p.name, c.value FROM "Providers" p
      JOIN unnest($1::text[], $2::text[]) AS c(owner, value) ON lower(p.email) = c.value OR p.phone = c.value
      WHERE p.id <> c.owner`, [contacts.map(([owner]) => owner), contacts.map(([, value]) => value)]);

    // Active future bookings that the new capacity/opening hours would make invalid.
    const { rows: bookingConflicts } = await client.query(`
      WITH target AS (
        SELECT * FROM unnest($1::text[], $2::text[], $3::int[], $4::time[], $5::time[])
          AS t(room_id, room_name, capacity, open_time, close_time)
      )
      SELECT b.id, b.status, b.guests, t.room_name AS "roomName",
        to_char(b."startAt" AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS "localStart",
        to_char(b."endAt" AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI') AS "localEnd"
      FROM "Booking" b JOIN target t ON t.room_id = b."roomId"
      WHERE b.status IN ('PENDING', 'CONFIRMED') AND b."endAt" > clock_timestamp()
        AND (b.guests > t.capacity
          OR (b."startAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <> (b."endAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
          OR (b."startAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::time < t.open_time
          OR (b."endAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::time > t.close_time)
      ORDER BY b."startAt"`,
    [DEMO_ROOMS.map((r) => r.id), DEMO_ROOMS.map((r) => r.name), DEMO_ROOMS.map((r) => r.capacity),
      DEMO_ROOMS.map((r) => r.openTime), DEMO_ROOMS.map((r) => r.closeTime)]);

    const { rows: bookingCounts } = await client.query(`
      SELECT "roomId", count(*)::int AS total,
        count(*) FILTER (WHERE status IN ('PENDING', 'CONFIRMED') AND "endAt" > clock_timestamp())::int AS upcoming
      FROM "Booking" WHERE "roomId" = ANY($1::text[]) GROUP BY "roomId"`, [roomIds]);
    const { rows: [others] } = await client.query(`SELECT
      (SELECT count(*) FROM "Providers" WHERE NOT (id = ANY($1::text[])))::int AS providers,
      (SELECT count(*) FROM "Room" WHERE NOT (id = ANY($2::text[])))::int AS rooms,
      (SELECT count(*) FROM "Room" WHERE "providerId" = ANY($1::text[]) AND NOT (id = ANY($2::text[])))::int AS extra_rooms_on_demo`,
    [providerIds, roomIds]);

    const plan = planDemoUpdate({ existingProviders, existingRooms, contactConflicts, bookingConflicts });
    const before = await fingerprint(client, providerIds, roomIds);

    log(`Chế độ: ${apply ? 'APPLY (sẽ COMMIT)' : 'DRY-RUN (chỉ xem trước, ROLLBACK)'}`);
    log(`Tìm thấy ${existingProviders.length}/${DEMO_PROVIDERS.length} Provider demo và ${existingRooms.length}/${DEMO_ROOMS.length} phòng demo theo ID ổn định.`);
    log(`Dữ liệu không phải demo (không bị đụng tới): ${others.providers} Provider, ${others.rooms} phòng; ${before.users} User, ${before.bookings} Booking, ${before.blocks} RoomBlock.`);
    if (others.extra_rooms_on_demo) log(`Lưu ý: ${others.extra_rooms_on_demo} phòng không phải demo đang thuộc Provider demo; giữ nguyên.`);

    log(`\nChân trang hiển thị "${SITE_DISCLOSURE}"; mô tả phòng/Provider không lặp lại nhãn này.`);
    const ref = NGUYEN_CHI_THANH_REFERENCE;
    log(`Khu vực demo: các địa điểm cách ${ref.label} (${ref.latitude}, ${ref.longitude}) tối đa ${DEMO_AREA_MAX_KM} km.`);
    log('Địa điểm thật và link chỉ đường để duyệt thủ công:');
    for (const p of DEMO_PROVIDERS) {
      log(`  • ${p.street}: ${p.name} — ${p.address} (${p.latitude}, ${p.longitude}) · cách ${distanceFromReferenceKm(p).toFixed(2)} km`);
      log(`      Google Maps hiển thị: "${p.googleMapsName}"`);
      log(`      nguồn: ${p.source.url}`);
      log(`      Google Maps: ${directionsUrl(p)}`);
    }
    log('');

    const counts = Object.fromEntries(bookingCounts.map((row) => [row.roomId, row]));
    for (const op of [...plan.providerOps, ...plan.roomOps]) {
      const label = op.table === 'Providers' ? `Provider ${op.target.key}` : `Room ${op.target.key}`;
      const extra = op.table === 'Room' && counts[op.target.id]
        ? ` [giữ ${counts[op.target.id].total} booking, ${counts[op.target.id].upcoming} sắp tới]` : '';
      if (op.kind === 'create') log(`  + TẠO ${label}: ${op.target.name}${op.table === 'Providers' ? ` — ${op.target.address} (${op.target.latitude}, ${op.target.longitude})` : ''}`);
      else if (op.kind === 'unchanged') log(`  = GIỮ ${label}: không đổi${extra}`);
      else {
        log(`  ~ SỬA ${label}${extra}`);
        for (const [field, { before: b, after: a }] of Object.entries(op.changes)) {
          const providerKey = (id) => DEMO_PROVIDERS.find((p) => p.id === id)?.key ?? id;
          const show = (v) => (field === 'providerId' ? providerKey(v)
            : typeof v === 'string' && v.length > 70 ? `${v.slice(0, 67)}…` : JSON.stringify(v));
          log(`      ${field}: ${show(b)} → ${show(a)}`);
        }
      }
    }

    if (plan.problems.length) {
      await client.query('ROLLBACK');
      log('\nKHÔNG thực hiện vì có vấn đề cần xử lý:');
      for (const problem of plan.problems) log(`  ! ${problem}`);
      return { ok: false, plan, problems: plan.problems };
    }

    let writes = 0;
    for (const op of plan.providerOps) {
      const t = op.target;
      if (op.kind === 'create') {
        await client.query(`INSERT INTO "Providers" (id, name, description, email, phone, address, latitude, longitude, "isActive")
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)`, [t.id, t.name, t.description, t.email, t.phone, t.address, t.latitude, t.longitude]);
        writes += 1;
      } else if (op.kind === 'update') {
        await client.query(`UPDATE "Providers" SET name = $2, description = $3, address = $4, latitude = $5, longitude = $6,
          "isActive" = true, "updatedAt" = now() WHERE id = $1`, [t.id, t.name, t.description, t.address, t.latitude, t.longitude]);
        writes += 1;
      }
    }
    for (const op of plan.roomOps) {
      const t = op.target;
      if (op.kind === 'create') {
        await client.query(`INSERT INTO "Room" (id, "providerId", name, description, capacity, "pricePerHour", "openTime", "closeTime", "imageUrl", "isActive")
          VALUES ($1, $2, $3, $4, $5, 0, $6, $7, $8, true)`, [t.id, t.providerId, t.name, t.description, t.capacity, t.openTime, t.closeTime, t.photo]);
        writes += 1;
      } else if (op.kind === 'update') {
        // imageUrl and pricePerHour are intentionally left as they are.
        await client.query(`UPDATE "Room" SET "providerId" = $2, name = $3, description = $4, capacity = $5, "openTime" = $6,
          "closeTime" = $7, "isActive" = true, "updatedAt" = now() WHERE id = $1`,
        [t.id, t.providerId, t.name, t.description, t.capacity, t.openTime, t.closeTime]);
        writes += 1;
      }
    }

    // Verify inside the transaction before COMMIT.
    const after = await fingerprint(client, providerIds, roomIds);
    const failures = [];
    for (const key of ['users', 'bookings', 'booking_hash', 'blocks', 'other_providers', 'other_rooms']) {
      if (before[key] !== after[key]) failures.push(`${key} đã thay đổi`);
    }
    const { rows: located } = await client.query(`
      SELECT p.id, p.latitude, p.longitude, count(r.id) FILTER (WHERE r."isActive" AND r.id = ANY($2::text[]))::int AS rooms
      FROM "Providers" p LEFT JOIN "Room" r ON r."providerId" = p.id
      WHERE p.id = ANY($1::text[]) AND p."isActive" GROUP BY p.id`, [providerIds, roomIds]);
    if (located.length !== DEMO_PROVIDERS.length) failures.push('thiếu Provider demo đang hoạt động');
    for (const row of located) {
      if (typeof row.latitude !== 'number' || typeof row.longitude !== 'number') failures.push(`${row.id} thiếu tọa độ số`);
      if (row.rooms !== 4) failures.push(`${row.id} có ${row.rooms} phòng demo đang hoạt động (cần 4)`);
    }
    if (failures.length) {
      await client.query('ROLLBACK');
      throw new Error(`Kiểm tra sau cập nhật thất bại, đã ROLLBACK: ${failures.join('; ')}`);
    }

    const summary = `${writes} thay đổi (${plan.providerOps.filter((o) => o.kind === 'create').length} Provider mới, `
      + `${plan.providerOps.filter((o) => o.kind === 'update').length} Provider sửa, `
      + `${plan.roomOps.filter((o) => o.kind === 'create').length} phòng mới, ${plan.roomOps.filter((o) => o.kind === 'update').length} phòng sửa).`;
    if (apply && writes > 0) {
      await client.query('COMMIT');
      log(`\nĐÃ LƯU: ${summary} Booking, User, RoomBlock và dữ liệu không phải demo không đổi.`);
    } else {
      await client.query('ROLLBACK');
      log(writes === 0
        ? '\nKhông có gì cần thay đổi: dữ liệu demo đã khớp demo-data.mjs.'
        : `\nDRY-RUN hợp lệ, chưa lưu: ${summary}\nChạy lại với --apply --confirm-host=<host> để áp dụng.`);
    }
    return { ok: true, writes, applied: apply && writes > 0, plan };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}

async function main() {
  const { apply, confirm } = parseArgs(process.argv.slice(2));
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Thiếu DATABASE_URL.');
  const host = databaseHost(url);
  console.log(`Cơ sở dữ liệu: ${host}`);
  if (apply && confirm !== host) {
    throw new Error(`--apply cần --confirm-host=${host} (khớp DATABASE_URL) để tránh ghi nhầm cơ sở dữ liệu.`);
  }
  const result = await runDemoUpdate({ connectionString: url, apply });
  if (!result.ok) process.exitCode = 2;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
