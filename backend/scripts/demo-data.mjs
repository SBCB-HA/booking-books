// Shared RoomLy demo dataset (Hanoi). Used by seed-demo.mjs (fresh databases) and
// update-demo-hanoi.mjs (moving an existing demo dataset in place).
//
// The six providers are REAL, publicly listed coworking spaces and coffee shops in Hanoi, so the map
// markers and Google Maps directions point at places that actually exist. Name, address and
// coordinates were checked on 2026-12-08 against each operator's own public location page (see
// `source`) and against the Google Maps place that the directions link opens (`googleMapsName`).
//
// EVERYTHING ELSE IS SIMULATED: rooms, amenities, opening hours, prices, availability and bookings
// are invented for the demo. None of these businesses partner with RoomLy or know about it. The
// notice below is put at the start of every provider and room description, and the app shows it next
// to every map popup, room page, price and booking. Emails (@roomly.example) and phone numbers are
// placeholders, so nobody can contact the real business through RoomLy.
import { createHash } from 'node:crypto';

// Stable IDs: never change this namespace, or existing demo rows will no longer be recognised.
export function seedId(key) {
  const h = createHash('sha1').update(`roomly-demo-v1:${key}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export const DEMO_EMAIL_DOMAIN = '@roomly.example';
export const DEMO_NOTICE = 'Dữ liệu mô phỏng (demo): tên, địa chỉ và vị trí là của một địa điểm có thật, chỉ dùng để minh họa bản đồ. '
  + 'Phòng, giá, lịch trống và đặt chỗ đều là mô phỏng; địa điểm này không hợp tác với RoomLy.';
export const VERIFIED_ON = '2026-12-08';

// Rough Hanoi inner-city bounding box, used as a sanity check on coordinates.
export const HANOI_BOUNDS = { minLat: 20.95, maxLat: 21.12, minLng: 105.74, maxLng: 105.92 };

// Same rule as frontend/src/data/map-directions.ts: name + address when both are known (Google
// Maps then opens the named place), otherwise the coordinates. Used to print reviewable links.
export function directionsUrl({ name, address, latitude, longitude }) {
  const destination = name && address ? `${name}, ${address}` : `${latitude},${longitude}`;
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination })}`;
}

const IWG = 'IWG (Regus/Spaces/HQ) — trang địa điểm chính thức, dữ liệu schema.org GeoCoordinates';
const STARBUCKS = 'Starbucks Việt Nam — trang Tìm cửa hàng chính thức';

// Keys and contact placeholders are unchanged, so provider IDs, rooms and bookings stay attached.
// `district` is the pre-2025 district name used to spread the demo across the city (Hanoi merged
// districts into larger wards on 2025-07-01; Google Maps may show the new ward name instead).
export const DEMO_PROVIDERS = [
  {
    key: 'riverfront', district: 'Hoàn Kiếm',
    name: 'Spaces Belvedere', googleMapsName: 'Spaces Belvedere',
    blurb: 'Không gian làm việc chung của Spaces tại tòa Belvedere, phố Trần Hưng Đạo.',
    email: 'riverfront@roomly.example', phone: '0900000101',
    address: '28A Trần Hưng Đạo, Hoàn Kiếm, Hà Nội', latitude: 21.020219, longitude: 105.85549,
    source: { label: IWG, url: 'https://www.regus.com/en/vn/5041' },
  },
  {
    key: 'greenpoint', district: 'Đống Đa',
    name: 'Starbucks – Viet Tower', googleMapsName: 'Starbucks – Viet Tower',
    blurb: 'Quán cà phê Starbucks ở tầng trệt tòa Viet Tower, đầu phố Thái Hà.',
    email: 'greenpoint@roomly.example', phone: '0900000102',
    address: 'Viet Tower, 1-2 Thái Hà, Đống Đa, Hà Nội', latitude: 21.00914, longitude: 105.823802,
    source: { label: STARBUCKS, url: 'https://www.starbucks.vn/store-locator' },
  },
  {
    key: 'midtown', district: 'Cầu Giấy',
    name: 'Regus Cau Giay', googleMapsName: 'Regus Cau Giay',
    blurb: 'Văn phòng và không gian làm việc chung của Regus tại tòa UDIC N04, phố Hoàng Đạo Thúy.',
    email: 'midtown@roomly.example', phone: '0900000103',
    address: 'Tòa UDIC N04, Hoàng Đạo Thúy, Cầu Giấy, Hà Nội', latitude: 21.008744, longitude: 105.8007,
    source: { label: IWG, url: 'https://www.regus.com/en/vn/8679' },
  },
  {
    key: 'lakeside', district: 'Tây Hồ',
    name: 'HQ Au Co Street', googleMapsName: 'HQ Au Co Street',
    blurb: 'Văn phòng và không gian làm việc chung của HQ trên đường Âu Cơ, gần Hồ Tây.',
    email: 'lakeside@roomly.example', phone: '0900000104',
    address: '103 Âu Cơ, Tây Hồ, Hà Nội', latitude: 21.062892, longitude: 105.831906,
    source: { label: IWG, url: 'https://www.regus.com/en/vn/8290' },
  },
  {
    key: 'haibatrung', district: 'Hai Bà Trưng',
    name: 'Starbucks Bà Triệu', googleMapsName: 'Starbucks Bà Triệu',
    blurb: 'Quán cà phê Starbucks trên phố Bà Triệu.',
    email: 'haibatrung@roomly.example', phone: '0900000105',
    address: '314 Bà Triệu, Hai Bà Trưng, Hà Nội', latitude: 21.010844, longitude: 105.848957,
    source: { label: STARBUCKS, url: 'https://www.starbucks.vn/store-locator' },
  },
  {
    key: 'thanhxuan', district: 'Thanh Xuân',
    name: 'Starbucks Royal City', googleMapsName: 'Starbucks Royal City',
    blurb: 'Quán cà phê Starbucks tại tòa R3 khu Royal City, phố Nguyễn Trãi.',
    email: 'thanhxuan@roomly.example', phone: '0900000106',
    address: 'Tòa R3 Royal City, 72 Nguyễn Trãi, Thanh Xuân, Hà Nội', latitude: 21.003042, longitude: 105.814942,
    source: { label: STARBUCKS, url: 'https://www.starbucks.vn/store-locator' },
  },
].map((provider) => ({
  ...provider,
  id: seedId(`provider:${provider.key}`),
  description: `${DEMO_NOTICE} ${provider.blurb}`,
  isActive: true,
}));

const photo = (id) => `https://images.unsplash.com/photo-${id}?w=1200&q=85&fit=crop`;

// Four simulated rooms per provider. The first twenty keys are the original demo rooms (same IDs,
// so their bookings and RoomBlocks stay attached). Four of them belong to the two providers added
// later; the last four keys are newer rooms. Names, capacities, hours and amenities are invented.
// Amenities are listed in the description because Room has no amenities column (no schema change).
export const DEMO_ROOMS = [
  // Hoàn Kiếm
  { key: 'atlas', provider: 'riverfront', name: 'Phòng Atlas', capacity: 8, openTime: '08:00', closeTime: '21:00',
    amenities: ['TV 65 inch', 'bảng trắng', 'Wi-Fi 300 Mbps', 'trà và cà phê'], photo: photo('1497366811353-6870744d04b2') },
  { key: 'studio-02', provider: 'riverfront', name: 'Studio 02', capacity: 4, openTime: '08:00', closeTime: '20:00',
    amenities: ['màn hình 43 inch', 'camera họp trực tuyến', 'Wi-Fi'], photo: photo('1497366754035-f200968a6e72') },
  { key: 'horizon', provider: 'riverfront', name: 'Horizon Room', capacity: 12, openTime: '07:30', closeTime: '21:30',
    amenities: ['máy chiếu', 'micro không dây', 'bảng trắng', 'cửa sổ nhìn ra phố'], photo: photo('1497366858526-0766cadbe8fa') },
  { key: 'focus', provider: 'riverfront', name: 'Focus Pod', capacity: 2, openTime: '07:00', closeTime: '22:00',
    amenities: ['vách cách âm', 'ổ cắm tại bàn', 'đèn đọc'], photo: photo('1497366412874-3415097a27e7') },
  // Đống Đa
  { key: 'orchid', provider: 'greenpoint', name: 'Orchid Hall', capacity: 14, openTime: '08:00', closeTime: '21:00',
    amenities: ['máy chiếu', 'loa hội nghị', 'bảng trắng', 'bàn chữ U'], photo: photo('1497366216548-37526070297c') },
  { key: 'collab', provider: 'greenpoint', name: 'Collab Lab', capacity: 6, openTime: '08:00', closeTime: '20:00',
    amenities: ['tường kính viết bảng', 'TV 55 inch', 'giấy note và bút dạ'], photo: photo('1497366672149-e5e4b4d34eb3') },
  { key: 'bamboo', provider: 'greenpoint', name: 'Bamboo Room', capacity: 4, openTime: '08:30', closeTime: '18:30',
    amenities: ['bàn tròn', 'màn hình 43 inch', 'cây xanh'], photo: photo('1527192491265-7e15c55b1ed2') },
  { key: 'lotus', provider: 'greenpoint', name: 'Lotus Room', capacity: 8, openTime: '08:00', closeTime: '21:00',
    amenities: ['TV 65 inch', 'camera hội nghị', 'bảng trắng'], photo: photo('1562664348-2188b99b5157') },
  // Cầu Giấy
  { key: 'central', provider: 'midtown', name: 'Central Room', capacity: 10, openTime: '08:00', closeTime: '22:00',
    amenities: ['TV 75 inch', 'hệ thống họp video', 'bảng trắng', 'Wi-Fi 500 Mbps'], photo: photo('1556761175-b413da4baf72') },
  { key: 'spark', provider: 'midtown', name: 'Spark Studio', capacity: 6, openTime: '09:00', closeTime: '21:00',
    amenities: ['bảng kính', 'ghế công thái học', 'máy pha cà phê'], photo: photo('1556761175-5973dc0f32e7') },
  { key: 'executive', provider: 'midtown', name: 'Executive Suite', capacity: 8, openTime: '08:00', closeTime: '20:00',
    amenities: ['bàn họp gỗ', 'ghế da', 'TV 65 inch', 'phục vụ nước'], photo: photo('1519389950473-47ba0277781c') },
  { key: 'connect', provider: 'midtown', name: 'Connect Room', capacity: 4, openTime: '07:30', closeTime: '22:00',
    amenities: ['camera 4K', 'loa micro đa hướng', 'màn hình 50 inch'], photo: photo('1522071820081-009f0129c71c') },
  // Tây Hồ
  { key: 'lake-view', provider: 'lakeside', name: 'Lake View', capacity: 10, openTime: '08:00', closeTime: '20:00',
    amenities: ['cửa kính nhìn ra hồ', 'TV 65 inch', 'bảng trắng'], photo: photo('1506784983877-45594efa4cbe') },
  { key: 'ocean', provider: 'lakeside', name: 'Ocean Room', capacity: 16, openTime: '08:00', closeTime: '21:00',
    amenities: ['máy chiếu', 'âm thanh hội thảo', 'bàn chữ U'], photo: photo('1586023492125-27b2c045efd7') },
  { key: 'sunrise', provider: 'lakeside', name: 'Sunrise Studio', capacity: 6, openTime: '07:00', closeTime: '19:00',
    amenities: ['ban công', 'sofa', 'TV 50 inch'], photo: photo('1556761175-4b46a572b786') },
  { key: 'retreat', provider: 'lakeside', name: 'Retreat Room', capacity: 8, openTime: '09:00', closeTime: '18:00',
    amenities: ['ghế bệt và đệm ngồi', 'bảng flipchart', 'trà thảo mộc'], photo: photo('1531482615713-2afd69097998') },
  // Hai Bà Trưng (two original rooms moved here, two newer rooms; keys kept for stable IDs)
  { key: 'riverside', provider: 'haibatrung', name: 'Phòng Phố Huế', capacity: 6, openTime: '08:00', closeTime: '21:00',
    amenities: ['TV 55 inch', 'bảng trắng', 'Wi-Fi'], photo: photo('1524758631624-e2822e304c36') },
  { key: 'nest', provider: 'haibatrung', name: 'Nest Pod', capacity: 2, openTime: '07:00', closeTime: '22:00',
    amenities: ['vách cách âm', 'màn hình phụ', 'ổ cắm USB-C'], photo: photo('1581094794329-c8112a89af12') },
  { key: 'loduc-boardroom', provider: 'haibatrung', name: 'Boardroom 12', capacity: 12, openTime: '08:00', closeTime: '20:00',
    amenities: ['bàn họp dài', 'TV 75 inch', 'hệ thống họp video', 'phục vụ nước'], photo: null },
  { key: 'loduc-hoasua', provider: 'haibatrung', name: 'Phòng Hoa Sữa', capacity: 3, openTime: '08:00', closeTime: '19:00',
    amenities: ['bàn tròn nhỏ', 'màn hình 32 inch', 'cửa sổ lớn'], photo: null },
  // Thanh Xuân (two original rooms moved here, two newer rooms; keys kept for stable IDs)
  { key: 'summit', provider: 'thanhxuan', name: 'Summit Hall', capacity: 20, openTime: '08:00', closeTime: '21:00',
    amenities: ['máy chiếu laser', 'micro không dây', 'sân khấu nhỏ'], photo: photo('1517457373958-b7bdd4587205') },
  { key: 'workshop', provider: 'thanhxuan', name: 'Workshop Hall', capacity: 24, openTime: '08:00', closeTime: '22:00',
    amenities: ['bàn xếp linh hoạt', 'hai màn hình chiếu', 'âm thanh hội thảo'], photo: photo('1541746972996-4e0b0f43e02a') },
  { key: 'nguyentrai-training', provider: 'thanhxuan', name: 'Training Room', capacity: 16, openTime: '07:30', closeTime: '21:30',
    amenities: ['bàn học theo dãy', 'máy chiếu', 'bảng trắng', 'micro'], photo: null },
  { key: 'nguyentrai-huddle', provider: 'thanhxuan', name: 'Huddle Room', capacity: 4, openTime: '08:00', closeTime: '20:00',
    amenities: ['TV 50 inch', 'camera họp trực tuyến', 'bảng trắng'], photo: null },
].map((room) => {
  const provider = DEMO_PROVIDERS.find((item) => item.key === room.provider);
  if (!provider) throw new Error(`Unknown demo provider ${room.provider}`);
  return {
    ...room,
    id: seedId(`room:${room.key}`),
    providerId: provider.id,
    description: `${DEMO_NOTICE} Phòng mô phỏng "${room.name}" gắn với ${provider.name}, tối đa ${room.capacity} người. `
      + `Tiện ích: ${room.amenities.join(', ')} (mô phỏng).`,
    isActive: true,
  };
});

// Keys of rooms that existed in the original demo dataset (kept by ID; never deleted).
export const ORIGINAL_ROOM_KEYS = [
  'atlas', 'studio-02', 'horizon', 'focus', 'riverside', 'orchid', 'collab', 'bamboo', 'summit', 'lotus',
  'central', 'spark', 'executive', 'connect', 'workshop', 'lake-view', 'nest', 'ocean', 'sunrise', 'retreat',
];
