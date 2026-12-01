export interface RoomDraft { name: string; description: string; capacity: string; openTime: string; closeTime: string; imageUrl: string; providerId: string }
const timePattern = /^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/;
export function validateRoomDraft(draft: RoomDraft, creating: boolean) {
  if (creating && !draft.providerId) return 'Vui lòng chọn nhà cung cấp đang hoạt động.';
  if (!draft.name.trim() || draft.name.trim().length > 150) return 'Tên phòng phải từ 1 đến 150 ký tự.';
  const capacity = Number(draft.capacity);
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 2147483647) return 'Sức chứa phải là số nguyên dương hợp lệ.';
  if (!timePattern.test(draft.openTime) || !timePattern.test(draft.closeTime)) return 'Giờ mở và đóng cửa phải theo bước 15 phút.';
  if (draft.closeTime <= draft.openTime) return 'Giờ đóng cửa phải sau giờ mở cửa, trong cùng ngày.';
  if (draft.imageUrl.trim()) {
    try { const url = new URL(draft.imageUrl.trim()); if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) return 'Ảnh phải là đường dẫn http hoặc https hợp lệ.'; }
    catch { return 'Ảnh phải là đường dẫn http hoặc https hợp lệ.'; }
  }
  return null;
}
export interface BlockDraft { startDate: string; startTime: string; endDate: string; endTime: string; reason: string }
function vietnamTimestamp(date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !timePattern.test(time)) return NaN;
  const value = Date.parse(`${date}T${time}:00+07:00`);
  if (!Number.isFinite(value) || new Date(value + 7 * 3600000).toISOString().slice(0, 16) !== `${date}T${time}`) return NaN;
  return value;
}
export function validateBlockDraft(draft: BlockDraft) {
  const start = vietnamTimestamp(draft.startDate, draft.startTime), end = vietnamTimestamp(draft.endDate, draft.endTime);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'Chọn ngày hợp lệ và giờ theo bước 15 phút (00, 15, 30, 45).';
  if (end <= start) return 'Thời gian kết thúc phải sau thời gian bắt đầu.';
  if (draft.reason.trim().length > 1000) return 'Lý do không được vượt quá 1.000 ký tự.';
  return null;
}
export function todayVietnam() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
export function blockPayload(draft: BlockDraft) { return { startAt: `${draft.startDate}T${draft.startTime}:00+07:00`, endAt: `${draft.endDate}T${draft.endTime}:00+07:00`, ...(draft.reason.trim() ? { reason: draft.reason.trim() } : {}) }; }
