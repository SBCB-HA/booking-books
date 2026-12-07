import { createHash } from 'node:crypto';
import pg from 'pg';

const { Client } = pg;
const TIME_ZONE = 'Asia/Ho_Chi_Minh';

function seedId(key) {
  const h = createHash('sha1').update(`roomly-demo-v1:${key}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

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

const providers = [
  ['riverfront', 'Riverfront Office', 'Không gian họp hiện đại tại trung tâm thành phố.', 'riverfront@roomly.example', '0900000101', 'Quận Hoàn Kiếm, Hà Nội', 21.0285, 105.8542],
  ['greenpoint', 'Greenpoint Tower', 'Không gian xanh dành cho đội nhóm và đối tác.', 'greenpoint@roomly.example', '0900000102', 'Quận Đống Đa, Hà Nội', 21.0130, 105.8326],
  ['midtown', 'Midtown Hub', 'Không gian linh hoạt cho gặp gỡ và workshop.', 'midtown@roomly.example', '0900000103', 'Quận Cầu Giấy, Hà Nội', 21.0307, 105.8019],
  ['lakeside', 'Lakeside Workspace', 'Phòng họp yên tĩnh, thoáng đãng.', 'lakeside@roomly.example', '0900000104', 'Quận Tây Hồ, Hà Nội', 21.0648, 105.8195],
];

const previousDemoLocations = {
  riverfront: ['25 Lê Lợi, Quận 1, TP.HCM', 10.7738, 106.6994],
  greenpoint: ['50 Nguyễn Huệ, Quận 1, TP.HCM', 10.7767, 106.7025],
  midtown: ['120 Hai Bà Trưng, Quận 1, TP.HCM', 10.7832, 106.6954],
  lakeside: ['35 Điện Biên Phủ, Bình Thạnh, TP.HCM', 10.7982, 106.7063],
};

// Mỗi phòng dùng một ảnh riêng. Các URL đã được kiểm tra trả về image/jpeg.
const photos = [
  '1497366811353-6870744d04b2', '1497366754035-f200968a6e72',
  '1497366858526-0766cadbe8fa', '1497366412874-3415097a27e7',
  '1524758631624-e2822e304c36', '1497366216548-37526070297c',
  '1497366672149-e5e4b4d34eb3', '1527192491265-7e15c55b1ed2',
  '1517457373958-b7bdd4587205', '1562664348-2188b99b5157',
  '1556761175-b413da4baf72', '1556761175-5973dc0f32e7',
  '1519389950473-47ba0277781c', '1522071820081-009f0129c71c',
  '1541746972996-4e0b0f43e02a', '1506784983877-45594efa4cbe',
  '1581094794329-c8112a89af12', '1586023492125-27b2c045efd7',
  '1556761175-4b46a572b786', '1531482615713-2afd69097998',
];

const rooms = [
  ['atlas', 'Phòng Atlas', 8, 'riverfront'],
  ['studio-02', 'Studio 02', 4, 'riverfront'],
  ['horizon', 'Horizon Room', 12, 'riverfront'],
  ['focus', 'Focus Pod', 2, 'riverfront'],
  ['riverside', 'Riverside Room', 6, 'riverfront'],
  ['orchid', 'Orchid Hall', 12, 'greenpoint'],
  ['collab', 'Collab Lab', 6, 'greenpoint'],
  ['bamboo', 'Bamboo Room', 4, 'greenpoint'],
  ['summit', 'Summit Hall', 20, 'greenpoint'],
  ['lotus', 'Lotus Room', 8, 'greenpoint'],
  ['central', 'Central Room', 10, 'midtown'],
  ['spark', 'Spark Studio', 6, 'midtown'],
  ['executive', 'Executive Suite', 8, 'midtown'],
  ['connect', 'Connect Room', 4, 'midtown'],
  ['workshop', 'Workshop Hall', 24, 'midtown'],
  ['lake-view', 'Lake View', 10, 'lakeside'],
  ['nest', 'Nest Pod', 2, 'lakeside'],
  ['ocean', 'Ocean Room', 16, 'lakeside'],
  ['sunrise', 'Sunrise Studio', 6, 'lakeside'],
  ['retreat', 'Retreat Room', 8, 'lakeside'],
];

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
  if (new Set(photos).size !== rooms.length) throw new Error('Ảnh phòng bị trùng hoặc thiếu.');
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

    for (const [key, name, description, email, phone, address, latitude, longitude] of providers) {
      providerCount += await insert(client, 'Providers',
        ['id', 'name', 'description', 'email', 'phone', 'address', 'latitude', 'longitude', 'isActive'],
        [seedId(`provider:${key}`), name, description, email, phone, address, latitude, longitude, true]);
      // Move only untouched demo locations to Hanoi; preserve manually edited Providers.
      const [oldAddress, oldLatitude, oldLongitude] = previousDemoLocations[key];
      await client.query(`UPDATE "Providers"
        SET "address" = $2, "latitude" = $3, "longitude" = $4
        WHERE id = $1 AND "address" = $5
          AND (("latitude" IS NULL AND "longitude" IS NULL)
            OR ("latitude" = $6 AND "longitude" = $7))`,
        [seedId(`provider:${key}`), address, latitude, longitude,
          oldAddress, oldLatitude, oldLongitude]);
    }

    for (const [index, [key, name, capacity, providerKey]] of rooms.entries()) {
      roomCount += await insert(client, 'Room',
        ['id', 'providerId', 'name', 'description', 'capacity', 'pricePerHour', 'openTime', 'closeTime', 'imageUrl', 'isActive'],
        [seedId(`room:${key}`), seedId(`provider:${providerKey}`), name,
          `${name} là không gian họp tại ${providers.find((p) => p[0] === providerKey)[1]}, phù hợp cho tối đa ${capacity} người.`,
          capacity, 0, '08:00', '22:00',
          `https://images.unsplash.com/photo-${photos[index]}?w=1200&q=85&fit=crop`,
          key !== 'retreat']);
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
    console.log(`Bộ mẫu dùng chung: 4 Provider, 20 phòng (19 đang hoạt động), 2 RoomBlock.${customer ? ' Thêm 6 booking cho CUSTOMER được chọn.' : ''}`);
    console.log('Không tạo, xóa hay đổi role User. Dữ liệu phòng dùng chung cho mọi tài khoản.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
