import type { RoomAvailabilityData } from '../api/rooms';
export function toMinutes(time: string) { const [hours, minutes] = time.split(':').map(Number); return hours * 60 + minutes; }
export function clockTime(minutes: number) { return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`; }
export function vietnamTime(date: string, time: string) { return Date.parse(`${date}T${time}:00+07:00`); }
export function availabilityProblem(data: RoomAvailabilityData, date: string, time: string, duration: number, now = Date.now()): string | null {
  if (data.date !== date) return 'Lịch đang hiển thị không khớp với ngày đặt. Vui lòng làm mới.';
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) || toMinutes(time) % data.stepMinutes !== 0) return 'Giờ bắt đầu phải theo bước 15 phút.';
  if (!Number.isInteger(duration) || duration < data.minDurationMinutes || duration > data.maxDurationMinutes || duration % data.stepMinutes !== 0) return 'Thời lượng đặt không hợp lệ.';
  const start = vietnamTime(date, time), end = start + duration * 60000;
  if (!Number.isFinite(start) || start <= now) return 'Giờ bắt đầu phải ở trong tương lai (giờ Việt Nam).';
  if (toMinutes(time) < toMinutes(data.openTime) || toMinutes(time) + duration > toMinutes(data.closeTime)) return 'Không đủ thời gian trong giờ mở cửa cho thời lượng đã chọn.';
  const overlaps = data.blockedRanges.filter((range) => start < Date.parse(range.endAt) && end > Date.parse(range.startAt));
  const roomBlock = overlaps.find((range) => range.type === 'ROOM_BLOCK');
  if (roomBlock) return roomBlock.reason?.trim()
    ? `Lý do khóa phòng: ${roomBlock.reason.trim()}`
    : 'Phòng tạm khóa trong khoảng giờ này. Vui lòng chọn giờ khác.';
  if (overlaps.length) return 'Khoảng giờ này đã có booking. Vui lòng chọn giờ khác.';
  return null;
}
export type AvailabilitySlot = { time: string; state: 'free' | 'booking' | 'blocked' | 'past' | 'short'; reason: string | null; selectable: boolean };
export function availabilitySlots(data: RoomAvailabilityData, duration: number, now = Date.now()): AvailabilitySlot[] {
  const result: AvailabilitySlot[] = [];
  for (let minute = toMinutes(data.openTime); minute < toMinutes(data.closeTime); minute += data.stepMinutes) {
    const time = clockTime(minute), start = vietnamTime(data.date, time), end = start + duration * 60000;
    const overlaps = data.blockedRanges.filter((range) => start < Date.parse(range.endAt) && end > Date.parse(range.startAt));
    const reason = availabilityProblem(data, data.date, time, duration, now);
    const state = start <= now ? 'past' : overlaps.some((range) => range.type === 'ROOM_BLOCK') ? 'blocked' : overlaps.length ? 'booking' : reason ? 'short' : 'free';
    result.push({ time, state, reason, selectable: !reason });
  }
  return result;
}
