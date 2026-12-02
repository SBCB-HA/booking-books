import { apiRequest, ApiError } from './client';
import type { MyBooking, BookingStatus } from './bookings';
export interface StaffBookingQuery { page: number; pageSize: number; status?: BookingStatus | ''; sortBy?: 'createdAt' | 'startAt'; sortOrder?: 'asc' | 'desc' }
export function listStaffBookings(query: StaffBookingQuery, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize), sortBy: query.sortBy || 'createdAt', sortOrder: query.sortOrder || 'desc' });
  if (query.status) params.set('status', query.status);
  return apiRequest<{ items: MyBooking[]; total: number }>(`/bookings?${params}`, { signal });
}
export function updateStaffBooking(id: string, action: 'confirm' | 'reject', reason = '') {
  return apiRequest<MyBooking>(`/bookings/${encodeURIComponent(id)}/${action}`, { method: 'PATCH', ...(action === 'reject' ? { body: JSON.stringify({ reason: reason.trim() }) } : {}) });
}
export function staffErrorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return 'Không thể kết nối máy chủ. Hãy làm mới để kiểm tra trạng thái trước khi thử lại.';
  if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (error.status === 403) return 'Tài khoản hiện tại không có quyền quản lý booking.';
  const errors: Record<string, string> = {
    INVALID_STATUS_TRANSITION: 'Booking đã thay đổi trạng thái. Vui lòng làm mới danh sách.',
    BOOKING_CAPACITY_EXCEEDED: 'Số khách của booking vượt sức chứa hiện tại của phòng. Hãy từ chối hoặc hủy booking để xử lý.',
    OUTSIDE_OPENING_HOURS: 'Booking nằm ngoài giờ mở cửa hiện tại của phòng. Hãy từ chối hoặc hủy booking để xử lý.',
    ROOM_CLOSED: 'Phòng đang bị khóa trong khoảng giờ đã đặt, không thể xác nhận booking. Vui lòng kiểm tra lịch khóa phòng.',
    BOOKING_ALREADY_STARTED: 'Booking đã bắt đầu, không thể xác nhận.',
    ROOM_INACTIVE: 'Phòng đã ngừng hoạt động, không thể xác nhận booking. Hãy từ chối hoặc hủy booking để xử lý.',
    PROVIDER_INACTIVE: 'Nhà cung cấp đã ngừng hoạt động, không thể xác nhận booking. Hãy từ chối hoặc hủy booking để xử lý.',
  };
  return errors[error.message] || error.message;
}
