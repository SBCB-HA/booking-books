import { apiRequest, ApiError } from './client';

export interface BookingInput {
  roomId: string; startAt: string; durationMinutes: number; guests: number;
  contactName: string; contactPhone: string; note?: string;
}
export interface BookingResult {
  id: string; status: string; totalAmount: number; startAt: string; endAt: string;
}
export function createBooking(input: BookingInput) {
  return apiRequest<BookingResult>('/bookings', { method: 'POST', body: JSON.stringify(input) });
}
export function bookingErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Không thể kết nối máy chủ. Hãy kiểm tra lịch đặt trước khi gửi lại yêu cầu.';
  if (error.status === 401) return 'Phiên đăng nhập đã hết hạn hoặc bạn chưa đăng nhập. Vui lòng đăng nhập để đặt phòng.';
  if (error.status === 403) return 'Chỉ tài khoản CUSTOMER được đặt phòng. Hãy đăng nhập bằng tài khoản khách hàng.';
  const messages: Record<string, string> = {
    ROOM_NOT_AVAILABLE: 'Phòng đã có người đặt trong khoảng giờ này. Vui lòng chọn giờ khác.',
    ROOM_CLOSED: 'Phòng đang bị khóa hoặc bảo trì trong khoảng giờ này.',
    ROOM_INACTIVE: 'Phòng đã ngừng hoạt động.',
    PROVIDER_INACTIVE: 'Nhà cung cấp đã ngừng hoạt động.',
    OUTSIDE_OPENING_HOURS: 'Khoảng đặt phải nằm trong giờ mở cửa của phòng.',
  };
  return messages[error.message] || error.message;
}

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';
export interface MyBooking extends BookingResult {
  roomId: string;
  guests: number;
  contactName: string;
  contactPhone: string;
  note: string | null;
  status: BookingStatus;
  cancellationFee: number;
  statusReason: string | null;
}
export interface MyBookingsQuery {
  page: number;
  pageSize: number;
  status: BookingStatus | '';
  sortBy: 'createdAt' | 'startAt' | 'totalAmount';
  sortOrder: 'asc' | 'desc';
}
export function listMyBookings(query: MyBookingsQuery, signal: AbortSignal) {
  const params = new URLSearchParams({
    page: String(query.page), pageSize: String(query.pageSize),
    sortBy: query.sortBy, sortOrder: query.sortOrder,
  });
  if (query.status) params.set('status', query.status);
  return apiRequest<{ items: MyBooking[]; total: number; page: number; pageSize: number }>(`/bookings/me?${params}`, { signal });
}

export interface CancellationPreview {
  bookingId: string;
  totalAmount: number;
  canCancel: boolean;
  cancellationFee: number;
  calculatedAt: string;
}
export function getCancellationPreview(id: string, signal?: AbortSignal) {
  return apiRequest<CancellationPreview>(`/bookings/${encodeURIComponent(id)}/cancellation-preview`, { signal });
}
export function cancelMyBooking(id: string, reason: string) {
  return apiRequest<MyBooking>(`/bookings/${encodeURIComponent(id)}/cancel`, {
    method: 'PATCH', body: JSON.stringify(reason.trim() ? { reason: reason.trim() } : {}),
  });
}
export function cancellationErrorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return 'Không thể kết nối máy chủ. Hãy làm mới lịch đặt để kiểm tra trạng thái trước khi thử lại.';
  if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (error.status === 403) return 'Tài khoản không có quyền hủy booking này.';
  if (error.status === 404) return 'Booking không tồn tại hoặc không thuộc tài khoản hiện tại.';
  if (error.message === 'CANCEL_NOT_ALLOWED') return 'Đã đến giờ sử dụng hoặc booking không còn được phép hủy.';
  if (error.message === 'INVALID_STATUS_TRANSITION') return 'Trạng thái booking đã thay đổi. Vui lòng làm mới lịch đặt.';
  return error.message;
}
