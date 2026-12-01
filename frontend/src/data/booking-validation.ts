interface BookingDraft {
  date: string; time: string; durationMinutes: number; guests: string;
  contactName: string; contactPhone: string; note: string;
}
export function validateBooking(draft: BookingDraft, room: { capacity: number; openTime: string; closeTime: string }, now = Date.now()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || !/^\d{2}:\d{2}$/.test(draft.time)) return 'Vui lòng chọn ngày và giờ bắt đầu.';
  const start = new Date(`${draft.date}T${draft.time}:00+07:00`).getTime();
  if (!Number.isFinite(start) || start <= now) return 'Giờ bắt đầu phải ở trong tương lai (giờ Việt Nam).';
  const [hours, minutes] = draft.time.split(':').map(Number);
  if (hours > 23 || minutes > 59 || minutes % 15 !== 0) return 'Giờ bắt đầu phải theo bước 15 phút: 00, 15, 30 hoặc 45.';
  if (!Number.isInteger(draft.durationMinutes) || draft.durationMinutes < 30 || draft.durationMinutes > 720 || draft.durationMinutes % 15 !== 0) return 'Thời lượng phải từ 30 phút đến 12 giờ, theo bước 15 phút.';
  const toMinutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
  const startMinutes = hours * 60 + minutes;
  if (startMinutes < toMinutes(room.openTime) || startMinutes + draft.durationMinutes > toMinutes(room.closeTime)) return `Khoảng đặt phải nằm trong giờ mở cửa ${room.openTime} – ${room.closeTime}, cùng một ngày.`;
  const guests = Number(draft.guests);
  if (!Number.isInteger(guests) || guests < 1 || guests > room.capacity) return `Số người phải từ 1 đến ${room.capacity}.`;
  if (!draft.contactName.trim() || draft.contactName.trim().length > 100) return 'Tên liên hệ phải từ 1 đến 100 ký tự.';
  if (!/^(?:0\d{9}|\+84\d{9})$/.test(draft.contactPhone.trim())) return 'Số điện thoại phải có dạng 0901234567 hoặc +84901234567.';
  if (draft.note.length > 1000) return 'Ghi chú không được vượt quá 1.000 ký tự.';
  return null;
}
