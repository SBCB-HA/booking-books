import { useEffect, useState } from 'react';
import type { AvailabilityState } from '../../hooks/useRoomAvailability';
import { availabilitySlots } from '../../data/room-availability';
import './RoomAvailability.css';
const stateLabels = { free: 'Có thể chọn', booking: 'Đã đặt', blocked: 'Khóa phòng', past: 'Đã qua', short: 'Không đủ thời lượng' };
const localTime = (value: string) => new Date(value).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false });
export default function RoomAvailability({ date, startTime, durationMinutes, availability, disabled, onDateChange, onSelectTime, onRefresh }: {
  date: string; startTime: string; durationMinutes: number; availability: AvailabilityState; disabled: boolean;
  onDateChange: (value: string) => void; onSelectTime: (value: string) => void; onRefresh: () => void;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(timer); }, []);
  const slots = availability.data ? availabilitySlots(availability.data, durationMinutes, now) : [];
  const roomBlocks = availability.data?.blockedRanges.filter((range) => range.type === 'ROOM_BLOCK') ?? [];
  return <section className="room-availability" aria-label="Lịch trống của phòng">
    <div className="room-availability-controls"><label htmlFor="availability-date">Ngày họp<input id="availability-date" type="date" value={date} disabled={disabled} onChange={(event) => onDateChange(event.target.value)} /></label></div>
    <div className="room-availability-label"><span>Giờ bắt đầu</span><button type="button" disabled={disabled || !date || availability.status === 'loading'} onClick={onRefresh}>Làm mới</button></div>
    {availability.status === 'idle' && <p className="room-availability-state">Chọn ngày để xem lịch phòng.</p>}
    {availability.status === 'loading' && <p className="room-availability-state" role="status">Đang tải lịch phòng…</p>}
    {availability.status === 'error' && <p className="room-availability-error" role="alert">{availability.error}</p>}
    {availability.status === 'ready' && <>

      {!slots.some((slot) => slot.selectable) && <p className="room-availability-state" role="status">Không còn giờ bắt đầu phù hợp với thời lượng đã chọn trong ngày này.</p>}

      <div className="room-availability-grid" role="group" aria-label="Chọn giờ bắt đầu từ lịch trống">{slots.map((slot) => <button key={slot.time} type="button" data-state={slot.state} aria-pressed={startTime === slot.time} aria-label={`${slot.time} · ${stateLabels[slot.state]}`} title={slot.reason || `Đặt ${durationMinutes} phút từ ${slot.time}`} disabled={disabled || !slot.selectable} onClick={() => onSelectTime(slot.time)}>{startTime === slot.time && slot.selectable && <span aria-hidden="true">✓ </span>}{slot.time}</button>)}</div>
    </>}
    <div className="room-availability-legend" aria-label="Chú thích lịch">{(['free', 'booking', 'blocked'] as const).map((state) => <span key={state} data-state={state}><i aria-hidden="true" />{stateLabels[state]}</span>)}</div>
    {availability.status === 'ready' && roomBlocks.length > 0 && <div className="room-availability-blocks" aria-label="Lý do khóa phòng">
      <strong>Lịch khóa phòng</strong>
      <ul>{roomBlocks.map((block, index) => <li key={`${block.startAt}-${block.endAt}-${index}`}><span>{localTime(block.startAt)}–{localTime(block.endAt)}</span> · {block.reason?.trim() || 'Phòng tạm khóa'}</li>)}</ul>
    </div>}
    <p className="room-availability-note">Giờ Việt Nam (UTC+7). Ô mờ không thể chọn với thời lượng hiện tại.</p>
  </section>;
}
