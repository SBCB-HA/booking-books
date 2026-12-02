import { apiRequest, ApiError } from './client';
export interface ManagedRoom {
  id: string; providerId: string; name: string; description: string | null; capacity: number;
  openTime: string; closeTime: string; imageUrl: string | null; isActive: boolean;
}
export interface ProviderOption { id: string; name: string }
export interface RoomInput { name: string; description: string | null; capacity: number; openTime: string; closeTime: string; imageUrl: string | null }
export function getManagedRooms(page: number, q: string, signal?: AbortSignal, pageSize = 10) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), sortBy: 'name', sortOrder: 'asc' });
  if (q.trim()) params.set('q', q.trim());
  return apiRequest<{ items: ManagedRoom[]; total: number }>(`/rooms?${params}`, { signal });
}
export function getRoomsForBlocks(page: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(page), pageSize: '50', sortBy: 'name', sortOrder: 'asc' });
  return apiRequest<{ items: ManagedRoom[]; total: number }>(`/rooms/management?${params}`, { signal });
}
export function getProviderOptions(page: number, signal?: AbortSignal) {
  return apiRequest<{ items: ProviderOption[]; total: number }>(`/providers?page=${page}&pageSize=50&sortBy=name&sortOrder=asc`, { signal });
}
export function createManagedRoom(input: RoomInput, providerId: string) {
  return apiRequest<ManagedRoom>('/rooms', { method: 'POST', body: JSON.stringify({ ...input, providerId }) });
}
export function updateManagedRoom(id: string, input: RoomInput) {
  return apiRequest<ManagedRoom>(`/rooms/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) });
}
export function deactivateRoom(id: string) { return apiRequest<void>(`/rooms/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
export function managementError(error: unknown) {
  if (!(error instanceof ApiError)) return 'Không thể kết nối máy chủ. Hãy làm mới để kiểm tra dữ liệu trước khi gửi lại.';
  if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (error.status === 403) return 'Tài khoản không có quyền thực hiện thao tác này.';
  if (error.status === 404) return 'Phòng hoặc dữ liệu này không còn tồn tại. Hãy làm mới danh sách.';
  if (error.message === 'ROOM_CHANGE_CONFLICTS_WITH_BOOKINGS') return 'Thay đổi sức chứa hoặc giờ mở cửa ảnh hưởng booking đang chờ hoặc đã xác nhận. Hãy từ chối/hủy booking liên quan trước khi sửa phòng.';
  return error.message;
}
