// Pure planning/validation for update-demo-hanoi.mjs. No database driver imports, so it can be
// unit-tested (and type-checked) on its own.
import {
  DEMO_AREA_MAX_KM, DEMO_EMAIL_DOMAIN, DEMO_PROVIDERS, DEMO_ROOMS, HANOI_BOUNDS, ORIGINAL_ROOM_KEYS,
  distanceFromReferenceKm,
} from './demo-data.mjs';

const PROVIDER_FIELDS = ['name', 'description', 'address', 'latitude', 'longitude', 'isActive'];
const ROOM_FIELDS = ['providerId', 'name', 'description', 'capacity', 'openTime', 'closeTime', 'isActive'];

function normalize(field, value) {
  if (value == null) return null;
  if (field === 'openTime' || field === 'closeTime') return String(value).slice(0, 5);
  if (field === 'latitude' || field === 'longitude') return Number(Number(value).toFixed(6));
  return value;
}

function diff(fields, current, target) {
  const changes = {};
  for (const field of fields) {
    const before = normalize(field, current?.[field]);
    const after = normalize(field, target[field]);
    if (before !== after) changes[field] = { before, after };
  }
  return changes;
}

/** Pure planning step (unit-tested). Returns operations and blocking problems. */
export function planDemoUpdate({ existingProviders, existingRooms, contactConflicts = [], bookingConflicts = [] }) {
  const problems = [];
  const providersById = new Map(existingProviders.map((row) => [row.id, row]));
  const roomsById = new Map(existingRooms.map((row) => [row.id, row]));
  const demoProviderIds = new Set(DEMO_PROVIDERS.map((p) => p.id));

  for (const row of existingProviders) {
    if (!String(row.email).toLowerCase().endsWith(DEMO_EMAIL_DOMAIN)) {
      problems.push(`Provider ${row.id} ("${row.name}") có ID demo nhưng email ${row.email} không thuộc ${DEMO_EMAIL_DOMAIN}; có thể đã thành dữ liệu thật. Dừng.`);
    }
  }
  for (const row of existingRooms) {
    if (!demoProviderIds.has(row.providerId)) {
      problems.push(`Room ${row.id} ("${row.name}") có ID demo nhưng thuộc Provider ${row.providerId} không phải demo. Dừng.`);
    }
  }
  for (const conflict of contactConflicts) {
    problems.push(`Provider khác (${conflict.id}, "${conflict.name}") đã dùng email/điện thoại ${conflict.value}. Dừng.`);
  }
  for (const conflict of bookingConflicts) {
    problems.push(`Booking ${conflict.id} (${conflict.status}, ${conflict.guests} khách, ${conflict.localStart}–${conflict.localEnd}) không còn hợp lệ với phòng ${conflict.roomName} sau khi đổi sức chứa/giờ mở cửa. Dừng.`);
  }
  const providerOps = DEMO_PROVIDERS.map((target) => {
    const current = providersById.get(target.id);
    if (!current) return { kind: 'create', table: 'Providers', target };
    const changes = diff(PROVIDER_FIELDS, current, target);
    return { kind: Object.keys(changes).length ? 'update' : 'unchanged', table: 'Providers', target, current, changes };
  });
  const roomOps = DEMO_ROOMS.map((target) => {
    const current = roomsById.get(target.id);
    if (!current) return { kind: 'create', table: 'Room', target };
    const changes = diff(ROOM_FIELDS, current, target);
    return { kind: Object.keys(changes).length ? 'update' : 'unchanged', table: 'Room', target, current, changes };
  });
  return { providerOps, roomOps, problems };
}

// Old long notices must not come back into descriptions; the app shows the short notice instead.
const NOTICE_TEXT = /dữ liệu (mô phỏng|minh họa|demo)|\(demo\)|không hợp tác với RoomLy/i;

export function validateDataset() {
  const errors = [];
  const descriptions = new Set();
  const ids = new Set();
  for (const p of DEMO_PROVIDERS) {
    if (ids.has(p.id)) errors.push(`Trùng ID ${p.id}`);
    ids.add(p.id);
    // The Google Maps place name is recorded so reviewers can check that the directions link
    // (name + address) opens that exact place; the display name may be a cleaner form of it.
    if (!p.name?.trim() || !p.googleMapsName?.trim()) errors.push(`${p.key}: thiếu tên hiển thị hoặc tên địa điểm trên Google Maps`);
    if (/\(demo\)/i.test(p.name)) errors.push(`${p.key}: không gắn (Demo) vào tên thật; nhãn mô phỏng nằm trong mô tả và giao diện`);
    if (!p.description?.trim() || NOTICE_TEXT.test(p.description)) errors.push(`${p.key}: mô tả Provider phải ngắn gọn, không chứa thông báo demo (thông báo nằm trên giao diện)`);
    if (!/^https:\/\//.test(p.source?.url ?? '') || !p.source?.label) errors.push(`${p.key}: thiếu nguồn xác minh`);
    if (!p.address.endsWith('Hà Nội') || !p.address.includes(p.street)) errors.push(`${p.key}: địa chỉ phải nằm trên ${p.street}, Hà Nội`);
    if (!(distanceFromReferenceKm(p) <= DEMO_AREA_MAX_KM)) {
      errors.push(`${p.key}: cách Nguyễn Chí Thanh ${distanceFromReferenceKm(p).toFixed(2)} km, vượt ${DEMO_AREA_MAX_KM} km`);
    }
    if (Number(p.latitude.toFixed(6)) !== p.latitude || Number(p.longitude.toFixed(6)) !== p.longitude) {
      errors.push(`${p.key}: tọa độ tối đa 6 chữ số thập phân (để chạy lại không tạo thay đổi)`);
    }
    if (!p.email.endsWith(DEMO_EMAIL_DOMAIN)) errors.push(`${p.key}: email phải thuộc ${DEMO_EMAIL_DOMAIN}`);
    if (!(p.latitude >= HANOI_BOUNDS.minLat && p.latitude <= HANOI_BOUNDS.maxLat
      && p.longitude >= HANOI_BOUNDS.minLng && p.longitude <= HANOI_BOUNDS.maxLng)) {
      errors.push(`${p.key}: tọa độ ngoài Hà Nội`);
    }
    if (DEMO_ROOMS.filter((r) => r.providerId === p.id).length !== 4) errors.push(`${p.key}: cần đúng 4 phòng`);
  }
  for (const r of DEMO_ROOMS) {
    if (ids.has(r.id)) errors.push(`Trùng ID ${r.id}`);
    ids.add(r.id);
    const [oh, om] = r.openTime.split(':').map(Number);
    const [ch, cm] = r.closeTime.split(':').map(Number);
    if (om % 15 || cm % 15 || r.openTime >= r.closeTime || r.closeTime > '23:45') errors.push(`${r.key}: giờ mở cửa không hợp lệ`);
    if (!(oh >= 0 && ch <= 23)) errors.push(`${r.key}: giờ mở cửa không hợp lệ`);
    if (!(Number.isInteger(r.capacity) && r.capacity >= 1)) errors.push(`${r.key}: sức chứa không hợp lệ`);
    const text = r.description ?? '';
    if (!text.trim() || NOTICE_TEXT.test(text)) errors.push(`${r.key}: mô tả phòng không được trống hay chứa thông báo demo`);
    if (!text.includes(`tối đa ${r.capacity} người`)) errors.push(`${r.key}: mô tả phải nêu sức chứa "tối đa ${r.capacity} người"`);
    for (const amenity of r.amenities) {
      if (!text.toLowerCase().includes(amenity.toLowerCase())) errors.push(`${r.key}: mô tả thiếu tiện ích "${amenity}"`);
    }
    const venue = DEMO_PROVIDERS.find((p) => p.id === r.providerId);
    if (venue && text.includes(venue.name)) errors.push(`${r.key}: mô tả phòng không được nêu tên địa điểm thật`);
    if (descriptions.has(text)) errors.push(`${r.key}: mô tả trùng với phòng khác`);
    descriptions.add(text);
  }
  for (const key of ORIGINAL_ROOM_KEYS) {
    if (!DEMO_ROOMS.some((r) => r.key === key)) errors.push(`Phòng gốc ${key} bị thiếu (không được xóa phòng cũ)`);
  }
  return errors;
}
