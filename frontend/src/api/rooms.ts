import { apiRequest } from './client';
import { previewRooms, type RoomCardData } from '../data/rooms';

interface RoomResponse {
  id: string;
  name: string;
  capacity: number;
  description: string | null;
  imageUrl: string | null;
  openTime: string;
  closeTime: string;
}

export interface BookingRoom extends RoomCardData { illustrativeImages: boolean }

function toRoom(room: RoomResponse): BookingRoom {
  const images = room.imageUrl ? [room.imageUrl] : previewRooms[0].images;
  return {
    id: room.id, name: room.name, capacity: room.capacity,
    description: room.description || 'Thông tin phòng đang được cập nhật.',
    openTime: room.openTime.slice(0, 5), closeTime: room.closeTime.slice(0, 5),
    image: images[0], images, illustrativeImages: !room.imageUrl,
    address: 'Địa chỉ đang cập nhật', amenities: [],
  };
}

export async function listRooms(query: { q: string; minCapacity: string; page: number }, signal: AbortSignal) {
  const params = new URLSearchParams({ page: String(query.page), pageSize: '12' });
  if (query.q.trim()) params.set('q', query.q.trim());
  if (query.minCapacity) params.set('minCapacity', query.minCapacity);
  const data = await apiRequest<{ items: RoomResponse[]; total: number }>(`/rooms?${params}`, { signal });
  return { items: data.items.map(toRoom), total: data.total };
}

export async function getRoom(id: string, signal: AbortSignal) {
  const data = await apiRequest<RoomResponse>(`/rooms/${encodeURIComponent(id)}`, { signal });
  return toRoom(data);
}

export interface RoomAvailabilityData {
  roomId: string;
  date: string;
  timezone: string;
  openTime: string;
  closeTime: string;
  stepMinutes: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  blockedRanges: { type: 'BOOKING' | 'ROOM_BLOCK'; startAt: string; endAt: string; reason?: string | null }[];
}
export function getRoomAvailability(id: string, date: string, signal?: AbortSignal) {
  return apiRequest<RoomAvailabilityData>(`/rooms/${encodeURIComponent(id)}/availability?${new URLSearchParams({ date })}`, { signal });
}
