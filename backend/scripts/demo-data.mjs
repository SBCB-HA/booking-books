// Shared RoomLy demo dataset (Hanoi, around Nguyễn Chí Thanh street). Used by seed-demo.mjs (fresh
// databases) and update-demo-hanoi.mjs (moving an existing demo dataset in place).
//
// The six providers are REAL, publicly listed coworking spaces and coffee shops within about 1.5 km of
// Nguyễn Chí Thanh street, so the map markers and Google Maps directions point at places that actually
// exist and a "near me" search around Nguyễn Chí Thanh finds all of them. Name, address and
// coordinates were checked on 2026-12-08 against the Google Maps place that the directions link opens
// (`googleMapsName`, coordinates from the place pin) and, where the operator publishes one, against
// the operator's own location page (`source`).
//
// EVERYTHING ELSE IS SIMULATED: rooms, amenities, opening hours, prices, availability and bookings
// are invented for the demo. None of these businesses partner with RoomLy or know about it. The app
// shows a short footer disclosure (SITE_DISCLOSURE); room descriptions never name the real venue.
// Emails (@roomly.example) and phone numbers are placeholders, so nobody can contact the real
// business through RoomLy.
import { createHash } from 'node:crypto';

// Stable IDs: never change this namespace, or existing demo rows will no longer be recognised.
export function seedId(key) {
  const h = createHash('sha1').update(`roomly-demo-v1:${key}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export const DEMO_EMAIL_DOMAIN = '@roomly.example';
// Short disclosure shown in the app's global footer instead of being repeated in every description.
// frontend/src/data/site-disclosure.ts must use the same text.
export const SITE_DISCLOSURE = 'Bản demo – đặt phòng chỉ là mô phỏng.';

// Rough Hanoi inner-city bounding box, used as a sanity check on coordinates.
export const HANOI_BOUNDS = { minLat: 20.95, maxLat: 21.12, minLng: 105.74, maxLng: 105.92 };

// Reference point for the demo area: the Nguyễn Chí Thanh – Huỳnh Thúc Kháng junction (Google Maps
// place "Huỳnh Thúc Kháng & Đ. Nguyễn Chí Thanh", checked 2026-12-08). Data-quality rule only: every
// demo venue must be within DEMO_AREA_MAX_KM of it, so the demo stays focused on this area. Room
// search itself has no radius: it returns every available room, sorted by distance.
export const NGUYEN_CHI_THANH_REFERENCE = {
  label: 'Ngã tư Nguyễn Chí Thanh – Huỳnh Thúc Kháng', latitude: 21.019873, longitude: 105.808345,
};
export const DEMO_AREA_MAX_KM = 3;

// Same formula as backend/src/rooms/distance.ts (Earth radius 6371 km), for scripts and tests.
export function haversineKm(lat1, lng1, lat2, lng2) {
  const rad = (degrees) => (degrees * Math.PI) / 180;
  const h = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export function distanceFromReferenceKm({ latitude, longitude }) {
  return haversineKm(NGUYEN_CHI_THANH_REFERENCE.latitude, NGUYEN_CHI_THANH_REFERENCE.longitude, latitude, longitude);
}

// Same rule as frontend/src/data/map-directions.ts: name + address when both are known (Google
// Maps then opens the named place), otherwise the coordinates. Used to print reviewable links.
export function directionsUrl({ name, address, latitude, longitude }) {
  const destination = name && address ? `${name}, ${address}` : `${latitude},${longitude}`;
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination })}`;
}

const MAPS = 'Google Maps — trang địa điểm (tên, địa chỉ, tọa độ ghim)';

// Keys and contact placeholders are unchanged, so provider IDs, rooms and bookings stay attached.
// The keys are historical identifiers only (they no longer describe the location).
// `street` is the street the venue is on; the address must contain it. Addresses use the ward names
// Google Maps shows since Hanoi's 2025 administrative merger.
export const DEMO_PROVIDERS = [
  {
    key: 'riverfront', street: 'Nguyễn Chí Thanh',
    name: 'Highlands Coffee VTV Inside', googleMapsName: 'Highlands Coffee HC VTV Inside - HN',
    blurb: 'Quán cà phê Highlands Coffee ở số 43 Nguyễn Chí Thanh, khu Đài Truyền hình Việt Nam.',
    email: 'riverfront@roomly.example', phone: '0900000101',
    address: '43 Nguyễn Chí Thanh, Giảng Võ, Hà Nội', latitude: 21.026134, longitude: 105.812195,
    source: { label: MAPS, url: 'https://www.google.com/maps/search/?api=1&query=Highlands+Coffee+HC+VTV+Inside+43+Nguy%E1%BB%85n+Ch%C3%AD+Thanh' },
  },
  {
    key: 'greenpoint', street: 'Thái Hà',
    name: 'Dreamplex Thai Ha', googleMapsName: 'Dreamplex Thai Ha',
    blurb: 'Không gian làm việc chung và văn phòng dịch vụ Dreamplex tại số 174 phố Thái Hà, Đống Đa.',
    email: 'greenpoint@roomly.example', phone: '0900000102',
    address: '174 Thái Hà, Đống Đa, Hà Nội', latitude: 21.012966, longitude: 105.82036,
    source: { label: 'Dreamplex — trang địa điểm chính thức (Level 5-6-9-10, 174 Thai Ha)', url: 'https://dreamplex.co/en/locations/hanoi/dong-da-district/thai-ha/' },
  },
  {
    key: 'midtown', street: 'Đường Láng',
    name: 'Highlands Coffee Lancaster Ha Noi', googleMapsName: 'Highlands Coffee Lancaster Ha Noi',
    blurb: 'Quán cà phê Highlands Coffee ở số 1152–1154 Đường Láng, phía tây phố Nguyễn Chí Thanh.',
    email: 'midtown@roomly.example', phone: '0900000103',
    address: '1152–1154 Đường Láng, Láng, Hà Nội', latitude: 21.026247, longitude: 105.799238,
    source: { label: MAPS, url: 'https://www.google.com/maps/search/?api=1&query=Highlands+Coffee+Lancaster+Ha+Noi' },
  },
  {
    key: 'lakeside', street: 'Chùa Láng',
    name: 'Since Tea Chùa Láng', googleMapsName: 'Since Tea Chùa Láng',
    blurb: 'Quán trà và cà phê Since Tea ở số 82 phố Chùa Láng, gần phố Nguyễn Chí Thanh.',
    email: 'lakeside@roomly.example', phone: '0900000104',
    address: '82 Chùa Láng, Láng, Hà Nội', latitude: 21.023625, longitude: 105.805775,
    source: { label: MAPS, url: 'https://www.google.com/maps/search/?api=1&query=Since+Tea+Ch%C3%B9a+L%C3%A1ng' },
  },
  {
    key: 'haibatrung', street: 'Huỳnh Thúc Kháng',
    name: 'Nâu Coffee Roasters', googleMapsName: 'Nâu Coffee Roasters',
    blurb: 'Quán cà phê rang xay Nâu Coffee Roasters ở số 7 Huỳnh Thúc Kháng, khu tập thể Nam Thành Công.',
    email: 'haibatrung@roomly.example', phone: '0900000105',
    address: '7 Huỳnh Thúc Kháng, Láng, Hà Nội', latitude: 21.017184, longitude: 105.81336,
    source: { label: MAPS, url: 'https://www.google.com/maps/search/?api=1&query=N%C3%A2u+Coffee+Roasters+7+Hu%E1%BB%B3nh+Th%C3%BAc+Kh%C3%A1ng' },
  },
  {
    key: 'thanhxuan', street: 'Liễu Giai',
    name: 'Starbucks Lotte Liễu Giai', googleMapsName: 'Starbucks Lotte Liễu Giai',
    blurb: 'Quán cà phê Starbucks ở tầng 1 Lotte Center, số 54 Liễu Giai, đầu phía bắc phố Nguyễn Chí Thanh.',
    email: 'thanhxuan@roomly.example', phone: '0900000106',
    address: 'Tầng 1 Lotte Center, 54 Liễu Giai, Giảng Võ, Hà Nội', latitude: 21.031984, longitude: 105.812335,
    source: { label: 'Starbucks Việt Nam — trang Tìm cửa hàng chính thức (LOTTE LIỄU GIAI)', url: 'https://www.starbucks.vn/store-locator' },
  },
].map((provider) => ({
  ...provider,
  id: seedId(`provider:${provider.key}`),
  description: provider.blurb,
  isActive: true,
}));

// Hand-written room descriptions: purpose, capacity, layout, suitable activities and every amenity
// from the room's amenities list. They describe the simulated room only, never the real venue.
export const ROOM_DESCRIPTIONS = {
  'atlas':
    'Phòng họp cỡ vừa cho tối đa 8 người, bố trí một bàn họp chữ nhật đặt đối diện TV 65 inch. Phù hợp cho họp nhóm dự án, trình bày kế hoạch hoặc gặp gỡ khách hàng. Phòng có bảng trắng để ghi ý tưởng, Wi-Fi 300 Mbps ổn định và trà và cà phê phục vụ trong suốt buổi họp.',
  'studio-02':
    'Phòng nhỏ gọn cho tối đa 4 người, sắp xếp một bàn vuông quay về màn hình 43 inch. Thích hợp cho phỏng vấn, họp nhanh với đối tác từ xa hoặc buổi trao đổi một – một. Camera họp trực tuyến gắn sẵn và Wi-Fi giúp kết nối cuộc gọi video chỉ trong vài giây.',
  'horizon':
    'Phòng họp rộng cho tối đa 12 người, bàn ghế xếp theo hình chữ nhật dài hướng về máy chiếu. Phù hợp cho buổi họp toàn đội, thuyết trình sản phẩm hoặc đào tạo nội bộ. Phòng trang bị micro không dây, bảng trắng cỡ lớn và cửa sổ nhìn ra phố mang lại nhiều ánh sáng tự nhiên.',
  'focus':
    'Không gian riêng tư cho tối đa 2 người, gồm một bàn làm việc đôi trong buồng có vách cách âm. Lý tưởng để tập trung làm việc sâu, gọi điện quan trọng hoặc trao đổi riêng. Mỗi chỗ ngồi có ổ cắm tại bàn và đèn đọc dịu mắt cho những phiên làm việc dài.',
  'orchid':
    'Phòng hội thảo cho tối đa 14 người với bàn chữ U giúp mọi người dễ quan sát và thảo luận. Phù hợp cho workshop, buổi họp có điều phối viên hoặc đào tạo theo nhóm. Phòng có máy chiếu, loa hội nghị rõ tiếng và bảng trắng để tổng hợp ý kiến.',
  'collab':
    'Phòng làm việc nhóm cho tối đa 6 người, bố trí bàn đứng – ngồi linh hoạt quanh một bức tường kính viết bảng. Thích hợp cho brainstorm, lập kế hoạch sprint hoặc vẽ sơ đồ quy trình. TV 55 inch hỗ trợ chia sẻ màn hình, kèm sẵn giấy note và bút dạ cho các hoạt động sáng tạo.',
  'bamboo':
    'Phòng ấm cúng cho tối đa 4 người quanh một bàn tròn, tạo cảm giác trò chuyện thân mật. Phù hợp cho buổi tư vấn, gặp khách hàng nhỏ hoặc họp 1:1 định kỳ. Màn hình 43 inch giúp trình chiếu tài liệu, cây xanh đặt quanh phòng mang lại không khí thư thái.',
  'lotus':
    'Phòng họp cho tối đa 8 người với bàn họp dài, phù hợp cho các buổi họp kết hợp trực tiếp và trực tuyến. Thích hợp cho họp giao ban, báo cáo tiến độ hoặc làm việc với đội ở xa. TV 65 inch đi kèm camera hội nghị góc rộng, cùng bảng trắng để ghi chú nhanh.',
  'central':
    'Phòng họp chính cho tối đa 10 người, bàn họp lớn đặt giữa phòng hướng về TV 75 inch. Phù hợp cho họp ban điều hành, trình diễn sản phẩm hoặc buổi làm việc kéo dài đến tối. Hệ thống họp video tích hợp, bảng trắng và Wi-Fi 500 Mbps đảm bảo buổi họp diễn ra liền mạch.',
  'spark':
    'Studio sáng tạo cho tối đa 6 người với bàn dài và không gian mở để di chuyển. Phù hợp cho thiết kế sản phẩm, phác thảo ý tưởng hoặc buổi làm việc nhóm cường độ cao. Phòng có bảng kính, ghế công thái học ngồi lâu không mỏi và máy pha cà phê ngay trong phòng.',
  'executive':
    'Phòng họp trang trọng cho tối đa 8 người với bàn họp gỗ và ghế da. Phù hợp cho đàm phán, ký kết hợp đồng hoặc tiếp đón đối tác cấp cao. TV 65 inch dùng để trình bày tài liệu, kèm dịch vụ phục vụ nước trong suốt buổi họp.',
  'connect':
    'Phòng nhỏ cho tối đa 4 người, được thiết kế riêng cho họp trực tuyến. Phù hợp cho phỏng vấn từ xa, gọi video với khách hàng hoặc họp nhóm phân tán. Camera 4K, loa micro đa hướng và màn hình 50 inch cho hình ảnh và âm thanh rõ nét.',
  'lake-view':
    'Phòng họp sáng sủa cho tối đa 10 người, bàn họp đặt dọc theo cửa kính nhìn ra hồ. Phù hợp cho họp chiến lược, buổi offsite ngắn hoặc gặp gỡ khách hàng trong không gian thoáng đãng. Phòng có TV 65 inch và bảng trắng để trình bày, thảo luận.',
  'ocean':
    'Phòng hội thảo lớn cho tối đa 16 người, bố trí bàn chữ U quanh khu vực trình bày. Phù hợp cho hội thảo nhỏ, đào tạo hoặc họp toàn công ty quy mô vừa. Máy chiếu và âm thanh hội thảo giúp người ngồi cuối phòng vẫn theo dõi dễ dàng.',
  'sunrise':
    'Không gian thư giãn cho tối đa 6 người với sofa thay cho bàn họp truyền thống. Thích hợp cho buổi trò chuyện thân mật, phỏng vấn ứng viên hoặc họp sáng đầu tuần. Phòng có ban công đón ánh sáng và TV 50 inch để chia sẻ nội dung khi cần.',
  'retreat':
    'Phòng sinh hoạt nhóm cho tối đa 8 người, sắp xếp ghế bệt và đệm ngồi thành vòng tròn trên sàn. Phù hợp cho buổi retrospective, coaching, chia sẻ cảm nhận hoặc hoạt động gắn kết đội ngũ. Bảng flipchart hỗ trợ ghi chép, trà thảo mộc giúp không khí nhẹ nhàng hơn.',
  'riverside':
    'Phòng họp gọn gàng cho tối đa 6 người với bàn chữ nhật và ghế bọc nệm. Phù hợp cho họp nhóm hằng tuần, review công việc hoặc trao đổi với khách hàng. Phòng trang bị TV 55 inch, bảng trắng và Wi-Fi để chia sẻ tài liệu thuận tiện.',
  'nest':
    'Buồng làm việc riêng cho tối đa 2 người, ngăn bằng vách cách âm để giữ yên tĩnh. Phù hợp cho cuộc gọi bảo mật, làm việc tập trung hoặc phỏng vấn trực tuyến. Bàn có màn hình phụ để mở rộng không gian làm việc và ổ cắm USB-C sạc nhanh thiết bị.',
  'loduc-boardroom':
    'Phòng họp hội đồng cho tối đa 12 người với bàn họp dài chạy dọc phòng. Phù hợp cho họp hội đồng quản trị, họp cổ đông nhỏ hoặc buổi làm việc với nhiều phòng ban. TV 75 inch, hệ thống họp video kết nối các văn phòng khác và dịch vụ phục vụ nước trong suốt buổi họp.',
  'loduc-hoasua':
    'Phòng nhỏ cho tối đa 3 người quanh một bàn tròn nhỏ, phù hợp cho các cuộc trao đổi ngắn. Thích hợp cho buổi mentoring, phỏng vấn hoặc thảo luận nhanh giữa hai, ba người. Màn hình 32 inch giúp xem tài liệu chung, cửa sổ lớn cho phòng luôn sáng sủa.',
  'summit':
    'Hội trường cho tối đa 20 người, ghế xếp theo dãy hướng về sân khấu nhỏ ở đầu phòng. Phù hợp cho buổi ra mắt sản phẩm, talkshow, seminar hoặc lễ trao giải nội bộ. Máy chiếu laser cho hình ảnh sắc nét và micro không dây giúp diễn giả di chuyển tự do.',
  'workshop':
    'Hội trường đa năng cho tối đa 24 người với bàn xếp linh hoạt, dễ chuyển từ kiểu lớp học sang nhóm nhỏ. Phù hợp cho workshop, hackathon hoặc sự kiện cộng đồng. Hai màn hình chiếu đặt ở hai đầu phòng và âm thanh hội thảo phủ đều không gian.',
  'nguyentrai-training':
    'Phòng đào tạo cho tối đa 16 người, bố trí bàn học theo dãy hướng về bục giảng. Phù hợp cho khóa học, đào tạo nhân viên mới hoặc buổi kiểm tra năng lực. Phòng có máy chiếu, bảng trắng và micro để giảng viên trình bày rõ ràng.',
  'nguyentrai-huddle':
    'Phòng họp nhanh cho tối đa 4 người với bàn nhỏ đặt sát TV 50 inch. Thích hợp cho họp đứng buổi sáng, cập nhật nhanh hoặc gọi video ngắn với đồng nghiệp. Camera họp trực tuyến gắn trên màn hình và bảng trắng để ghi việc cần làm.',
};

const photo = (id) => `https://images.unsplash.com/photo-${id}?w=1200&q=85&fit=crop`;

// Four simulated rooms per provider. The first twenty keys are the original demo rooms (same IDs,
// so their bookings and RoomBlocks stay attached). Four of them belong to the two providers added
// later; the last four keys are newer rooms. Names, capacities, hours and amenities are invented.
// Amenities are listed in the description because Room has no amenities column (no schema change).
export const DEMO_ROOMS = [
  // riverfront — Highlands Coffee VTV Inside (Nguyễn Chí Thanh)
  { key: 'atlas', provider: 'riverfront', name: 'Phòng Atlas', capacity: 8, openTime: '08:00', closeTime: '21:00',
    amenities: ['TV 65 inch', 'bảng trắng', 'Wi-Fi 300 Mbps', 'trà và cà phê'], photo: photo('1497366811353-6870744d04b2') },
  { key: 'studio-02', provider: 'riverfront', name: 'Studio 02', capacity: 4, openTime: '08:00', closeTime: '20:00',
    amenities: ['màn hình 43 inch', 'camera họp trực tuyến', 'Wi-Fi'], photo: photo('1497366754035-f200968a6e72') },
  { key: 'horizon', provider: 'riverfront', name: 'Horizon Room', capacity: 12, openTime: '07:30', closeTime: '21:30',
    amenities: ['máy chiếu', 'micro không dây', 'bảng trắng', 'cửa sổ nhìn ra phố'], photo: photo('1497366858526-0766cadbe8fa') },
  { key: 'focus', provider: 'riverfront', name: 'Focus Pod', capacity: 2, openTime: '07:00', closeTime: '22:00',
    amenities: ['vách cách âm', 'ổ cắm tại bàn', 'đèn đọc'], photo: photo('1497366412874-3415097a27e7') },
  // greenpoint — Dreamplex Thai Ha (Thái Hà)
  { key: 'orchid', provider: 'greenpoint', name: 'Orchid Hall', capacity: 14, openTime: '08:00', closeTime: '21:00',
    amenities: ['máy chiếu', 'loa hội nghị', 'bảng trắng', 'bàn chữ U'], photo: photo('1497366216548-37526070297c') },
  { key: 'collab', provider: 'greenpoint', name: 'Collab Lab', capacity: 6, openTime: '08:00', closeTime: '20:00',
    amenities: ['tường kính viết bảng', 'TV 55 inch', 'giấy note và bút dạ'], photo: photo('1497366672149-e5e4b4d34eb3') },
  { key: 'bamboo', provider: 'greenpoint', name: 'Bamboo Room', capacity: 4, openTime: '08:30', closeTime: '18:30',
    amenities: ['bàn tròn', 'màn hình 43 inch', 'cây xanh'], photo: photo('1527192491265-7e15c55b1ed2') },
  { key: 'lotus', provider: 'greenpoint', name: 'Lotus Room', capacity: 8, openTime: '08:00', closeTime: '21:00',
    amenities: ['TV 65 inch', 'camera hội nghị', 'bảng trắng'], photo: photo('1562664348-2188b99b5157') },
  // midtown — Highlands Coffee Lancaster Ha Noi (Đường Láng)
  { key: 'central', provider: 'midtown', name: 'Central Room', capacity: 10, openTime: '08:00', closeTime: '22:00',
    amenities: ['TV 75 inch', 'hệ thống họp video', 'bảng trắng', 'Wi-Fi 500 Mbps'], photo: photo('1556761175-b413da4baf72') },
  { key: 'spark', provider: 'midtown', name: 'Spark Studio', capacity: 6, openTime: '09:00', closeTime: '21:00',
    amenities: ['bảng kính', 'ghế công thái học', 'máy pha cà phê'], photo: photo('1556761175-5973dc0f32e7') },
  { key: 'executive', provider: 'midtown', name: 'Executive Suite', capacity: 8, openTime: '08:00', closeTime: '20:00',
    amenities: ['bàn họp gỗ', 'ghế da', 'TV 65 inch', 'phục vụ nước'], photo: photo('1519389950473-47ba0277781c') },
  { key: 'connect', provider: 'midtown', name: 'Connect Room', capacity: 4, openTime: '07:30', closeTime: '22:00',
    amenities: ['camera 4K', 'loa micro đa hướng', 'màn hình 50 inch'], photo: photo('1522071820081-009f0129c71c') },
  // lakeside — Since Tea Chùa Láng (Chùa Láng)
  { key: 'lake-view', provider: 'lakeside', name: 'Lake View', capacity: 10, openTime: '08:00', closeTime: '20:00',
    amenities: ['cửa kính nhìn ra hồ', 'TV 65 inch', 'bảng trắng'], photo: photo('1506784983877-45594efa4cbe') },
  { key: 'ocean', provider: 'lakeside', name: 'Ocean Room', capacity: 16, openTime: '08:00', closeTime: '21:00',
    amenities: ['máy chiếu', 'âm thanh hội thảo', 'bàn chữ U'], photo: photo('1586023492125-27b2c045efd7') },
  { key: 'sunrise', provider: 'lakeside', name: 'Sunrise Studio', capacity: 6, openTime: '07:00', closeTime: '19:00',
    amenities: ['ban công', 'sofa', 'TV 50 inch'], photo: photo('1556761175-4b46a572b786') },
  { key: 'retreat', provider: 'lakeside', name: 'Retreat Room', capacity: 8, openTime: '09:00', closeTime: '18:00',
    amenities: ['ghế bệt và đệm ngồi', 'bảng flipchart', 'trà thảo mộc'], photo: photo('1531482615713-2afd69097998') },
  // haibatrung — Nâu Coffee Roasters (Huỳnh Thúc Kháng) (two original rooms moved here, two newer rooms; keys kept for stable IDs)
  { key: 'riverside', provider: 'haibatrung', name: 'Phòng Phố Huế', capacity: 6, openTime: '08:00', closeTime: '21:00',
    amenities: ['TV 55 inch', 'bảng trắng', 'Wi-Fi'], photo: photo('1524758631624-e2822e304c36') },
  { key: 'nest', provider: 'haibatrung', name: 'Nest Pod', capacity: 2, openTime: '07:00', closeTime: '22:00',
    amenities: ['vách cách âm', 'màn hình phụ', 'ổ cắm USB-C'], photo: photo('1581094794329-c8112a89af12') },
  { key: 'loduc-boardroom', provider: 'haibatrung', name: 'Boardroom 12', capacity: 12, openTime: '08:00', closeTime: '20:00',
    amenities: ['bàn họp dài', 'TV 75 inch', 'hệ thống họp video', 'phục vụ nước'], photo: null },
  { key: 'loduc-hoasua', provider: 'haibatrung', name: 'Phòng Hoa Sữa', capacity: 3, openTime: '08:00', closeTime: '19:00',
    amenities: ['bàn tròn nhỏ', 'màn hình 32 inch', 'cửa sổ lớn'], photo: null },
  // thanhxuan — Starbucks Lotte Liễu Giai (Liễu Giai) (two original rooms moved here, two newer rooms; keys kept for stable IDs)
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
  if (!ROOM_DESCRIPTIONS[room.key]) throw new Error(`Missing description for demo room ${room.key}`);
  return {
    ...room,
    id: seedId(`room:${room.key}`),
    providerId: provider.id,
    description: ROOM_DESCRIPTIONS[room.key],
    isActive: true,
  };
});

// Keys of rooms that existed in the original demo dataset (kept by ID; never deleted).
export const ORIGINAL_ROOM_KEYS = [
  'atlas', 'studio-02', 'horizon', 'focus', 'riverside', 'orchid', 'collab', 'bamboo', 'summit', 'lotus',
  'central', 'spark', 'executive', 'connect', 'workshop', 'lake-view', 'nest', 'ocean', 'sunrise', 'retreat',
];
