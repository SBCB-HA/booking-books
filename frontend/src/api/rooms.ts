import { apiRequest } from './client';
import { previewRooms, type RoomCardData } from '../data/rooms';
import type { DirectionsTarget } from '../data/map-directions';

interface RoomResponse {
  id: string;
  name: string;
  capacity: number;
  description: string | null;
  imageUrl: string | null;
  openTime: string;
  closeTime: string;
  address?: string;
  providerName?: string;
  providerId?: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  distanceKm?: number | null;
}

export interface BookingRoom extends RoomCardData {
  illustrativeImages: boolean;
  providerId?: string;
  providerName?: string;
  latitude?: number | null;
  longitude?: number | null;
  distanceKm?: number | null;
}

// Only a finite latitude/longitude pair can be drawn on the map.
function coordinates(room: RoomResponse) {
  const latitude = room.latitude == null ? NaN : Number(room.latitude);
  const longitude = room.longitude == null ? NaN : Number(room.longitude);
  return Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : { latitude: null, longitude: null };
}

export const UNKNOWN_ADDRESS = 'Địa chỉ đang cập nhật';

/** Provider name + real address for the Google Maps link; null when the room has no map position. */
export function directionsTarget(room: Pick<BookingRoom, 'providerName' | 'address' | 'latitude' | 'longitude'>): DirectionsTarget | null {
  if (room.latitude == null || room.longitude == null) return null;
  return { name: room.providerName, address: room.address === UNKNOWN_ADDRESS ? null : room.address,
    latitude: room.latitude, longitude: room.longitude };
}

function toRoom(room: RoomResponse): BookingRoom {
  const images = room.imageUrl ? [room.imageUrl] : previewRooms[0].images;
  return {
    id: room.id, name: room.name, capacity: room.capacity,
    description: room.description || 'Thông tin phòng đang được cập nhật.',
    openTime: room.openTime.slice(0, 5), closeTime: room.closeTime.slice(0, 5),
    image: images[0], images, illustrativeImages: !room.imageUrl,
    address: room.address || UNKNOWN_ADDRESS, amenities: [],
    providerId: room.providerId, providerName: room.providerName,
    ...coordinates(room), distanceKm: room.distanceKm,
  };
}

export interface RoomSearchQuery {
  startAt: string;
  endAt: string;
  minCapacity?: number;
  latitude?: number;
  longitude?: number;
  radius?: number;
}

export async function searchRooms(query: RoomSearchQuery, signal?: AbortSignal) {
  const params = new URLSearchParams({ startAt: query.startAt, endAt: query.endAt });
  if (query.minCapacity) params.set('minCapacity', String(query.minCapacity));
  if (query.latitude != null && query.longitude != null) {
    params.set('latitude', String(query.latitude));
    params.set('longitude', String(query.longitude));
    params.set('radius', String(query.radius ?? 3));
  }
  const data = await apiRequest<{ items: RoomResponse[]; total: number }>(`/rooms/search?${params}`, { signal });
  return { items: data.items.map(toRoom), total: data.total };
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
