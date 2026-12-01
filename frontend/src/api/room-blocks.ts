import { apiRequest } from './client';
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
