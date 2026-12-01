import { apiRequest, ApiError } from './client';
import { managementError } from './room-management';
export interface RoomBlock { id: string; roomId: string; startAt: string; endAt: string; reason: string | null; createdAt: string }
export function listRoomBlocks(roomId: string, page: number, signal?: AbortSignal) {
  return apiRequest<{ items: RoomBlock[]; total: number }>(`/rooms/${encodeURIComponent(roomId)}/blocks?page=${page}&pageSize=10&sortOrder=desc`, { signal });
}
export function createRoomBlock(roomId: string, input: { startAt: string; endAt: string; reason?: string }) {
  return apiRequest<RoomBlock>(`/rooms/${encodeURIComponent(roomId)}/blocks`, { method: 'POST', body: JSON.stringify(input) });
}
export function removeRoomBlock(block: Pick<RoomBlock, 'roomId' | 'id'>) {
  return apiRequest<void>(`/rooms/${encodeURIComponent(block.roomId)}/blocks/${encodeURIComponent(block.id)}`, { method: 'DELETE' });
}

export function roomBlockError(cause: unknown) {
  if (cause instanceof ApiError) {
    if (cause.message === 'ROOM_BLOCK_HAS_BOOKINGS') return 'Khoảng khóa giao với booking đang chờ hoặc đã xác nhận. Hãy từ chối hoặc hủy booking liên quan trước khi tạo khóa.';
    if (cause.message === 'ROOM_BLOCK_ALREADY_ENDED') return 'Khoảng khóa đã kết thúc. Giờ kết thúc phải nằm trong tương lai theo thời gian của hệ thống.';
  }
  return managementError(cause);
}
