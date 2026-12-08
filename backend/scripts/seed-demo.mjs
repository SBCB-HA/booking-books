import pg from 'pg';
import { DEMO_PROVIDERS, DEMO_ROOMS, seedId } from './demo-data.mjs';

const { Client } = pg;
const TIME_ZONE = 'Asia/Ho_Chi_Minh';

function localDate(daysFromToday) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date()).map(({ type, value }) => [type, value]),
  );
  const day = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day + daysFromToday));
  return day.toISOString().slice(0, 10);
}

function at(daysFromToday, time) {
  return `${localDate(daysFromToday)}T${time}:00+07:00`;
}

// Providers (six real Hanoi venues, verified name/address/coordinates) and their simulated rooms live
// in demo-data.mjs, shared with update-demo-hanoi.mjs. The bookings below are simulated too. This seed only inserts missing rows; to move an existing (older) demo
// dataset in place, run scripts/update-demo-hanoi.mjs instead.

const bookings = [
  // key, room, days from today, start, end, guests, status, total (VNĐ)
  ['atlas-pending', 'atlas', 2, '10:00', '11:00', 4, 'PENDING', 100000],
  ['studio-confirmed', 'studio-02', 3, '09:00', '12:00', 2, 'CONFIRMED', 250000],
  ['orchid-pending', 'orchid', 4, '13:00', '18:00', 8, 'PENDING', 400000],
  ['central-confirmed', 'central', 5, '14:00', '16:00', 6, 'CONFIRMED', 100000],
  ['lotus-cancelled', 'lotus', 6, '09:00', '13:00', 3, 'CANCELLED', 250000],
  ['lake-rejected', 'lake-view', 7, '15:00', '16:00', 2, 'REJECTED', 100000],
];

async function insert(client, table, columns, values) {
  const fields = columns.map((column) => `"${column}"`).join(', ');
  const placeholders = values.map((_, index) => `$${index + 1}`).join(', ');
  const result = await client.query(
    `INSERT INTO "${table}" (${fields}) VALUES (${placeholders}) ON CONFLICT ("id") DO NOTHING`,
    values,
  );
  return result.rowCount;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const check = process.argv.includes('--check');
  if (apply === check) {
    console.log('Chọn một chế độ: node --env-file=.env scripts/seed-demo.mjs --check hoặc --apply');
    return;
  }
  if (process.env.NODE_ENV === 'production') throw new Error('Không seed trên production.');
  if (!process.env.DATABASE_URL) throw new Error('Thiếu DATABASE_URL.');
  const photos = DEMO_ROOMS.map((room) => room.photo).filter(Boolean);
  if (new Set(photos).size !== photos.length) throw new Error('Ảnh phòng bị trùng.');
  const customerArgs = process.argv.filter((arg) => arg.startsWith('--customer-email='));
  if (customerArgs.length > 1) throw new Error('Chỉ chọn một tài khoản CUSTOMER cho booking mẫu.');
  const customerEmail = customerArgs[0]?.slice('--customer-email='.length).trim().toLowerCase();
  if (customerArgs.length && !customerEmail) throw new Error('Thiếu email CUSTOMER sau --customer-email=.');

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN');
    let customer = null;
    if (customerEmail) {
      const account = await client.query(
        'SELECT id, name FROM "User" WHERE lower(email) = $1 AND role = $2 AND "isActive" = true',
        [customerEmail, 'CUSTOMER'],
      );
      if (account.rowCount !== 1) {
        throw new Error(`Không tìm thấy CUSTOMER đang hoạt động: ${customerEmail}.`);
      }
      customer = account.rows[0];
      const existing = await client.query(
        'SELECT DISTINCT "userId" FROM "Booking" WHERE id = ANY($1::text[])',
        [bookings.map(([key]) => seedId(`booking:${key}`))],
      );
      if (existing.rows.some((row) => row.userId !== customer.id)) {
        throw new Error('Booking mẫu đã thuộc CUSTOMER khác; không thể gán lại bằng seed.');
      }
    }
    let providerCount = 0, roomCount = 0, bookingCount = 0, blockCount = 0;

    for (const p of DEMO_PROVIDERS) {
      providerCount += await insert(client, 'Providers',
        ['id', 'name', 'description', 'email', 'phone', 'address', 'latitude', 'longitude', 'isActive'],
        [p.id, p.name, p.description, p.email, p.phone, p.address, p.latitude, p.longitude, true]);
    }

    for (const room of DEMO_ROOMS) {
      roomCount += await insert(client, 'Room',
        ['id', 'providerId', 'name', 'description', 'capacity', 'pricePerHour', 'openTime', 'closeTime', 'imageUrl', 'isActive'],
        [room.id, room.providerId, room.name, room.description, room.capacity, 0,
          room.openTime, room.closeTime, room.photo, room.isActive]);
    }

    if (customer) {
      for (const [key, roomKey, day, start, end, guests, status, total] of bookings) {
        bookingCount += await insert(client, 'Booking',
          ['id', 'userId', 'roomId', 'startAt', 'endAt', 'guests', 'contactName', 'contactPhone',
            'note', 'status', 'totalAmount', 'cancellationFee', 'cancelledAt', 'statusReason'],
          [seedId(`booking:${key}`), customer.id, seedId(`room:${roomKey}`), at(day, start), at(day, end),
            guests, customer.name, '0901234567', 'Lịch mẫu để kiểm tra giao diện', status, total, 0,
            status === 'CANCELLED' ? new Date() : null,
            status === 'REJECTED' ? 'Không còn phù hợp với lịch họp' : null]);
      }
    }

    for (const [key, roomKey, day, start, end, reason] of [
      ['maintenance', 'horizon', 8, '15:00', '16:00', 'Bảo trì máy chiếu'],
      ['inactive', 'retreat', 9, '12:00', '14:00', 'Kiểm tra thiết bị'],
    ]) {
      blockCount += await insert(client, 'RoomBlock',
        ['id', 'roomId', 'startAt', 'endAt', 'reason'],
        [seedId(`block:${key}`), seedId(`room:${roomKey}`), at(day, start), at(day, end), reason]);
    }

    await client.query(apply ? 'COMMIT' : 'ROLLBACK');
    console.log(`${apply ? 'Đã thêm' : 'Kiểm tra hợp lệ, chưa lưu'} ${providerCount} Provider, ${roomCount} phòng, ${bookingCount} booking, ${blockCount} RoomBlock.`);
    console.log(`Bộ mẫu dùng chung (6 địa điểm thật ở Hà Nội; phòng, giá, lịch và booking là mô phỏng): ${DEMO_PROVIDERS.length} Provider, ${DEMO_ROOMS.length} phòng, 2 RoomBlock.${customer ? ' Thêm 6 booking cho CUSTOMER được chọn.' : ''}`);
    console.log('Nếu cơ sở dữ liệu đã có bộ mẫu cũ (TP.HCM hoặc Provider hư cấu "(Demo)"), chạy scripts/update-demo-hanoi.mjs (mặc định dry-run) để cập nhật tại chỗ.');
    console.log('Không tạo, xóa hay đổi role User. Dữ liệu phòng dùng chung cho mọi tài khoản.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
