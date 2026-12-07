// Shared RoomLy demo dataset (Hanoi). Used by seed-demo.mjs (fresh databases) and
// update-demo-hanoi.mjs (moving an existing demo dataset in place).
//
// EVERYTHING HERE IS FICTIONAL DEMONSTRATION DATA. Business names are invented, addresses are
// illustrative street addresses, and coordinates are approximate points in each district. None of
// these are verified real venues. Each provider name ends in "(Demo)" so the label is visible in
// every screen that shows a provider (map popup, room cards, room detail page).
import { createHash } from 'node:crypto';

// Stable IDs: never change this namespace, or existing demo rows will no longer be recognised.
export function seedId(key) {
  const h = createHash('sha1').update(`roomly-demo-v1:${key}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export const DEMO_EMAIL_DOMAIN = '@roomly.example';
export const DEMO_NOTICE = 'Dữ liệu minh họa (demo): địa điểm hư cấu, không phải cơ sở thật đã được xác minh.';

// Rough Hanoi inner-city bounding box, used as a sanity check on coordinates.
export const HANOI_BOUNDS = { minLat: 20.95, maxLat: 21.12, minLng: 105.74, maxLng: 105.92 };

// The first four keys are the original demo providers (previously with Ho Chi Minh City addresses);
// they keep their IDs, emails and phones. The last two are new.
export const DEMO_PROVIDERS = [
  {
    key: 'riverfront', district: 'Hoàn Kiếm',
    name: 'Hồ Gươm Meeting Loft (Demo)',
    blurb: 'Phòng họp nhỏ gọn gần Hồ Gươm, tiện gặp đối tác ở khu trung tâm.',
    email: 'riverfront@roomly.example', phone: '0900000101',
    address: '27 Tràng Tiền, Hoàn Kiếm, Hà Nội', latitude: 21.02445, longitude: 105.8554,
  },
  {
    key: 'greenpoint', district: 'Đống Đa',
    name: 'Thái Hà CoLab (Demo)',
    blurb: 'Không gian làm việc chung với phòng họp cho nhóm dự án và workshop.',
    email: 'greenpoint@roomly.example', phone: '0900000102',
    address: '112 Thái Hà, Đống Đa, Hà Nội', latitude: 21.0125, longitude: 105.8203,
  },
  {
    key: 'midtown', district: 'Cầu Giấy',
    name: 'Dịch Vọng Startup Hub (Demo)',
    blurb: 'Phòng họp cho startup và đội công nghệ, mở cửa đến tối.',
    email: 'midtown@roomly.example', phone: '0900000103',
    address: '18 Trần Thái Tông, Cầu Giấy, Hà Nội', latitude: 21.0333, longitude: 105.7896,
  },
  {
    key: 'lakeside', district: 'Tây Hồ',
    name: 'West Lake Studio Rooms (Demo)',
    blurb: 'Phòng họp yên tĩnh, nhiều ánh sáng tự nhiên, gần Hồ Tây.',
    email: 'lakeside@roomly.example', phone: '0900000104',
    address: '41 Xuân Diệu, Tây Hồ, Hà Nội', latitude: 21.0642, longitude: 105.828,
  },
  {
    key: 'haibatrung', district: 'Hai Bà Trưng',
    name: 'Lò Đúc Workspace (Demo)',
    blurb: 'Không gian làm việc linh hoạt trong phố cũ, có phòng họp và phone booth.',
    email: 'haibatrung@roomly.example', phone: '0900000105',
    address: '86 Lò Đúc, Hai Bà Trưng, Hà Nội', latitude: 21.0147, longitude: 105.8579,
  },
  {
    key: 'thanhxuan', district: 'Thanh Xuân',
    name: 'Nguyễn Trãi Business Corner (Demo)',
    blurb: 'Hội trường và phòng đào tạo cho sự kiện, lớp học và họp lớn.',
    email: 'thanhxuan@roomly.example', phone: '0900000106',
    address: '235 Nguyễn Trãi, Thanh Xuân, Hà Nội', latitude: 20.9985, longitude: 105.812,
  },
].map((provider) => ({
  ...provider,
  id: seedId(`provider:${provider.key}`),
  description: `${DEMO_NOTICE} ${provider.blurb}`,
  isActive: true,
}));

const photo = (id) => `https://images.unsplash.com/photo-${id}?w=1200&q=85&fit=crop`;

// Four rooms per provider. The first twenty keys are the original demo rooms (same IDs, so their
// bookings and RoomBlocks stay attached). Four of them move to the two new providers; the last
// four keys are new rooms. Amenities are listed in the description because Room has no amenities
// column (no schema change needed).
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
  // Hai Bà Trưng (two original rooms moved here, two new rooms)
  { key: 'riverside', provider: 'haibatrung', name: 'Phòng Phố Huế', capacity: 6, openTime: '08:00', closeTime: '21:00',
    amenities: ['TV 55 inch', 'bảng trắng', 'Wi-Fi'], photo: photo('1524758631624-e2822e304c36') },
  { key: 'nest', provider: 'haibatrung', name: 'Nest Pod', capacity: 2, openTime: '07:00', closeTime: '22:00',
    amenities: ['vách cách âm', 'màn hình phụ', 'ổ cắm USB-C'], photo: photo('1581094794329-c8112a89af12') },
  { key: 'loduc-boardroom', provider: 'haibatrung', name: 'Lò Đúc Boardroom', capacity: 12, openTime: '08:00', closeTime: '20:00',
    amenities: ['bàn họp dài', 'TV 75 inch', 'hệ thống họp video', 'phục vụ nước'], photo: null },
  { key: 'loduc-hoasua', provider: 'haibatrung', name: 'Phòng Hoa Sữa', capacity: 3, openTime: '08:00', closeTime: '19:00',
    amenities: ['bàn tròn nhỏ', 'màn hình 32 inch', 'cửa sổ lớn'], photo: null },
  // Thanh Xuân (two original rooms moved here, two new rooms)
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
    description: `${room.name} tại ${provider.name}, phù hợp cho tối đa ${room.capacity} người. `
      + `Tiện ích: ${room.amenities.join(', ')}. ${DEMO_NOTICE}`,
    isActive: true,
  };
});

// Keys of rooms that existed in the original demo dataset (kept by ID; never deleted).
export const ORIGINAL_ROOM_KEYS = [
  'atlas', 'studio-02', 'horizon', 'focus', 'riverside', 'orchid', 'collab', 'bamboo', 'summit', 'lotus',
  'central', 'spark', 'executive', 'connect', 'workshop', 'lake-view', 'nest', 'ocean', 'sunrise', 'retreat',
];
