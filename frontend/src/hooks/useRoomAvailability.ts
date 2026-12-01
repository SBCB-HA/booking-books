import { useEffect, useState } from 'react';
import { getRoomAvailability, type RoomAvailabilityData } from '../api/rooms';
export interface AvailabilityState { status: 'idle' | 'loading' | 'ready' | 'error'; data: RoomAvailabilityData | null; error: string; checkedAt: number | null }
export default function useRoomAvailability(roomId: string, date: string, version: number): AvailabilityState {
  const key = `${roomId}:${date}:${version}`;
  const [result, setResult] = useState<AvailabilityState & { key: string }>({ key: '', status: 'idle', data: null, error: '', checkedAt: null });
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const controller = new AbortController();
    getRoomAvailability(roomId, date, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult({ key, status: 'ready', data, error: '', checkedAt: Date.now() });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, status: 'error', data: null, error: 'Không thể tải lịch phòng. Vui lòng thử lại trước khi đặt.', checkedAt: null });
    });
    return () => controller.abort();
  }, [roomId, date, key]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { status: 'idle', data: null, error: '', checkedAt: null };
  return result.key === key ? result : { status: 'loading', data: null, error: '', checkedAt: null };
}
