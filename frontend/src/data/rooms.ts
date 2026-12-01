export interface RoomCardData {
  id: string;
  name: string;
  image: string;
  images: string[];
  address: string;
  capacity: number;
  amenities: string[];
  description: string;
  openTime: string;
  closeTime: string;
}

// Bộ ảnh minh họa dùng chung để thử gallery; thay bằng ảnh thật của từng phòng sau.
// Dữ liệu chỉ để xem giao diện. Thay bằng dữ liệu API khi tự triển khai logic.
// address, image, amenities là dữ liệu thiết kế mẫu, chưa phải contract backend.
export const previewRooms: RoomCardData[] = [
  { id: 'preview-atlas', name: 'Phòng Atlas', image: 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-boardroom-Dnev_SUb.png', images: ['https://roomly-quarter-hour-reservations.lovable.app/assets/room-boardroom-Dnev_SUb.png', 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-huddle-BFh4b0pS.png', 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-glass-DxM-SXuD.png', 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-creative-DulDxymt.png'], address: 'Tầng 5 · Riverfront Office', capacity: 8, amenities: ['Màn hình 4K', 'Bảng viết'], description: 'Không gian sáng thoáng, phù hợp cho họp nhóm, thảo luận và trình bày ý tưởng. Phòng có bàn họp lớn và ánh sáng tự nhiên.', openTime: '09:00', closeTime: '18:00' },
  { id: 'preview-studio', name: 'Studio 02', image: 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-huddle-BFh4b0pS.png', images: ['https://roomly-quarter-hour-reservations.lovable.app/assets/room-huddle-BFh4b0pS.png', 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-glass-DxM-SXuD.png', 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-creative-DulDxymt.png', 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-boardroom-Dnev_SUb.png'], address: 'Tầng 3 · Riverfront Office', capacity: 4, amenities: ['TV trình chiếu', 'Bảng ý tưởng'], description: 'Phòng họp nhỏ dành cho trao đổi tập trung, phỏng vấn hoặc làm việc nhóm. Không gian riêng tư với nội thất thoải mái.', openTime: '09:00', closeTime: '18:00' },
  { id: 'preview-orchid', name: 'Orchid Hall', image: 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-glass-DxM-SXuD.png', images: ['https://roomly-quarter-hour-reservations.lovable.app/assets/room-glass-DxM-SXuD.png', 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-creative-DulDxymt.png', 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-boardroom-Dnev_SUb.png', 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-huddle-BFh4b0pS.png'], address: 'Tầng 8 · Greenpoint Tower', capacity: 12, amenities: ['Màn hình 65 inch', 'Gọi video'], description: 'Phòng họp rộng với cửa kính và tầm nhìn thoáng. Phù hợp cho gặp khách hàng, họp đội ngũ và hội nghị trực tuyến.', openTime: '08:00', closeTime: '20:00' },
  { id: 'preview-collab', name: 'Collab Lab', image: 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-creative-DulDxymt.png', images: ['https://roomly-quarter-hour-reservations.lovable.app/assets/room-creative-DulDxymt.png', 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-boardroom-Dnev_SUb.png', 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-huddle-BFh4b0pS.png', 'https://roomly-quarter-hour-reservations.lovable.app/assets/room-glass-DxM-SXuD.png'], address: 'Tầng 2 · Greenpoint Tower', capacity: 6, amenities: ['Bảng trắng', 'Ghế linh hoạt'], description: 'Không gian sáng tạo dành cho workshop nhỏ và những buổi phát triển ý tưởng. Bàn ghế linh hoạt, dễ dàng sắp xếp theo nhu cầu.', openTime: '09:00', closeTime: '19:00' },
];

